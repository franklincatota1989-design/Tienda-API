const { Router } = require('express');
const control = require('../Controllers/ControllerAuth.js');
const verificarToken = require('../middlewares/verificarToken.js');

const routesAuth = Router();

// Crear cuenta de cliente (libre)
routesAuth.post('/registro', control.registro);
// Inicio de sesión del cliente o del administrador
routesAuth.post('/login', control.login);
// Datos de quien inició sesión
routesAuth.get('/perfil', verificarToken, control.perfil);

module.exports = routesAuth;
