# Changelog

## 2026-12-10

- La tarjeta recorre las fotos del producto, con puntitos y contador, y el build guarda la lista completa.
- El buscador con texto muestra el borde y la X para borrar, y los títulos del catálogo usan Fraunces.
- El build sigue usando la primera foto cuando el CMS devuelve `image` como lista.
- El filtro iguala a Figma la muestra de color (31 px), el nombre elegido, las pastillas de talle, el precio único, el borde de Limpiar y el ícono de los chips.

## 2026-12-08

- CI corre `scripts/verify.sh --skip-screens` en cada pull request y en cada push a main.

## 2026-12-07

- Hay CI en GitHub Actions: npm ci, npm test y npm run build contra el CMS con el seed.
- Quedó el registro de decisiones de la tarjeta v2 y el filtro v2 en `docs/DECISIONES-DISENO.md`, para leerlo antes de tocar un componente.
- `scripts/verify.sh`, en la raíz del monorepo, corre las pruebas y el build de esta tienda, levanta la preview contra el CMS y guarda tres capturas de 390×844 en `verify-output/`.
- El README y la doc del content layer nombran los filtros `precio` y `stock=1` de la URL, los 81 tests, y el diagrama apunta a `apps/cms`. `docs/COMPLETE_SPECIFICATIONS.md` avisa que es una spec histórica.

## 2026-11-18

- El catálogo usa la tarjeta v2 de Figma, con estados de stock y foto 1:1; el CMS actual entrega una sola imagen por producto.
- El catálogo adopta Filtro v2: atajos con fotos del CMS, panel inferior, resultados con chips y filtros de precio y stock en la URL.
- El carrito muestra el subtotal de la línea cuando hay más de una unidad, y quedan el favicon, los títulos y la guía de datos.
- El carrito arma el pedido y abre WhatsApp; si la tienda no cargó el número, el botón queda deshabilitado.
- El carrito queda guardado en el navegador: aviso al agregar, contador y página para revisar el pedido. WhatsApp sigue para después.
- La ficha elige talle y color según el stock; el botón avisa y todavía no arma el carrito.
- El catálogo se puede buscar y filtrar por categoría, talle y color, y ordenar.
- La base visual (colores, tipo, radios y sombras) queda en tokens, con un layout común y el nombre de la tienda.
- El build baja variantes, categorías y la Tienda, y deja listo el cálculo de stock y el precio en pesos.
- El inicio es el catálogo: grilla de dos columnas, precio, etiqueta de stock y páginas de a 24.

## 2026-11-13

- Astro pasa a 7.4.11 (Node 22.23.4), la config de contenido queda en `src/content.config.ts` y la ficha deja de pedir Tailwind por el CDN.
- El build acepta provider_metadata nulo del proveedor local, y las fotos con ruta relativa quedan con la URL absoluta del CMS.

## 2026-11-12

- El build acepta los campos vacíos que permite el CMS (descripción y orden de la categoría; stock, umbral y estado de la variante; peso en texto) y baja el catálogo completo, página por página.
- La home muestra el nombre del producto, el JSON-LD de la ficha sale con los datos reales, y si no hay imagen no queda un og:image vacío ni un img sin src. El README explica cómo correr la tienda y Node queda fijado en 22.
