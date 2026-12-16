// Controlador de productos: valida los datos y decide el código HTTP
const Producto = require('../models/modelProducto.js');
const Categoria = require('../models/modelCategoria.js');

const idValido = id => /^\d+$/.test(String(id)) && Number(id) > 0;

// Revisa el body y devuelve { errores, datos } con los valores ya limpios
function validarProducto(body = {}) {
    const errores = [];
    const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
    const descripcion = typeof body.descripcion === 'string' ? body.descripcion.trim() : '';
    const tallas = typeof body.tallas === 'string' && body.tallas.trim() ? body.tallas.trim() : 'Única';
    const imagen_url = typeof body.imagen_url === 'string' ? body.imagen_url.trim() : '';
    const precio = Number(body.precio);
    const stock = Number(body.stock);

    if (nombre.length < 3 || nombre.length > 100) errores.push('El nombre debe tener entre 3 y 100 caracteres');
    if (descripcion.length > 500) errores.push('La descripción admite hasta 500 caracteres');
    if (!(precio > 0) || precio > 99999999) errores.push('El precio debe ser mayor a 0');
    if (!Number.isInteger(stock) || stock < 0) errores.push('El stock debe ser un entero mayor o igual a 0');
    if (!idValido(body.categoria_id)) errores.push('Selecciona una categoría válida');
    if (tallas.length > 50) errores.push('Las tallas admiten hasta 50 caracteres');
    // La imagen no se guarda en el servidor: se sube a Cloudinary y aquí llega su enlace
    if (imagen_url && (!/^https:\/\/\S+$/.test(imagen_url) || imagen_url.length > 300)) {
        errores.push('La imagen debe ser un enlace https (por ejemplo, de Cloudinary)');
    }

    return {
        errores,
        datos: { nombre, descripcion, precio, stock, tallas, imagen_url, categoria_id: Number(body.categoria_id) }
    };
}

// GET /api/productos?buscar=jean&categoria=3
async function listarProductos(req, res, next) {
    const buscar = typeof req.query.buscar === 'string' ? req.query.buscar.trim() : '';
    const categoria = req.query.categoria;
    if (categoria && !idValido(categoria)) {
        return res.status(400).json({ error: 'La categoría del filtro no es válida' });
    }
    try {
        res.status(200).json(await Producto.listarProductos(buscar, categoria ? Number(categoria) : null));
    } catch (error) { next(error); }
}

async function obtenerProductoPorId(req, res, next) {
    const { id } = req.params;
    if (!idValido(id)) return res.status(400).json({ error: 'ID inválido' });
    try {
        const producto = await Producto.obtenerProductoPorId(id);
        if (!producto) return res.status(404).json({ error: 'Producto no encontrado' });
        res.status(200).json(producto);
    } catch (error) { next(error); }
}

async function crearProducto(req, res, next) {
    const { errores, datos } = validarProducto(req.body);
    if (errores.length) return res.status(400).json({ errores });
    try {
        if (!(await Categoria.obtenerCategoriaPorId(datos.categoria_id))) {
            return res.status(400).json({ errores: ['La categoría no existe'] });
        }
        res.status(201).json(await Producto.crearProducto(datos));
    } catch (error) { next(error); }
}

async function actualizarProducto(req, res, next) {
    const { id } = req.params;
    if (!idValido(id)) return res.status(400).json({ error: 'ID inválido' });
    const { errores, datos } = validarProducto(req.body);
    if (errores.length) return res.status(400).json({ errores });
    try {
        if (!(await Categoria.obtenerCategoriaPorId(datos.categoria_id))) {
            return res.status(400).json({ errores: ['La categoría no existe'] });
        }
        const producto = await Producto.actualizarProducto(id, datos);
        if (!producto) return res.status(404).json({ error: 'Producto no encontrado' });
        res.status(200).json(producto);
    } catch (error) { next(error); }
}

async function eliminarProducto(req, res, next) {
    const { id } = req.params;
    if (!idValido(id)) return res.status(400).json({ error: 'ID inválido' });
    try {
        const eliminado = await Producto.eliminarProducto(id);
        if (!eliminado) return res.status(404).json({ error: 'Producto no encontrado' });
        res.status(204).end();
    } catch (error) { next(error); }
}

module.exports = {
    listarProductos,
    obtenerProductoPorId,
    crearProducto,
    actualizarProducto,
    eliminarProducto
};
