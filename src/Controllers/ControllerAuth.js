const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Cliente = require('../models/modelCliente.js');

// POST /api/auth/login  body: { email, password }
async function login(req, res, next) {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
        return res.status(400).json({ error: 'Email y clave son obligatorios' });
    }
    try {
        // 1. ¿Existe la cuenta y tiene clave? (los compradores no tienen)
        const usuario = await Cliente.buscarPorEmail(String(email).trim().toLowerCase());
        // 2. ¿La clave coincide con el hash guardado?
        const ok = usuario?.password && await bcrypt.compare(String(password), usuario.password);
        if (!ok) {
            // Mismo mensaje en los dos casos: no damos pistas
            return res.status(401).json({ error: 'Email o clave incorrectos' });
        }
        // 3. Firmar el token con el id y el rol (nunca la clave)
        const token = jwt.sign(
            { id: usuario.id, rol: usuario.rol },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES || '2h' });
        res.status(200).json({
            token,
            usuario: { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol }
        });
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

module.exports = { login, perfil };
