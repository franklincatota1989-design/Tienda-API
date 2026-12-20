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
routesPedido.get('/:id/qr', verificarToken, soloCliente, control.generarQR);
routesPedido.patch('/:id/cancelar', verificarToken, soloCliente, control.cancelarMiPedido);

// Código QR: verificar es LIBRE (lo abre el celular); entregar es solo del admin
routesPedido.get('/verificar/:codigo', control.verificarQR);
routesPedido.patch('/verificar/:codigo/entregar', verificarToken, soloAdmin, control.entregarPedido);

// Panel de administración: estadísticas, ver pedidos y cambiar su estado
// (/resumen va antes de /:id para que "resumen" no se tome como un id)
routesPedido.get('/resumen', verificarToken, soloAdmin, control.resumen);
routesPedido.get('/', verificarToken, soloAdmin, control.listarPedidos);
routesPedido.get('/:id', verificarToken, soloAdmin, control.obtenerPedido);
routesPedido.patch('/:id/estado', verificarToken, soloAdmin, control.cambiarEstado);

module.exports = routesPedido;
