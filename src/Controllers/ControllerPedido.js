// Controlador de pedidos
const Pedido = require('../models/modelPedido.js');

const ESTADOS = ['pendiente', 'enviado', 'entregado', 'cancelado'];
const idValido = id => /^\d+$/.test(String(id)) && Number(id) > 0;

// Valida los datos de entrega y las prendas del carrito.
// El nombre y el correo NO vienen del formulario: salen de la cuenta (token).
function validarPedido(body = {}) {
    const errores = [];
    const envio = {
        telefono: typeof body.telefono === 'string' ? body.telefono.trim() : '',
        direccion: typeof body.direccion === 'string' ? body.direccion.trim() : '',
    };
    if (!/^0\d{9}$/.test(envio.telefono)) errores.push('El teléfono debe tener 10 dígitos y empezar con 0');
    if (envio.direccion.length < 5 || envio.direccion.length > 200) errores.push('La dirección debe tener entre 5 y 200 caracteres');

    const items = body.items;
    if (!Array.isArray(items) || items.length === 0) {
        errores.push('El carrito está vacío');
    } else if (!items.every(it => it && idValido(it.producto_id)
            && Number.isInteger(Number(it.cantidad)) && Number(it.cantidad) > 0 && Number(it.cantidad) <= 50)) {
        errores.push('Cada prenda necesita producto_id y una cantidad entre 1 y 50');
    }
    return {
        errores, envio,
        items: Array.isArray(items) ? items.map(it => ({
            producto_id: Number(it?.producto_id),
            cantidad: Number(it?.cantidad),
            talla: typeof it?.talla === 'string' ? it.talla.trim() : ''
        })) : []
    };
}

// POST /api/pedidos  (cliente con sesión)
// body: { telefono, direccion, items: [{ producto_id, cantidad, talla }] }
// El dueño del pedido es req.usuario.id (del token), nunca un dato del body.
async function crearPedido(req, res, next) {
    const { errores, envio, items } = validarPedido(req.body);
    if (errores.length) return res.status(400).json({ errores });
    try {
        const id = await Pedido.crearPedidoCompleto(req.usuario.id, envio, items);
        const pedido = await Pedido.obtenerPedido(id);
        const detalle = await Pedido.obtenerDetalle(id);
        res.status(201).json({ ...pedido, detalle });
    } catch (error) {
        if (error.status === 400) return res.status(400).json({ errores: [error.message] });
        next(error);
    }
}

// GET /api/pedidos/mios  (cliente con sesión) → solo los pedidos de su cuenta
async function misPedidos(req, res, next) {
    try {
        res.status(200).json(await Pedido.listarPedidosDeCliente(req.usuario.id));
    } catch (error) { next(error); }
}

// GET /api/pedidos?estado=pendiente  (admin)
async function listarPedidos(req, res, next) {
    const { estado } = req.query;
    if (estado && !ESTADOS.includes(estado)) {
        return res.status(400).json({ error: `Estado inválido. Usa: ${ESTADOS.join(', ')}` });
    }
    try {
        res.status(200).json(await Pedido.listarPedidos(estado));
    } catch (error) { next(error); }
}

// GET /api/pedidos/:id  (admin) → cabecera + detalle
async function obtenerPedido(req, res, next) {
    const { id } = req.params;
    if (!idValido(id)) return res.status(400).json({ error: 'ID inválido' });
    try {
        const pedido = await Pedido.obtenerPedido(id);
        if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado' });
        const detalle = await Pedido.obtenerDetalle(id);
        res.status(200).json({ ...pedido, detalle });
    } catch (error) { next(error); }
}

// PATCH /api/pedidos/:id/estado  body: { estado }  (admin)
async function cambiarEstado(req, res, next) {
    const { id } = req.params;
    const { estado } = req.body ?? {};
    if (!idValido(id)) return res.status(400).json({ error: 'ID inválido' });
    if (!ESTADOS.includes(estado)) {
        return res.status(400).json({ error: `Estado inválido. Usa: ${ESTADOS.join(', ')}` });
    }
    try {
        const pedido = await Pedido.cambiarEstado(id, estado);
        if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado' });
        res.status(200).json(pedido);
    }   catch (error) {
        // 409: el cambio no está permitido (ej. reactivar un cancelado)
        if (error.status === 409) return res.status(409).json({ error: error.message });
        next(error);
    }
}

module.exports = { crearPedido, misPedidos, listarPedidos, obtenerPedido, cambiarEstado };
