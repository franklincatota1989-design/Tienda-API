// Controlador de pedidos
const QRCode = require('qrcode');
const Pedido = require('../models/modelPedido.js');

const ESTADOS = ['pendiente', 'enviado', 'entregado', 'cancelado'];
const idValido = id => /^\d+$/.test(String(id)) && Number(id) > 0;

// Los dos se pagan contra entrega (al recibir el pedido)
const METODOS_PAGO = ['efectivo', 'transferencia'];

// Valida los datos de entrega y las prendas del carrito.
// El nombre y el correo NO vienen del formulario: salen de la cuenta (token).
function validarPedido(body = {}) {
    const errores = [];
    const envio = {
        telefono: typeof body.telefono === 'string' ? body.telefono.trim() : '',
        direccion: typeof body.direccion === 'string' ? body.direccion.trim() : '',
        metodo_pago: body.metodo_pago,
    };
    if (!/^0\d{9}$/.test(envio.telefono)) errores.push('El teléfono debe tener 10 dígitos y empezar con 0');
    if (envio.direccion.length < 5 || envio.direccion.length > 200) errores.push('La dirección debe tener entre 5 y 200 caracteres');
    if (!METODOS_PAGO.includes(envio.metodo_pago)) errores.push('Elige el método de pago: efectivo o transferencia');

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
    } catch (error) {
        // 409: el cambio no está permitido (ej. reactivar un cancelado)
        if (error.status === 409) return res.status(409).json({ error: error.message });
        next(error);
    }
}

// PATCH /api/pedidos/:id/cancelar  (cliente dueño, solo si está pendiente)
async function cancelarMiPedido(req, res, next) {
    const { id } = req.params;
    if (!idValido(id)) return res.status(400).json({ error: 'ID inválido' });
    try {
        const pedido = await Pedido.cancelarDeCliente(id, req.usuario.id);
        if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado' });
        res.status(200).json({ mensaje: `Pedido #${pedido.id} cancelado`, pedido });
    } catch (error) {
        if (error.status === 409) return res.status(409).json({ error: error.message });
        next(error);
    }
}

// GET /api/pedidos/resumen  (solo admin) → estadísticas del panel
async function resumen(req, res, next) {
    try {
        res.status(200).json(await Pedido.resumen());
    } catch (error) { next(error); }
}

// ─── Código QR ──────────────────────────────────────────────────────────────

const esUUID = v => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

// GET /api/pedidos/:id/qr  (cliente dueño del pedido)
// El QR lleva la dirección de la página de verificación con el código UUID.
// Se usa el UUID y no el id: el id (1, 2, 3…) se puede adivinar, el UUID no.
async function generarQR(req, res, next) {
    const { id } = req.params;
    if (!idValido(id)) return res.status(400).json({ error: 'ID inválido' });
    try {
        const pedido = await Pedido.obtenerCodigoDeCliente(id, req.usuario.id);
        if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado' });

        const front = (process.env.FRONT_URL || 'http://localhost:4200').replace(/\/$/, '');
        const contenido = `${front}/verificar/${pedido.codigo}`;
        const opciones = { width: 280, margin: 1, color: { dark: '#3a1f2b', light: '#ffffff' } };

        // ?formato=png → la imagen directa (se ve en Postman)
        if (req.query.formato === 'png') {
            return res.type('png').send(await QRCode.toBuffer(contenido, opciones));
        }
        // Por defecto → JSON con la imagen en base64, lista para <img [src]> en Angular
        res.status(200).json({
            pedido_id: pedido.id,
            estado: pedido.estado,
            contenido,
            qr: await QRCode.toDataURL(contenido, opciones),
        });
    } catch (error) { next(error); }
}

// GET /api/pedidos/verificar/:codigo  (libre: es lo que abre el celular al escanear)
async function verificarQR(req, res, next) {
    const { codigo } = req.params;
    if (!esUUID(codigo)) return res.status(400).json({ error: 'Código QR inválido' });
    try {
        const pedido = await Pedido.obtenerPorCodigo(codigo);
        if (!pedido) return res.status(404).json({ error: 'Este QR no corresponde a ningún pedido' });
        res.status(200).json({ ...pedido, detalle: await Pedido.obtenerDetalle(pedido.id) });
    } catch (error) { next(error); }
}

// PATCH /api/pedidos/verificar/:codigo/entregar  (solo admin)
async function entregarPedido(req, res, next) {
    const { codigo } = req.params;
    if (!esUUID(codigo)) return res.status(400).json({ error: 'Código QR inválido' });
    try {
        const pedido = await Pedido.entregarPorCodigo(codigo);
        if (!pedido) {
            // ¿No existe, o ya estaba entregado / cancelado?
            const actual = await Pedido.obtenerPorCodigo(codigo);
            if (!actual) return res.status(404).json({ error: 'Este QR no corresponde a ningún pedido' });
            return res.status(409).json({ error: `El pedido #${actual.id} ya está ${actual.estado}` });
        }
        res.status(200).json({ mensaje: `Pedido #${pedido.id} entregado`, pedido });
    } catch (error) { next(error); }
}

module.exports = {
    crearPedido, misPedidos, listarPedidos, obtenerPedido, cambiarEstado,
    generarQR, verificarQR, entregarPedido, cancelarMiPedido, resumen,
};
