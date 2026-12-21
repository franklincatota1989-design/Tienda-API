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
        `SELECT id, nombre, email, telefono, direccion, rol, creado_en
         FROM clientes
         WHERE id = $1 AND activo = true`, [id]);
    return r.rows[0];
}

// Registro de un cliente nuevo.
// Si el correo ya compró antes SIN cuenta (password NULL), esa fila se
// convierte en cuenta y conserva sus pedidos anteriores.
// Si el correo ya tiene clave (o es el admin), no devuelve filas → 409.
async function registrar({ nombre, email, telefono, direccion, hash }) {
    const r = await pool.query(
        `INSERT INTO clientes (nombre, email, telefono, direccion, password, rol)
         VALUES ($1, $2, $3, $4, $5, 'cliente')
         ON CONFLICT (email) DO UPDATE
            SET nombre = EXCLUDED.nombre,
                telefono = EXCLUDED.telefono,
                direccion = EXCLUDED.direccion,
                password = EXCLUDED.password
            WHERE clientes.password IS NULL AND clientes.rol = 'cliente'
         RETURNING id, nombre, email, rol`,
        [nombre, email, telefono, direccion, hash]);
    return r.rows[0];
}

// ─── Mi cuenta ──────────────────────────────────────────────────────────────

// Editar los datos de la cuenta (el correo y el rol no se cambian aquí)
async function actualizarPerfil(id, { nombre, telefono, direccion }) {
    const r = await pool.query(
        `UPDATE clientes SET nombre = $2, telefono = $3, direccion = $4
         WHERE id = $1 AND activo = true
         RETURNING id, nombre, email, telefono, direccion, rol, creado_en`,
        [id, nombre, telefono, direccion]);
    return r.rows[0];
}

// Hash de la clave actual (para "cambiar clave" desde Mi cuenta)
async function obtenerHash(id) {
    const r = await pool.query(
        'SELECT password FROM clientes WHERE id = $1 AND activo = true', [id]);
    return r.rows[0]?.password ?? null;
}

// Guardar la clave nueva y anular cualquier enlace de recuperación pendiente
async function cambiarClave(id, hash) {
    const r = await pool.query(
        `UPDATE clientes SET password = $2, reset_hash = NULL, reset_expira = NULL
         WHERE id = $1 AND activo = true RETURNING id`, [id, hash]);
    return r.rows[0];
}

// ─── Recuperar clave ────────────────────────────────────────────────────────

// Guarda el HASH del código del enlace (nunca el código) con su vencimiento
async function guardarReset(email, resetHash, minutos) {
    const r = await pool.query(
        `UPDATE clientes
         SET reset_hash = $2, reset_expira = NOW() + make_interval(mins => $3)
         WHERE email = $1 AND activo = true AND password IS NOT NULL
         RETURNING id, nombre, email`,
        [email, resetHash, minutos]);
    return r.rows[0];
}

// Busca la cuenta del enlace solo si todavía no ha vencido
async function buscarPorReset(resetHash) {
    const r = await pool.query(
        `SELECT id FROM clientes
         WHERE reset_hash = $1 AND reset_expira > NOW() AND activo = true`,
        [resetHash]);
    return r.rows[0];
}

module.exports = {
    buscarPorEmail, obtenerClientePorId, registrar,
    actualizarPerfil, obtenerHash, cambiarClave, guardarReset, buscarPorReset,
};