# Cambios

## Sin publicar

- Strapi pasa de 5.62.0 a 5.66.0 y `npm audit` del CMS baja de 54 avisos (20 moderados, 33 altos, 1 crítico en `cross-spawn` 7.0.6) a 30 (15 moderados, 15 altos).
- `image` del producto pasa a media múltiple y conserva las fotos ya cargadas. El seed deja 4 en el body de algodón, 2 en el gorrito y 1 en el body bordado; la manta sigue sin foto.
- CI corre `scripts/verify.sh --skip-screens` en cada pull request y en cada push a main.
- Hay CI en GitHub Actions: npm ci y npm run build.
- Quedó el registro de decisiones de la tarjeta v2 y el filtro v2 en `docs/DECISIONES-DISENO.md`, para leerlo antes de tocar un componente.
- `scripts/verify.sh`, en la raíz del monorepo, arranca este CMS con una base SQLite nueva, corre el seed y apaga el proceso al salir.
- Se ordenó la documentación: la tienda no pide `populate=*` (pide las relaciones por nombre y `/api/tienda`) y `.nvmrc` pasa a 22.23.4.
- El producto tiene `pieza_unica` (por defecto no). Cada variante es una fila de talle y color: `stock_quantity` es obligatorio, entero, mínimo 0 y por defecto 0, y `color_hex` es opcional (`#RRGGBB`). "Última unidad" no se guarda: la tienda la muestra cuando el stock es 1. El seed deja un ejemplo de cada caso.
- Hay un tipo único Tienda (`nombre`, `whatsapp`, `texto_envio`, `moneda`). `GET /api/tienda` es público y el seed lo deja en Mini Gonzi, con el WhatsApp vacío.
- El slug de producto y de categoría pasa a `uid` (sale del nombre, es obligatorio y único) y la descripción del producto pasa a texto largo. La imagen del producto y la de la categoría solo aceptan imágenes.
- Producto y categoría pasan a many-to-many: un producto puede tener varias categorías y una categoría varios productos. El seed deja Bodies en el body y en la manta, y el body también en Accesorios.
- Strapi pasa de 5.18.1 a 5.62.0. Hace falta Node.js 22.19 o más nuevo.
- `npm run seed` carga 2 categorías y 4 productos publicados. La manta y el body bordado quedan sin foto. No duplica si lo corrés otra vez.
- Sin datos de Cloudinary, los archivos se guardan en esta máquina. La imagen del producto ya no es obligatoria.
- Al arrancar, el rol Public queda con `find` y `findOne` en productos, categorías, variantes y conjuntos, y `find` en Tienda, así la tienda lee el catálogo sin marcar permisos a mano.
- Se sacó el tipo único Debug y `GET /api/debug/env`. Esa ruta no pedía usuario y devolvía el nombre y la clave de Cloudinary.
- Arranque local con SQLite después de `npm ci`: se agregó `better-sqlite3` 11.3.0, se completó `.env.example`, el README y `.nvmrc` (Node 22).
