const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Cliente = require('../models/modelCliente.js');

// Firma el token con el id y el rol (nunca la clave)
function firmarToken(usuario) {
    return jwt.sign(
        { id: usuario.id, rol: usuario.rol },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES || '2h' });
}

// Lo que se devuelve al iniciar sesión o registrarse
const respuestaSesion = usuario => ({
    token: firmarToken(usuario),
    usuario: { id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol }
});

// POST /api/auth/login  body: { email, password }   (cliente o administrador)
async function login(req, res, next) {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
        return res.status(400).json({ error: 'Email y clave son obligatorios' });
    }
    try {
        // 1. ¿Existe la cuenta y tiene clave? (quien compró sin registrarse no tiene)
        const usuario = await Cliente.buscarPorEmail(String(email).trim().toLowerCase());
        // 2. ¿La clave coincide con el hash guardado?
        const ok = usuario?.password && await bcrypt.compare(String(password), usuario.password);
        if (!ok) {
            // Mismo mensaje en los dos casos: no damos pistas
            return res.status(401).json({ error: 'Email o clave incorrectos' });
        }
        res.status(200).json(respuestaSesion(usuario));
    } catch (error) { next(error); }
}

// Valida los datos del formulario de registro
function validarRegistro(body = {}) {
    const texto = v => (typeof v === 'string' ? v.trim() : '');
    const datos = {
        nombre: texto(body.nombre),
        email: texto(body.email).toLowerCase(),
        telefono: texto(body.telefono),
        direccion: texto(body.direccion),
        password: typeof body.password === 'string' ? body.password : '',
    };
    const errores = [];
    if (datos.nombre.length < 3 || datos.nombre.length > 100) errores.push('El nombre debe tener entre 3 y 100 caracteres');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email) || datos.email.length > 120) errores.push('El correo no es válido');
    if (!/^0\d{9}$/.test(datos.telefono)) errores.push('El teléfono debe tener 10 dígitos y empezar con 0');
    if (datos.direccion.length < 5 || datos.direccion.length > 200) errores.push('La dirección debe tener entre 5 y 200 caracteres');
    if (datos.password.length < 8 || datos.password.length > 72) errores.push('La clave debe tener entre 8 y 72 caracteres');
    return { datos, errores };
}

// POST /api/auth/registro  body: { nombre, email, telefono, direccion, password }
// El rol SIEMPRE es 'cliente': nadie puede registrarse como administrador.
async function registro(req, res, next) {
    const { datos, errores } = validarRegistro(req.body);
    if (errores.length) return res.status(400).json({ errores });
    try {
        const hash = await bcrypt.hash(datos.password, 10);
        const usuario = await Cliente.registrar({ ...datos, hash });
        if (!usuario) {
            return res.status(409).json({ error: 'Ese correo ya tiene una cuenta. Inicia sesión.' });
        }
        // Queda con la sesión iniciada: puede comprar de inmediato
        res.status(201).json(respuestaSesion(usuario));
    } catch (error) { next(error); }
}

// GET /api/auth/perfil  (con token)
async function perfil(req, res, next) {
    try {
        const usuario = await Cliente.obtenerClientePorId(req.usuario.id);
        if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' });
        res.status(200).json(usuario);
    } catch (error) { next(error); }
}

module.exports = { login, registro, perfil };
