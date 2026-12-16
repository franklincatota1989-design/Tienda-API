const { Router } = require('express');
const control = require('../Controllers/ControllerAuth.js');
const verificarToken = require('../middlewares/verificarToken.js');

const routesAuth = Router();

// Inicio de sesión del administrador
routesAuth.post('/login', control.login);
// Datos de quien inició sesión
routesAuth.get('/perfil', verificarToken, control.perfil);

module.exports = routesAuth;
