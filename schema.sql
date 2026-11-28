-- schema.sql — primera migración (Supabase / Postgres 15+)
-- Clon de las funciones de Ultimate Web Scraper: cloud + billing + MCP.
-- Los datos LOCALES de la extensión (tablas, filas, recipes) viven en IndexedDB,
-- no aquí; ver architecture.md → "Esquema local".
-- Reglas: todo en UTC (timestamptz), créditos como enteros, dinero en centavos + moneda.
-- Acceso: RLS en todas las tablas. Los workers y el servidor MCP usan service_role
-- y además validan workspace_id en la capa de datos.

create extension if not exists pgcrypto;
create extension if not exists pg_cron;   -- scheduler
create extension if not exists pgmq;      -- Supabase Queues (runs, deliveries)

-- ───────── helpers ─────────
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ───────── usuarios y workspaces ─────────
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  default_workspace_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  owner_id uuid not null references profiles(id) on delete restrict,
  plan text not null default 'free'
    check (plan in ('free','pro','pro_plus','team')),
  seats_max int not null default 1 check (seats_max between 1 and 50),
  credit_balance bigint not null default 0,          -- caché del ledger; solo lo cambia spend/grant
  credits_expire_at timestamptz,                     -- fin del año pagado: los créditos no se acumulan
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint balance_not_negative check (credit_balance >= 0)
);
create index on workspaces (owner_id);

alter table profiles
  add constraint profiles_default_ws_fk
  foreign key (default_workspace_id) references workspaces(id) on delete set null;

create table memberships (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  has_pro_seat boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);
create index on memberships (user_id);

create table invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('admin','member')),
  token_hash text not null unique,
  invited_by uuid references profiles(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on invitations (workspace_id);
create unique index invitations_one_pending on invitations (workspace_id, lower(email)) where status = 'pending';

create or replace function is_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.workspace_id = ws and m.user_id = auth.uid())
$$;

create or replace function is_admin(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m
                 where m.workspace_id = ws and m.user_id = auth.uid() and m.role in ('owner','admin'))
$$;

-- ───────── billing ─────────
create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references workspaces(id) on delete cascade,
  stripe_customer_id text not null,
  stripe_subscription_id text unique,
  plan text not null check (plan in ('pro','pro_plus','team')),
  status text not null check (status in ('active','trialing','past_due','canceled','incomplete')),
  cancel_at_period_end boolean not null default false,
  pending_plan text check (pending_plan in ('pro','pro_plus','team')),  -- downgrade al renovar
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on subscriptions (stripe_customer_id);

