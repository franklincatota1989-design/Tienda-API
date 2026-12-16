# ropa-api · API REST de Kuyay Moda

Express 5 + PostgreSQL, arquitectura por capas (`routes` → `Controllers` → `models`).

```bash
pnpm install
cp .env.example .env     # y completar los datos de tu PostgreSQL
pnpm dev                 # http://localhost:3000
```

| Método | Ruta | Acceso | Respuestas |
|---|---|---|---|
| POST | /api/auth/login | libre | 200, 400, 401 |
| GET | /api/auth/perfil | token | 200, 401 |
| GET | /api/categorias · /api/categorias/:id | libre | 200, 400, 404 |
| POST · PUT · DELETE | /api/categorias(/:id) | admin | 201, 200, 204, 400, 401, 403, 404, 409 |
| GET | /api/productos?buscar=&categoria= · /api/productos/:id | libre | 200, 400, 404 |
| POST · PUT · DELETE | /api/productos(/:id) | admin | 201, 200, 204, 400, 401, 403, 404 |
| POST | /api/pedidos | libre (formulario de compra) | 201, 400 |
| GET | /api/pedidos?estado= · /api/pedidos/:id | admin | 200, 400, 401, 404 |
| PATCH | /api/pedidos/:id/estado | admin | 200, 400, 401, 404 |
