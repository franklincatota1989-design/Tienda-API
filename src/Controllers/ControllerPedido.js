// Controlador de pedidos
const Pedido = require('../models/modelPedido.js');

const ESTADOS = ['pendiente', 'enviado', 'entregado'];
const idValido = id => /^\d+$/.test(String(id)) && Number(id) > 0;

// Valida los datos del comprador y las prendas del carrito
function validarPedido(body = {}) {
    const errores = [];
    const c = body.cliente ?? {};
    const cliente = {
        nombre: typeof c.nombre === 'string' ? c.nombre.trim() : '',
        email: typeof c.email === 'string' ? c.email.trim().toLowerCase() : '',
        telefono: typeof c.telefono === 'string' ? c.telefono.trim() : '',
        direccion: typeof c.direccion === 'string' ? c.direccion.trim() : '',
    };
    if (cliente.nombre.length < 3 || cliente.nombre.length > 100) errores.push('El nombre debe tener entre 3 y 100 caracteres');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cliente.email)) errores.push('El correo no es válido');
    if (!/^0\d{9}$/.test(cliente.telefono)) errores.push('El teléfono debe tener 10 dígitos y empezar con 0');
    if (cliente.direccion.length < 5 || cliente.direccion.length > 200) errores.push('La dirección debe tener entre 5 y 200 caracteres');

    const items = body.items;
    if (!Array.isArray(items) || items.length === 0) {
        errores.push('El carrito está vacío');
    } else if (!items.every(it => it && idValido(it.producto_id)
            && Number.isInteger(Number(it.cantidad)) && Number(it.cantidad) > 0 && Number(it.cantidad) <= 50)) {
        errores.push('Cada prenda necesita producto_id y una cantidad entre 1 y 50');
    }
    return {
        errores, cliente,
        items: Array.isArray(items) ? items.map(it => ({
            producto_id: Number(it?.producto_id),
            cantidad: Number(it?.cantidad),
            talla: typeof it?.talla === 'string' ? it.talla.trim() : ''
        })) : []
    };
}

// POST /api/pedidos  (tienda, sin iniciar sesión)
async function crearPedido(req, res, next) {
    const { errores, cliente, items } = validarPedido(req.body);
    if (errores.length) return res.status(400).json({ errores });
    try {
        const id = await Pedido.crearPedidoCompleto(cliente, items);
        const pedido = await Pedido.obtenerPedido(id);
        const detalle = await Pedido.obtenerDetalle(id);
        res.status(201).json({ ...pedido, detalle });
    } catch (error) {
        if (error.status === 400) return res.status(400).json({ errores: [error.message] });
        next(error);
    }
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
    } catch (error) { next(error); }
}

module.exports = { crearPedido, listarPedidos, obtenerPedido, cambiarEstado };
