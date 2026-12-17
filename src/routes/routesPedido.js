const { Router } = require('express');
const control = require('../Controllers/ControllerPedido.js');
const verificarToken = require('../middlewares/verificarToken.js');
const soloAdmin = require('../middlewares/soloAdmin.js');
const soloCliente = require('../middlewares/soloCliente.js');

const routesPedido = Router();

// Cliente con sesión: comprar y ver SUS pedidos
// (/mios va antes de /:id para que "mios" no se tome como un id)
routesPedido.post('/', verificarToken, soloCliente, control.crearPedido);
routesPedido.get('/mios', verificarToken, soloCliente, control.misPedidos);

// Panel de administración: ver pedidos y cambiar su estado
routesPedido.get('/', verificarToken, soloAdmin, control.listarPedidos);
routesPedido.get('/:id', verificarToken, soloAdmin, control.obtenerPedido);
routesPedido.patch('/:id/estado', verificarToken, soloAdmin, control.cambiarEstado);

module.exports = routesPedido;
