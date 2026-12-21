# Tienda-API · Jeymi Store

API REST de **Jeymi Store**, tienda en línea de moda femenina hecha en Ecuador.
Proyecto final de **Desarrollo Web 2** · Instituto Superior Tecnológico Quito (ITQ) · Franklin Catota.

- **API publicada:** https://tienda-api-production-35a7e4de.up.railway.app
- **Tienda (front-end):** https://github.com/franklincatota1989-design/Tienda-WebRopa

## Tecnologías

Node.js 20+ · Express 5 · PostgreSQL · `pg` · `dotenv` · `cors` · `bcryptjs` · `jsonwebtoken` · `qrcode`

## Estructura (arquitectura por capas)

```
Tienda-API/
├── index.js               → carga .env y enciende el servidor
├── database/              → script SQL y migración
├── postman/               → colección de pruebas
└── src/
    ├── app.js             → CORS, JSON, rutas /api/... y manejo de errores
    ├── config/db.js       → conexión (Pool) a PostgreSQL
    ├── routes/            → URL + método HTTP + middlewares
    ├── Controllers/       → validan los datos y eligen el código HTTP
    ├── models/            → consultas SQL parametrizadas ($1, $2…)
    ├── middlewares/       → verificarToken, soloAdmin, soloCliente
    └── utils/correo.js    → envío del enlace para recuperar la clave
```

## Cómo ejecutar en tu computadora

**Requisitos:** Node.js 20 o superior, pnpm (`npm install -g pnpm`), PostgreSQL y pgAdmin.

1. **Base de datos.** En pgAdmin crea la base `tienda_ropa`, abre la Query Tool y ejecuta
   `database/tienda_ropa.sql`. Luego ejecuta `database/migracion-railway.sql`.
2. **Instala las dependencias:**
   ```bash
   pnpm install
   ```
3. **Configura las variables.** Copia `.env.example` como `.env` y completa tus datos:
   ```bash
   copy .env.example .env      # Windows  (en Mac/Linux: cp .env.example .env)
   ```
   | Variable | Para qué sirve |
   |---|---|
   | `PORT` | Puerto de la API (3000) |
   | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Conexión a PostgreSQL |
   | `JWT_SECRET`, `JWT_EXPIRES` | Firma y duración del token de sesión |
   | `CORS_ORIGIN` | Dirección de la tienda que puede usar la API (`http://localhost:4200`) |
   | `FRONT_URL` | Dirección de la tienda, para el enlace del QR y de "recuperar clave" |
   | `RESEND_API_KEY` | Opcional: envío real de correos. Vacío = el enlace sale en la consola |
4. **Enciende la API:**
   ```bash
   pnpm run dev     # se reinicia sola al guardar cambios
   ```
   Abre http://localhost:3000/api/productos: deben salir las prendas en JSON.

> El archivo `.env` contiene claves y **no se sube a GitHub** (está en `.gitignore`).

## Endpoints (prefijo `/api`)

| Método | Ruta | Acceso | Respuestas |
|---|---|---|---|
| GET | `/productos?buscar=&categoria=` · `/productos/:id` | Libre | 200, 400, 404 |
| POST · PUT · DELETE | `/productos` · `/productos/:id` | Admin | 201, 200, 204, 400, 401, 403, 404 |
| GET | `/categorias` · `/categorias/:id` | Libre | 200, 400, 404 |
| POST · PUT · DELETE | `/categorias` · `/categorias/:id` | Admin | 201, 200, 204, 400, 401, 403, 404, 409 |
| POST | `/auth/registro` · `/auth/login` | Libre | 201/200, 400, 401, 409 |
| GET · PUT | `/auth/perfil` | Cliente | 200, 400, 401 |
| PUT | `/auth/clave` | Cliente | 200, 400, 401 |
| POST | `/auth/olvide` · `/auth/restablecer` | Libre | 200, 400 |
| POST | `/pedidos` | Cliente | 201, 400, 401, 403 |
| GET | `/pedidos/mios` | Cliente | 200, 401 |
| GET | `/pedidos/:id/qr` (`?formato=png`) | Cliente dueño | 200, 400, 404 |
| PATCH | `/pedidos/:id/cancelar` | Cliente dueño | 200, 404, 409 |
| GET | `/pedidos/verificar/:codigo` | Libre (lo abre el QR) | 200, 400, 404 |
| PATCH | `/pedidos/verificar/:codigo/entregar` | Admin | 200, 403, 404, 409 |
| GET | `/pedidos?estado=` · `/pedidos/:id` · `/pedidos/resumen` | Admin | 200, 400, 401, 403, 404 |
| PATCH | `/pedidos/:id/estado` | Admin | 200, 400, 401, 403, 404, 409 |

Las rutas protegidas necesitan el encabezado `Authorization: Bearer <token>`, que devuelve el login.

## Decisiones importantes

- **Productos y categorías no se eliminan:** `DELETE` los **desactiva** (`activo = false`); dejan de verse en el catálogo sin romper los pedidos antiguos.
- **El pedido se crea en una transacción:** se descuenta el stock solo si alcanza; si algo falla, se deshace todo. Al cancelar, el stock vuelve.
- **El precio y el cliente nunca vienen del navegador:** el precio se toma de la tabla `productos` y el cliente, del token.
- **Claves cifradas con bcrypt** y consultas siempre parametrizadas.
- **El QR lleva un UUID** (no el número del pedido, que se podría adivinar).
- **Métodos de pago:** efectivo o transferencia, los dos contra entrega.

## Pruebas

Importa en Postman la colección de la carpeta `postman/`. Primero ejecuta el login para obtener el token.

## Publicación

- **Railway:** servicio PostgreSQL + esta API desde GitHub. Variables: `DB_HOST=${{Postgres.PGHOST}}`, `DB_PORT=${{Postgres.PGPORT}}`, `DB_USER=${{Postgres.PGUSER}}`, `DB_PASSWORD=${{Postgres.PGPASSWORD}}`, `DB_NAME=${{Postgres.PGDATABASE}}`, `JWT_SECRET`, `JWT_EXPIRES`, `CORS_ORIGIN` y `FRONT_URL` (URL de Vercel).
- Cada `git push` vuelve a publicar la API automáticamente.
