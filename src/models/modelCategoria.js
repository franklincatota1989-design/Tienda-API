// Importar el pool de conexiones
const pool = require('../config/db.js');

// Listar: solo las categorías activas
async function listarCategorias() {
    const r = await pool.query(`SELECT id, nombre FROM categorias
         WHERE activo = true ORDER BY nombre`);
    return r.rows;
}

// Obtener por ID
async function obtenerCategoriaPorId(id) {
    const r = await pool.query(`SELECT id, nombre FROM categorias
         WHERE id = $1 AND activo = true`, [id]);
    return r.rows[0];
}

// Crear
async function crearCategoria(nombre) {
    const r = await pool.query(
        'INSERT INTO categorias (nombre) VALUES ($1) RETURNING id, nombre', [nombre]);
    return r.rows[0];
}

// Actualizar
async function actualizarCategoria(id, nombre) {
    const r = await pool.query(
        `UPDATE categorias SET nombre = $1
         WHERE id = $2 AND activo = true RETURNING id, nombre`, [nombre, id]);
    return r.rows[0];
}

// Eliminar (borrado lógico)
async function eliminarCategoria(id) {
    const r = await pool.query(`UPDATE categorias SET activo = false
         WHERE id = $1 AND activo = true RETURNING id`, [id]);
    return r.rows[0];
}

// ¿Cuántos productos activos tiene esta categoría?
async function contarProductosActivos(id) {
    const r = await pool.query(
        `SELECT COUNT(*)::int AS total FROM productos
         WHERE categoria_id = $1 AND activo = true`, [id]);
    return r.rows[0].total;
}

module.exports = {
    listarCategorias,
    obtenerCategoriaPorId,
    crearCategoria,
    actualizarCategoria,
    eliminarCategoria,
    contarProductosActivos
};
