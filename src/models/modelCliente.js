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

// Datos públicos para /auth/perfil (sin el hash).
// Trae teléfono y dirección para llenar solo el formulario de compra.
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

module.exports = { buscarPorEmail, obtenerClientePorId, registrar };
