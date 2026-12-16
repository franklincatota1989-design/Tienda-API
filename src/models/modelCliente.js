const pool = require('../config/db.js');

// Busca por email. Es la única consulta que trae el hash, porque el login
// lo necesita para bcrypt.compare; el controlador nunca lo envía al cliente.
async function buscarPorEmail(email) {
    const r = await pool.query(
        `SELECT id, nombre, email, password, rol
         FROM clientes
         WHERE email = $1 AND activo = true`, [email]);
    return r.rows[0];
}

// Datos públicos para /auth/perfil (sin el hash)
async function obtenerClientePorId(id) {
    const r = await pool.query(
        `SELECT id, nombre, email, rol, creado_en
         FROM clientes
         WHERE id = $1 AND activo = true`, [id]);
    return r.rows[0];
}

module.exports = { buscarPorEmail, obtenerClientePorId };
