// Llamar al Router de express (con llaves: solo traemos Router)
const { Router } = require('express');
const control = require('../Controllers/ControllerCategoria.js');
const verificarToken = require('../middlewares/verificarToken.js');
const soloAdmin = require('../middlewares/soloAdmin.js');

const routesCategoria = Router();

// Rutas libres: la tienda necesita mostrar las categorías
routesCategoria.get('/', control.listarCategorias);
routesCategoria.get('/:id', control.obtenerCategoriaPorId);

// Rutas del panel: primero el token, luego el rol admin
routesCategoria.post('/', verificarToken, soloAdmin, control.crearCategoria);
routesCategoria.put('/:id', verificarToken, soloAdmin, control.actualizarCategoria);
routesCategoria.delete('/:id', verificarToken, soloAdmin, control.eliminarCategoria);

module.exports = routesCategoria;
