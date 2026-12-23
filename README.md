# Pizzería La Tentación · Carta digital

Carta digital estática (GitHub Pages) con panel de gestión en `/panel/`.

- Web: https://pizzeria-la-tentacion.pages.dev/
- Panel: https://pizzeria-la-tentacion.pages.dev/panel/
- API: Cloudflare Worker `pizzeria-la-tentacion-api` + KV `pizzeria-la-tentacion-carta` (plan gratuito). Código en `worker/worker.js`.
- `data/carta.json`: carta inicial y respaldo si la API no responde.
- Credenciales: fuera del repo (`acceso-panel.txt`, en .gitignore).

KK Digital Studio · v1.2.0
