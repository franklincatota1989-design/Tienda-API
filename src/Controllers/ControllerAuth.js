const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const Cliente = require('../models/modelCliente.js');
const { enviarCorreo } = require('../utils/correo.js');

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

// ─── Mi cuenta ──────────────────────────────────────────────────────────────

// PUT /api/auth/perfil  (con token)  body: { nombre, telefono, direccion }
async function actualizarPerfil(req, res, next) {
    // Reutiliza las validaciones del registro (sin correo ni clave)
    const { datos, errores } = validarRegistro({
        ...req.body, email: 'x@x.co', password: 'xxxxxxxx'
    });
    if (errores.length) return res.status(400).json({ errores });
    try {
        const usuario = await Cliente.actualizarPerfil(req.usuario.id, datos);
        if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' });
        res.status(200).json(usuario);
    } catch (error) { next(error); }
}

// PUT /api/auth/clave  (con token)  body: { actual, nueva }
async function cambiarClave(req, res, next) {
    const { actual, nueva } = req.body ?? {};
    if (typeof nueva !== 'string' || nueva.length < 8 || nueva.length > 72) {
        return res.status(400).json({ errores: ['La clave nueva debe tener entre 8 y 72 caracteres'] });
    }
    try {
        const hashActual = await Cliente.obtenerHash(req.usuario.id);
        const ok = hashActual && await bcrypt.compare(String(actual ?? ''), hashActual);
        if (!ok) return res.status(400).json({ errores: ['La clave actual no es correcta'] });
        await Cliente.cambiarClave(req.usuario.id, await bcrypt.hash(nueva, 10));
        res.status(200).json({ mensaje: 'Tu clave se cambió correctamente' });
    } catch (error) { next(error); }
}

// ─── Recuperar clave ────────────────────────────────────────────────────────

const MINUTOS_ENLACE = 30;
const sha256 = texto => crypto.createHash('sha256').update(texto).digest('hex');

// POST /api/auth/olvide  body: { email }
// Responde SIEMPRE lo mismo, exista o no el correo: así nadie puede
// averiguar qué correos tienen cuenta en la tienda.
async function olvideClave(req, res, next) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const respuesta = { mensaje: 'Si el correo tiene una cuenta, te enviamos un enlace para crear una clave nueva.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ errores: ['Escribe un correo válido'] });
    }
    try {
        // 1. Código aleatorio de un solo uso; en la base se guarda solo su hash
        const codigo = crypto.randomBytes(32).toString('hex');
        const cuenta = await Cliente.guardarReset(email, sha256(codigo), MINUTOS_ENLACE);

        // 2. Si la cuenta existe, se le envía el enlace
        if (cuenta) {
            const front = (process.env.FRONT_URL || 'http://localhost:4200').replace(/\/$/, '');
            const enlace = `${front}/restablecer?codigo=${codigo}`;
            await enviarCorreo({
                para: cuenta.email,
                asunto: 'Recupera tu clave · Jeymi Store',
                texto: `Hola ${cuenta.nombre}, abre este enlace para crear una clave nueva (vence en ${MINUTOS_ENLACE} minutos): ${enlace}`,
                html: `<p>Hola ${cuenta.nombre.replace(/[<>&"]/g, '')},</p>
                       <p>Pediste crear una clave nueva para tu cuenta de Jeymi Store.</p>
                       <p><a href="${enlace}">Crear mi clave nueva</a></p>
                       <p>El enlace vence en ${MINUTOS_ENLACE} minutos. Si no fuiste tú, ignora este correo.</p>`,
            });
        }
        res.status(200).json(respuesta);
    } catch (error) { next(error); }
}

// POST /api/auth/restablecer  body: { codigo, password }
async function restablecerClave(req, res, next) {
    const { codigo, password } = req.body ?? {};
    if (typeof codigo !== 'string' || !/^[a-f0-9]{64}$/.test(codigo)) {
        return res.status(400).json({ errores: ['El enlace no es válido'] });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
        return res.status(400).json({ errores: ['La clave debe tener entre 8 y 72 caracteres'] });
    }
    try {
        const cuenta = await Cliente.buscarPorReset(sha256(codigo));
        if (!cuenta) {
            return res.status(400).json({ errores: ['El enlace venció o ya se usó. Pide uno nuevo.'] });
        }
        // Guardar la clave nueva y borrar el código: el enlace sirve una sola vez
        await Cliente.cambiarClave(cuenta.id, await bcrypt.hash(password, 10));
        res.status(200).json({ mensaje: 'Tu clave se cambió. Ya puedes iniciar sesión.' });
    } catch (error) { next(error); }
}

module.exports = {
    login, registro, perfil,
    actualizarPerfil, cambiarClave, olvideClave, restablecerClave,
};