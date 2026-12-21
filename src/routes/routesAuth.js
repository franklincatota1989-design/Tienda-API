const { Router } = require('express');
const control = require('../Controllers/ControllerAuth.js');
const verificarToken = require('../middlewares/verificarToken.js');

const routesAuth = Router();

// Crear cuenta de cliente (libre)
routesAuth.post('/registro', control.registro);
// Inicio de sesión del cliente o del administrador
routesAuth.post('/login', control.login);

// Recuperar la clave olvidada (libre): pedir el enlace y crear la clave nueva
routesAuth.post('/olvide', control.olvideClave);
routesAuth.post('/restablecer', control.restablecerClave);

// Mi cuenta (con token): ver y editar datos, cambiar la clave
routesAuth.get('/perfil', verificarToken, control.perfil);
routesAuth.put('/perfil', verificarToken, control.actualizarPerfil);
routesAuth.put('/clave', verificarToken, control.cambiarClave);

module.exports = routesAuth;