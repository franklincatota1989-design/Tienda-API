// 1. Llamar a Express y a cors
const express = require('express');
const cors = require('cors');

// 2. Llamar a las rutas
const routesCategoria = require('./routes/routesCategoria.js');
const routesProducto = require('./routes/routesProducto.js');
const routesPedido = require('./routes/routesPedido.js');
const routesAuth = require('./routes/routesAuth.js');

// 3. Crear la aplicación, permitir peticiones desde Angular (CORS) y leer JSON
const app = express();
const origenes = (process.env.CORS_ORIGIN || 'http://localhost:4200').split(',');
app.use(cors({ origin: origenes }));
app.use(express.json());

// 4. Ruta de bienvenida (sirve para comprobar que la API está en línea)
app.get('/', (req, res) => {
  res.json({ api: 'Jeymi Store', estado: 'en línea' });
});

// 5. Rutas de la API, todas con el prefijo /api
app.use('/api/categorias', routesCategoria);
app.use('/api/productos', routesProducto);
app.use('/api/pedidos', routesPedido);
app.use('/api/auth', routesAuth);

// 6. Ruta no encontrada (404)
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// 7. Manejo de errores: JSON mal escrito → 400, cualquier otro → 500
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El body no es un JSON válido' });
  }
  console.error(err.stack);
  res.status(500).json({ error: 'Error interno del servidor' });
});

// Exportar la aplicación para usarla en index.js
module.exports = app;