create table licenses (            -- licencias de por vida / códigos vendidos aparte (opcional)
  id uuid primary key default gen_random_uuid(),
  key_hash text not null unique,
  user_id uuid references profiles(id) on delete set null,
  kind text not null default 'lifetime' check (kind in ('lifetime','promo')),
  max_activations int not null default 3,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on licenses (user_id);

create table credit_ledger (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  delta bigint not null check (delta <> 0),
  reason text not null check (reason in
    ('annual_grant','topup','expire','reserve','release','charge','sitemap_discovery','adjustment')),
  run_id uuid,                                     -- FK abajo (runs aún no existe)
  amount_cents int,                                -- solo top-ups
  currency text check (currency ~ '^[a-z]{3}$'),
  idempotency_key text unique,                     -- id del evento de Stripe / run+fase
  balance_after bigint not null,
  created_at timestamptz not null default now(),
  constraint money_pair check ((amount_cents is null) = (currency is null))
);
create index on credit_ledger (workspace_id, created_at desc);
create index on credit_ledger (run_id);

-- Mueve créditos de forma atómica. delta negativo = gasto. Falla si no alcanza.
create or replace function apply_credits(
  ws uuid, p_delta bigint, p_reason text, p_run uuid default null,
  p_idem text default null, p_cents int default null, p_currency text default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare new_bal bigint;
begin
  if p_idem is not null and exists (select 1 from credit_ledger where idempotency_key = p_idem) then
    select credit_balance into new_bal from workspaces where id = ws;
    return new_bal;                                  -- ya aplicado (webhook repetido)
  end if;
  update workspaces set credit_balance = credit_balance + p_delta
   where id = ws and credit_balance + p_delta >= 0
   returning credit_balance into new_bal;           -- el update toma el lock de la fila
  if new_bal is null then
    raise exception 'insufficient_credits' using errcode = 'P0001';
  end if;
  insert into credit_ledger (workspace_id, delta, reason, run_id, idempotency_key,
                             amount_cents, currency, balance_after)
  values (ws, p_delta, p_reason, p_run, p_idem, p_cents, p_currency, new_bal);
  return new_bal;
end $$;
revoke all on function apply_credits from public, anon, authenticated;

create table stripe_events (        -- idempotencia de webhooks de Stripe
  id text primary key,              -- evt_...
  type text not null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ───────── automatizaciones cloud ─────────
create table automations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  created_by uuid references profiles(id) on delete set null,
  name text not null check (length(name) between 1 and 120),
  tool text not null check (tool in ('list','page','email','social','maps','catalog','sitemap')),
  config jsonb not null,                            -- misma forma que una recipe (schema_version dentro)
  schedule_preset text not null default 'off' check (schedule_preset in
    ('off','10m','30m','1h','6h','12h','daily','2d','3d','weekly','monthly','cron')),
  cron text,                                        -- solo si preset = 'cron' (MCP update_automation)
  schedule_time time,                               -- mejora vs original: hora elegida
  schedule_tz text not null default 'UTC',          -- IANA, p. ej. America/Puerto_Rico
  next_run_at timestamptz,
  status text not null default 'active' check (status in ('active','paused')),
  proxy_type text not null default 'isp' check (proxy_type in ('none','isp','residential')),
  proxy_country text check (proxy_country ~ '^[A-Z]{2}$'),
  proxy_city text,
  user_agent_preset text not null default 'desktop_chrome',
  viewport jsonb not null default '{"w":1366,"h":768}',
  cleanup boolean not null default true,
  has_cookies boolean not null default false,       -- la sesión cifrada vive en private.secrets
  bookmarked boolean not null default false,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cron_only_with_preset check ((schedule_preset = 'cron') = (cron is not null))
);
create index on automations (workspace_id, updated_at desc);
create index automations_due on automations (next_run_at) where status = 'active' and schedule_preset <> 'off';

create table google_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  google_email text not null,
  scopes text[] not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, google_email)
);
create index on google_connections (user_id);

create table integrations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  automation_id uuid not null references automations(id) on delete cascade,
  type text not null check (type in ('google_sheets','webhook')),
  mode text check (mode in ('create','replace','append')),
  google_connection_id uuid references google_connections(id) on delete set null,
  spreadsheet_id text,
  webhook_url text check (webhook_url is null or webhook_url ~ '^https://'),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sheets_shape check (type <> 'google_sheets' or mode is not null),
  constraint webhook_shape check (type <> 'webhook' or webhook_url is not null)
);
create index on integrations (automation_id);
create index on integrations (workspace_id);
create index on integrations (google_connection_id);

create table runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  automation_id uuid references automations(id) on delete set null,   -- la tabla sobrevive al borrar la automatización
  trigger text not null check (trigger in ('manual','schedule','agent','extension')),
  status text not null default 'queued'
    check (status in ('queued','running','succeeded','partial','failed','stopped','out_of_credits')),
  scheduled_for timestamptz,                         -- slot del scheduler; evita duplicados
  pages_total int,
  pages_done int not null default 0,
  pages_failed int not null default 0,
  rows_written int not null default 0,
  credits_reserved bigint not null default 0,
  credits_charged bigint not null default 0,
  worker_id text,
  heartbeat_at timestamptz,
  stop_requested boolean not null default false,
  error text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on runs (workspace_id, created_at desc);
create index on runs (automation_id, created_at desc);
create index runs_active on runs (heartbeat_at) where status = 'running';
create unique index runs_one_per_slot on runs (automation_id, scheduled_for) where scheduled_for is not null;
create unique index runs_one_active on runs (automation_id) where status in ('queued','running');

alter table credit_ledger
  add constraint credit_ledger_run_fk foreign key (run_id) references runs(id) on delete set null;

