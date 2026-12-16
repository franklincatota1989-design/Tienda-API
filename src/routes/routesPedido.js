const { Router } = require('express');
const control = require('../Controllers/ControllerPedido.js');
const verificarToken = require('../middlewares/verificarToken.js');
const soloAdmin = require('../middlewares/soloAdmin.js');

const routesPedido = Router();

// La tienda registra el pedido sin iniciar sesión (formulario de compra)
routesPedido.post('/', control.crearPedido);

// Panel de administración: ver pedidos y cambiar su estado
routesPedido.get('/', verificarToken, soloAdmin, control.listarPedidos);
routesPedido.get('/:id', verificarToken, soloAdmin, control.obtenerPedido);
routesPedido.patch('/:id/estado', verificarToken, soloAdmin, control.cambiarEstado);

module.exports = routesPedido;
