# Mini Gonzi — CMS

Este proyecto es el CMS de la tienda Mini Gonzi. Corre [Strapi](https://strapi.io) 5.66.0. Ahí cargás productos, categorías, variantes, conjuntos y promociones. La tienda en sí es otra app, en Astro: [`apps/storefront`](../storefront/README.md). Esa app lee esta API; este CMS no la llama.

## Tipos de contenido

- **Product**: un producto (nombre, descripción, slug, precio base, imágenes — ninguna, una o varias —, si está destacado o activo). `pieza_unica` es un sí/no, por defecto no: marca una prenda de una sola. No es el stock.
- **Category**: una categoría, con slug, orden y la posibilidad de colgar subcategorías.
- **Product variant**: una fila por talle y color, ligada al producto (varias variantes, un producto). No es un componente. `stock_quantity` es obligatorio, entero, mínimo 0 y por defecto 0. `color_hex` es opcional y tiene que ser `#RRGGBB` (el color del cuadradito). `price` sigue siendo opcional: si está vacío, vale el precio base del producto. "Última unidad" no se guarda. La tienda la muestra cuando `stock_quantity` es 1. Sin stock es `stock_quantity` en 0.
- **Product set**: un conjunto de productos, con su propio precio.
- **Promotion**: una promo, con descuento por porcentaje o por monto fijo, fechas y código.
- **Tienda**: un solo registro, el que edita el admin. `nombre` (obligatorio, por ejemplo Mini Gonzi), `whatsapp` (opcional, solo dígitos, de 8 a 15; el número lo carga el admin), `texto_envio` (por defecto "A coordinar") y `moneda` (por defecto "ARS"). La tienda lo lee con `GET /api/tienda`.

## Qué necesitás

- Node.js 22.19 o más nuevo (hasta 26). El archivo `.nvmrc` pide 22.23.4, igual que la raíz y la tienda. Strapi 5.66 usa undici 8 y no arranca en un Node 22 más viejo.
- npm, el que viene con esa versión de Node.

En local la base es SQLite. No hace falta instalar Postgres ni el driver a mano: `better-sqlite3` 11.3.0 ya está en las dependencias. `pg` queda para producción.

## Cómo correrlo en tu máquina

```bash
nvm use
npm ci
cp .env.example .env
npm run develop
```

La primera vez tarda un poco: Strapi arma el panel de admin. Cuando termina, el log dice que el servidor está en `http://localhost:1337`.

- Panel: http://localhost:1337/admin
- API: http://localhost:1337/api

## Primer administrador

La primera vez que abrís `/admin`, Strapi te pide crear el usuario administrador (nombre, email y contraseña). Ese usuario entra al panel. No sale del `.env`: lo guardás en esa pantalla. Si antes corrés `npm run seed` y todavía no había administrador, el script lo crea y te muestra el email y la clave en la terminal.

## Para que la tienda pueda leer

La app pública pide, sin token, lo que arma `src/lib/strapi-loader.ts` en la tienda:

- `GET /api/products` con `populate[image]`, `populate[categories]`, `populate[product_variants]` y `populate[product_sets]`
- `GET /api/categories` con `populate[image]`, `populate[products]`, `populate[subcategories]`, `populate[category]` y `populate[product_sets]`
- `GET /api/tienda`

Al arrancar, el CMS le asegura al rol **Public** permiso de solo lectura (`find` y `findOne`) en **Product**, **Category**, **Product variant** y **Product set**, y `find` en **Tienda** (`GET /api/tienda`; es un tipo único y no tiene `findOne`). Si el permiso ya está, no crea otro. Si marcaste algo más a mano, lo deja. No habilita `create`, `update` ni `delete`, y no toca **Promotion**.

Esas claves piden las relaciones del primer nivel (`populate[clave]=true`, no `populate=*`). Strapi las devuelve solo si el rol puede hacer `find` en el tipo relacionado. Sin eso, `product_variants` y `product_sets` no salen en el JSON, aunque el producto o la categoría sí. Por eso la variante y el conjunto entran en esa lectura. `findOne` queda junto a `find` para leer un ítem por id.

No hace falta entrar a **Settings → Users & Permissions plugin → Roles → Public** para marcarlos.

## Variables de entorno

Están todas en `.env.example`, agrupadas y comentadas. Copiá ese archivo a `.env`. Los valores de ejemplo son de relleno: no pongas claves reales en el repo.

En local dejá `DATABASE_CLIENT=sqlite`. El archivo de la base queda en `.tmp/data.db`.

Para Postgres (producción), cambiá `DATABASE_CLIENT` a `postgres` y descomentá `DATABASE_URL`, o el host, el puerto, el nombre, el usuario y la clave. Las opciones de conexión segura, el esquema y el tamaño del pool también están en el ejemplo. El paquete `pg` ya está instalado.

Cloudinary (`CLOUDINARY_NAME`, `CLOUDINARY_KEY`, `CLOUDINARY_SECRET`) es el lugar de las imágenes cuando las tres variables tienen valor. Si las dejás vacías, Strapi guarda los archivos en `public/uploads` de esta máquina. El admin abre igual, y podés subir archivos sin una cuenta de Cloudinary.

## Cómo se conecta con la tienda

La tienda en [`apps/storefront`](../storefront/README.md) usa la variable `STRAPI_URL` (si no está, usa `http://localhost:1337`). Al construir el sitio, `src/lib/strapi-loader.ts` hace:

- `GET {STRAPI_URL}/api/products` con `populate` de `image`, `categories`, `product_variants` y `product_sets`
- `GET {STRAPI_URL}/api/categories` con `populate` de `image`, `products`, `subcategories`, `category` y `product_sets`
- `GET {STRAPI_URL}/api/tienda`

Esos datos alimentan las colecciones de Astro (productos y categorías). Por eso este CMS tiene que estar corriendo. El permiso de lectura del rol Public se aplica solo al arrancar, como dice la sección anterior. Las imágenes salen de Cloudinary si configuraste la cuenta, o de `public/uploads` si no.

## Probar todo junto

El CMS y la tienda viven en carpetas distintas. Desde la raíz del monorepo, para iniciar el CMS:

```bash
cd apps/cms
nvm use
npm ci
cp .env.example .env
npm run develop
```

Cuando el log dice que el servidor está en `http://localhost:1337`, en otra terminal, desde esta misma carpeta:

```bash
npm run seed
```

Eso publica 2 categorías y 4 productos de ejemplo, con variantes. El body de algodón queda con 4 fotos, el gorrito con 2 y el body bordado con 1. La manta queda sin foto. El body de algodón tiene varios talles y colores: una combinación queda en 1 (última unidad) y otra en 0. El gorrito es "Talle único". La manta tiene todas las variantes en 0. El body bordado es pieza única, con una sola variante y stock 1. También publica la Tienda: nombre "Mini Gonzi", texto de envío "A coordinar", moneda "ARS" y el WhatsApp vacío. Si lo corrés de nuevo, no duplica: un producto que ya estaba no gana fotos nuevas. La lectura pública ya quedó hecha al arrancar; el seed no toca permisos. La primera vez, si todavía no creaste el administrador, el script lo crea y te muestra el email y la clave. Quedan en `.tmp/seed-admin.json`. Si el administrador ya existía, poné `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` en el `.env`.

En otra terminal, desde la raíz del monorepo, levantá la tienda en [`apps/storefront`](../storefront/README.md):

```bash
cd apps/storefront
nvm use
npm ci
STRAPI_URL=http://localhost:1337 npm run build && npm run preview
```