create table run_events (           -- timeline por URL
  id bigint generated always as identity primary key,
  run_id uuid not null references runs(id) on delete cascade,
  url text not null,
  status text not null check (status in ('ok','failed','retried','skipped','blocked')),
  http_status int,
  reason text,
  rows int not null default 0,
  attempt int not null default 1,
  created_at timestamptz not null default now()
);
create index on run_events (run_id, id);

-- ───────── tablas de datos en la nube ─────────
create table cloud_tables (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  automation_id uuid references automations(id) on delete set null,
  run_id uuid references runs(id) on delete set null,
  name text not null,
  tool text not null,
  source text not null default 'run' check (source in ('run','upload','agent','sitemap')),
  row_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on cloud_tables (workspace_id, created_at desc);
create index on cloud_tables (automation_id);
create index on cloud_tables (run_id);

create table cloud_columns (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references cloud_tables(id) on delete cascade,
  key text not null,                                -- clave estable dentro de rows.data
  name text not null,
  type text not null default 'text' check (type in
    ('text','number','price','date','link','image','email','phone','address','metadata')),
  position int not null,
  width int,
  hidden boolean not null default false,
  is_debug boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (table_id, key)
);
create index on cloud_columns (table_id, position);

create table cloud_rows (
  id bigint generated always as identity primary key,
  table_id uuid not null references cloud_tables(id) on delete cascade,
  idx int not null,                                 -- orden original
  data jsonb not null,
  source_url text,
  dedupe_hash text not null,                        -- md5 de data normalizado
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (table_id, idx),
  unique (table_id, dedupe_hash)                    -- "las filas duplicadas se omiten"
);
create index cloud_rows_data_gin on cloud_rows using gin (data jsonb_path_ops);

create table sitemap_discoveries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  domain text not null,
  groups jsonb not null default '[]',
  url_count int not null default 0,
  capped boolean not null default false,
  credits_charged int not null default 0,
  storage_path text,                                -- lista completa de URLs en Storage
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on sitemap_discoveries (workspace_id, domain, created_at desc);

create table webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  integration_id uuid not null references integrations(id) on delete cascade,
  run_id uuid not null references runs(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','delivered','failed','dead')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_http_status int,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (integration_id, run_id)                   -- una entrega lógica por corrida
);
create index webhook_deliveries_due on webhook_deliveries (next_attempt_at) where status in ('pending','failed');
create index on webhook_deliveries (run_id);

-- ───────── acceso para IA (MCP) ─────────
create table access_tokens (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  created_by uuid references profiles(id) on delete set null,
  name text not null,
  access_level text not null check (access_level in ('read','full')),
  token_prefix text not null,                       -- se muestra en la UI: "uws_ab12…"
  token_hash text not null unique,                  -- sha256; el token completo se muestra una sola vez
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on access_tokens (workspace_id);

create table oauth_clients (        -- registro dinámico de clientes (MCP / OAuth 2.1)
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,
  client_name text not null,
  redirect_uris text[] not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table oauth_codes (
  code_hash text primary key,
  client_id text not null references oauth_clients(client_id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  access_level text not null check (access_level in ('read','full')),
  redirect_uri text not null,
  code_challenge text not null,                     -- PKCE S256 obligatorio
  expires_at timestamptz not null default now() + interval '5 minutes',
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index on oauth_codes (client_id);
create index on oauth_codes (user_id);
create index on oauth_codes (workspace_id);

create table oauth_grants (
  id uuid primary key default gen_random_uuid(),
  client_id text not null references oauth_clients(client_id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  access_level text not null check (access_level in ('read','full')),
  refresh_token_hash text not null unique,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on oauth_grants (user_id);
create index on oauth_grants (workspace_id);
create index on oauth_grants (client_id);

create table pending_confirmations (   -- estimado → confirmar (run_automation, delete_rows, discover_sitemap…)
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  actor text not null,                               -- 'grant:<id>' | 'token:<id>' | 'user:<id>'
  action text not null,
  params jsonb not null,
  estimate_credits bigint not null default 0,
  match_count int,
  expires_at timestamptz not null default now() + interval '15 minutes',
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on pending_confirmations (workspace_id, created_at desc);
create index pending_confirmations_expiry on pending_confirmations (expires_at) where consumed_at is null;

-- ───────── triggers updated_at ─────────
do $$
declare t text;
begin
  foreach t in array array['profiles','workspaces','memberships','invitations','subscriptions','licenses',
    'automations','google_connections','integrations','runs','cloud_tables','cloud_columns','cloud_rows',
    'sitemap_discoveries','webhook_deliveries','access_tokens','oauth_clients','oauth_grants']
  loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- ───────── RLS ─────────
-- Regla general: un usuario ve lo de los workspaces donde es miembro.
-- Escrituras sensibles (créditos, runs, tokens hash, oauth) solo por service_role vía API.
do $$
declare t text;
begin
  foreach t in array array['profiles','workspaces','memberships','invitations','subscriptions','licenses',
    'credit_ledger','stripe_events','automations','google_connections','integrations','runs','run_events',
    'cloud_tables','cloud_columns','cloud_rows','sitemap_discoveries','webhook_deliveries','access_tokens',
    'oauth_clients','oauth_codes','oauth_grants','pending_confirmations']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create policy profiles_self on profiles for select using (id = auth.uid());
create policy profiles_self_update on profiles for update using (id = auth.uid());

create policy ws_read on workspaces for select using (is_member(id));
create policy ws_rename on workspaces for update using (is_admin(id));   -- columnas de plan/créditos: revocar abajo

create policy mem_read on memberships for select using (is_member(workspace_id));
create policy inv_read on invitations for select using (is_admin(workspace_id));
create policy sub_read on subscriptions for select using (is_member(workspace_id));
create policy lic_read on licenses for select using (user_id = auth.uid());
create policy ledger_read on credit_ledger for select using (is_member(workspace_id));

create policy auto_rw on automations for all using (is_member(workspace_id)) with check (is_member(workspace_id));
create policy gconn_read on google_connections for select using (is_member(workspace_id));
create policy integ_rw on integrations for all using (is_member(workspace_id)) with check (is_member(workspace_id));
create policy runs_read on runs for select using (is_member(workspace_id));
create policy run_events_read on run_events for select
  using (exists (select 1 from runs r where r.id = run_id and is_member(r.workspace_id)));

create policy ct_rw on cloud_tables for all using (is_member(workspace_id)) with check (is_member(workspace_id));
create policy cc_rw on cloud_columns for all
  using (exists (select 1 from cloud_tables t where t.id = table_id and is_member(t.workspace_id)))
  with check (exists (select 1 from cloud_tables t where t.id = table_id and is_member(t.workspace_id)));
create policy cr_rw on cloud_rows for all
  using (exists (select 1 from cloud_tables t where t.id = table_id and is_member(t.workspace_id)))
  with check (exists (select 1 from cloud_tables t where t.id = table_id and is_member(t.workspace_id)));

create policy sitemap_read on sitemap_discoveries for select using (is_member(workspace_id));
create policy deliveries_read on webhook_deliveries for select
  using (exists (select 1 from integrations i where i.id = integration_id and is_member(i.workspace_id)));
create policy tokens_read on access_tokens for select using (is_admin(workspace_id));
create policy grants_read on oauth_grants for select using (user_id = auth.uid());
-- stripe_events, oauth_clients, oauth_codes, pending_confirmations: sin políticas → solo service_role.

-- Plan, asientos y créditos no se tocan desde el cliente aunque sea admin.
revoke update on workspaces from authenticated;
grant update (name) on workspaces to authenticated;

-- Secretos (cookies clonadas, refresh tokens de Google, secretos HMAC de webhooks):
-- esquema privado que PostgREST no expone; solo service_role. Cifrados en la app (AES-GCM, llave en env).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.secrets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  owner_table text not null check (owner_table in ('automations','google_connections','integrations')),
  owner_id uuid not null,
  ciphertext bytea not null,
  key_version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_table, owner_id)
);
create index on private.secrets (workspace_id);
create trigger secrets_updated before update on private.secrets for each row execute function public.set_updated_at();

-- ───────── colas y cron ─────────
select pgmq.create('runs');
select pgmq.create('deliveries');
-- Los jobs (scheduler, reaper, limpieza) se registran con cron.schedule en la migración 0002,
-- ver architecture.md → Jobs.
