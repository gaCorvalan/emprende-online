# Reglas para agentes

Reglas cortas para programar en este repo.

## El repo

Monorepo. No hay un workspace de npm en la raíz: cada app tiene su `package.json` y se despliega sola.

- Cómo está armado y cómo se levantan las dos: [README.md](README.md)
- Tienda (Astro): [apps/storefront/README.md](apps/storefront/README.md)
- CMS (Strapi): [apps/cms/README.md](apps/cms/README.md)

## Antes de dar un cambio por hecho

Corré `scripts/verify.sh` desde la raíz, con el Node del `.nvmrc`. Eso prueba que el cambio funciona:

- `scripts/verify.sh --skip-screens` corre pruebas, build y preview, sin abrir el navegador.
- `scripts/verify.sh --only cms` prueba solo el CMS.
- `scripts/verify.sh --only storefront` prueba solo la tienda. El CMS tiene que estar respondiendo.

El detalle está en [.cursor/skills/verify/SKILL.md](.cursor/skills/verify/SKILL.md).

## PRs

- PRs chicos.
- Una línea por PR en el `CHANGELOG.md` de cada app que toques: [CMS](apps/cms/CHANGELOG.md), [tienda](apps/storefront/CHANGELOG.md).
- Si un cambio toca el CMS y la tienda, va en 2 PRs: primero el CMS. Si es chiquito, puede ir en uno solo.

## Diseño

Antes de tocar un componente, leé [docs/DECISIONES-DISENO.md](docs/DECISIONES-DISENO.md) y respetalo. Si te apartás, decilo.

Leé los nodos de Figma vos, con el MCP de Figma, y usá sus tokens. No escribas una spec a mano. Si el MCP de Figma no está accesible, parate y avisá.

## Qué no hacer

No subas secretos, claves, tokens ni teléfonos. No hagas merge, no despliegues y no borres ramas.

## Qué se controla hoy

| Regla | Qué la hace cumplir hoy |
| --- | --- |
| Probar el cambio con `scripts/verify.sh` (`--skip-screens`, `--only cms`, `--only storefront`) | `scripts/verify.sh` |
| PRs chicos, con una línea en el CHANGELOG | solo esta regla |
| CMS y tienda en 2 PRs, el CMS primero | solo esta regla |
| Leer el registro y los nodos de Figma con el MCP | solo esta regla |
| No subir secretos, claves, tokens ni teléfonos | solo esta regla |
| No hacer merge, no desplegar, no borrar ramas | solo esta regla |
| CI | en cada pull request y en cada push a main corre `scripts/verify.sh --skip-screens` |
