const { Router } = require('express');
const control = require('../Controllers/ControllerProducto.js');
const verificarToken = require('../middlewares/verificarToken.js');
const soloAdmin = require('../middlewares/soloAdmin.js');

const routesProducto = Router();

// Catálogo (libre): GET /api/productos?buscar=...&categoria=...
routesProducto.get('/', control.listarProductos);
routesProducto.get('/:id', control.obtenerProductoPorId);

// Panel de administración
routesProducto.post('/', verificarToken, soloAdmin, control.crearProducto);
routesProducto.put('/:id', verificarToken, soloAdmin, control.actualizarProducto);
routesProducto.delete('/:id', verificarToken, soloAdmin, control.eliminarProducto);

module.exports = routesProducto;
