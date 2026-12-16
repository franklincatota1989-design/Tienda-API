// Controlador de categorías: valida los datos y decide el código HTTP
const Categoria = require('../models/modelCategoria.js');

const idValido = id => /^\d+$/.test(String(id)) && Number(id) > 0;
const nombreValido = n => typeof n === 'string' && n.trim().length >= 3 && n.trim().length <= 60;
// 23505 = PostgreSQL rechazó un valor repetido en una columna UNIQUE
const esDuplicado = err => err.code === '23505';

async function listarCategorias(req, res, next) {
    try {
        res.status(200).json(await Categoria.listarCategorias());
    } catch (error) { next(error); }
}

async function obtenerCategoriaPorId(req, res, next) {
    const { id } = req.params;
    if (!idValido(id)) return res.status(400).json({ error: 'ID inválido' });
    try {
        const categoria = await Categoria.obtenerCategoriaPorId(id);
        if (!categoria) return res.status(404).json({ error: 'Categoría no encontrada' });
        res.status(200).json(categoria);
    } catch (error) { next(error); }
}

async function crearCategoria(req, res, next) {
    const { nombre } = req.body ?? {};
    if (!nombreValido(nombre)) {
        return res.status(400).json({ error: 'El nombre debe tener entre 3 y 60 caracteres' });
    }
    try {
        res.status(201).json(await Categoria.crearCategoria(nombre.trim()));
    } catch (error) {
        if (esDuplicado(error)) return res.status(409).json({ error: 'Ya existe una categoría con ese nombre' });
        next(error);
    }
}

async function actualizarCategoria(req, res, next) {
    const { id } = req.params;
    const { nombre } = req.body ?? {};
    if (!idValido(id)) return res.status(400).json({ error: 'ID inválido' });
    if (!nombreValido(nombre)) {
        return res.status(400).json({ error: 'El nombre debe tener entre 3 y 60 caracteres' });
    }
    try {
        const categoria = await Categoria.actualizarCategoria(id, nombre.trim());
        if (!categoria) return res.status(404).json({ error: 'Categoría no encontrada' });
        res.status(200).json(categoria);
    } catch (error) {
        if (esDuplicado(error)) return res.status(409).json({ error: 'Ya existe una categoría con ese nombre' });
        next(error);
    }
}

async function eliminarCategoria(req, res, next) {
    const { id } = req.params;
    if (!idValido(id)) return res.status(400).json({ error: 'ID inválido' });
    try {
        // Si la categoría todavía tiene prendas activas, no se desactiva
        const total = await Categoria.contarProductosActivos(id);
        if (total > 0) {
            return res.status(409).json({ error: `La categoría tiene ${total} producto(s) activo(s)` });
        }
        const eliminada = await Categoria.eliminarCategoria(id);
        if (!eliminada) return res.status(404).json({ error: 'Categoría no encontrada' });
        res.status(204).end();
    } catch (error) { next(error); }
}

module.exports = {
    listarCategorias,
    obtenerCategoriaPorId,
    crearCategoria,
    actualizarCategoria,
    eliminarCategoria
};
