// Genera productos falsos deterministas para las páginas de prueba.
window.product = (i) => ({
  title: `Producto de prueba número ${i}`,
  price: `$${(10 + (i * 7) % 90).toFixed(2)}`,
  rating: (3 + (i % 20) / 10).toFixed(1),
  img: `/img.svg?i=${i}`,
  href: `/p/${1000 + i}`,
});
window.card = (p) => `<article class="card product-card"><a class="link" href="${p.href}"><img class="thumb" data-src="${p.img}" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt=""></a>
  <h3 class="title"><a href="${p.href}">${p.title}</a></h3><span class="price">${p.price}</span>
  <span class="stars" role="img" aria-label="${p.rating} de 5 estrellas"></span><button class="add">Agregar</button></article>`;
