// El modelo solo ejecuta el SQL, siempre con parámetros $1, $2...
const pool = require('../config/db.js');

const CAMPOS = `p.id, p.nombre, p.descripcion, p.precio, p.stock, p.tallas,
                p.imagen_url, p.categoria_id, c.nombre AS categoria`;

// Catálogo con búsqueda por nombre y filtro por categoría (los dos opcionales)
async function listarProductos(buscar, categoria_id) {
    const r = await pool.query(
        `SELECT ${CAMPOS}
         FROM productos p
         JOIN categorias c ON c.id = p.categoria_id
         WHERE p.activo = true
           AND ($1::text IS NULL OR p.nombre ILIKE '%' || $1 || '%')
           AND ($2::int  IS NULL OR p.categoria_id = $2)
         ORDER BY p.id`,
        [buscar || null, categoria_id || null]);
    return r.rows;
}

async function obtenerProductoPorId(id) {
    const r = await pool.query(
        `SELECT ${CAMPOS}
         FROM productos p
         JOIN categorias c ON c.id = p.categoria_id
         WHERE p.id = $1 AND p.activo = true`, [id]);
    return r.rows[0]; // undefined si no existe
}

async function crearProducto(d) {
    const r = await pool.query(
        `INSERT INTO productos (nombre, descripcion, precio, stock, tallas, imagen_url, categoria_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [d.nombre, d.descripcion, d.precio, d.stock, d.tallas, d.imagen_url, d.categoria_id]);
    return r.rows[0];
}

async function actualizarProducto(id, d) {
    const r = await pool.query(
        `UPDATE productos
         SET nombre = $1, descripcion = $2, precio = $3, stock = $4,
             tallas = $5, imagen_url = $6, categoria_id = $7
         WHERE id = $8 AND activo = true RETURNING *`,
        [d.nombre, d.descripcion, d.precio, d.stock, d.tallas, d.imagen_url, d.categoria_id, id]);
    return r.rows[0]; // undefined si el id no existe o no está activo
}

// Borrado lógico: el producto sigue en la base para no romper pedidos antiguos
async function eliminarProducto(id) {
    const r = await pool.query(
        `UPDATE productos SET activo = false
         WHERE id = $1 AND activo = true RETURNING id`, [id]);
    return r.rows[0];
}

module.exports = {
    listarProductos,
    obtenerProductoPorId,
    crearProducto,
    actualizarProducto,
    eliminarProducto
};
