import { defineConfig } from 'wxt'
import tailwindcss from '@tailwindcss/vite'

// El nombre es provisional: replica-brand lo cambia en un solo lugar (lib/brand.ts + aquí).
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  srcDir: '.',
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'Replica Scraper (provisional)',
    description: 'Convierte listas de cualquier página en una tabla y expórtala.',
    permissions: ['sidePanel', 'storage', 'scripting', 'tabs', 'unlimitedStorage', 'downloads'],
    host_permissions: ['<all_urls>'],
    action: { default_title: 'Abrir el panel' },
    side_panel: { default_path: 'sidepanel.html' },
  },
})
