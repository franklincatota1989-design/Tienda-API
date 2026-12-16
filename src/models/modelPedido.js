const pool = require('../config/db.js');

// Error con código HTTP, para que el controlador sepa qué responder
const errorHttp = (status, mensaje) => Object.assign(new Error(mensaje), { status });

// ─── Crear el pedido completo en UNA transacción ──────────────────────────
// cliente: { nombre, email, telefono, direccion }
// items:   [{ producto_id, cantidad, talla }]
// Si algo falla (producto inexistente, sin stock, talla inválida) se hace
// ROLLBACK: no queda ni el pedido a medias ni el stock descontado.
async function crearPedidoCompleto(cliente, items) {
    const db = await pool.connect();
    try {
        await db.query('BEGIN');

        // 1. El comprador: si el email ya existe se actualizan sus datos,
        //    si no, se crea. Nunca se toca la cuenta del administrador.
        const { rows: [comprador] } = await db.query(
            `INSERT INTO clientes (nombre, email, telefono, direccion)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (email) DO UPDATE
                SET nombre = EXCLUDED.nombre,
                    telefono = EXCLUDED.telefono,
                    direccion = EXCLUDED.direccion
                WHERE clientes.rol = 'cliente'
             RETURNING id`,
            [cliente.nombre, cliente.email, cliente.telefono, cliente.direccion]);
        if (!comprador) {
            throw errorHttp(400, 'Ese correo no se puede usar para comprar');
        }

        // 2. Cabecera del pedido
        const { rows: [pedido] } = await db.query(
            `INSERT INTO pedidos (cliente_id, direccion_envio)
             VALUES ($1, $2) RETURNING id`,
            [comprador.id, cliente.direccion]);

        // 3. Por cada prenda: descontar stock (solo si alcanza) y guardar la línea
        for (const it of items) {
            const { rows: [prod] } = await db.query(
                `UPDATE productos SET stock = stock - $2
                 WHERE id = $1 AND activo = true AND stock >= $2
                 RETURNING nombre, precio, tallas`,
                [it.producto_id, it.cantidad]);

            if (!prod) {
                // ¿No existe o no tiene stock suficiente?
                const { rows: [existe] } = await db.query(
                    'SELECT nombre, stock FROM productos WHERE id = $1 AND activo = true',
                    [it.producto_id]);
                throw existe
                    ? errorHttp(400, `Stock insuficiente de "${existe.nombre}" (quedan ${existe.stock})`)
                    : errorHttp(400, `El producto ${it.producto_id} no existe`);
            }

            const tallas = prod.tallas.split(',').map(t => t.trim());
            const talla = it.talla || tallas[0];
            if (!tallas.includes(talla)) {
                throw errorHttp(400, `La talla ${talla} no está disponible para "${prod.nombre}"`);
            }

            // El precio se copia desde productos: si cambia después, el pedido no cambia
            await db.query(
                `INSERT INTO detalle_pedido
                    (pedido_id, producto_id, talla, cantidad, precio_unitario, subtotal)
                 VALUES ($1, $2, $3, $4::int, $5::numeric, $5::numeric * $4::int)`,
                [pedido.id, it.producto_id, talla, it.cantidad, prod.precio]);
        }

        // 4. Total = suma de subtotales (lo calcula la base)
        await db.query(
            `UPDATE pedidos
             SET total = (SELECT COALESCE(SUM(subtotal), 0)
                          FROM detalle_pedido WHERE pedido_id = $1)
             WHERE id = $1`, [pedido.id]);

        await db.query('COMMIT');
        return pedido.id;
    } catch (error) {
        await db.query('ROLLBACK');
        throw error;
    } finally {
        db.release();
    }
}

// ─── Consultas para el panel de administración ────────────────────────────

// Todos los pedidos (opcionalmente filtrados por estado), con el cliente
async function listarPedidos(estado) {
    const r = await pool.query(
        `SELECT p.id, p.fecha, p.estado, p.total,
                c.nombre AS cliente, c.email,
                (SELECT COALESCE(SUM(cantidad), 0)::int FROM detalle_pedido d
                  WHERE d.pedido_id = p.id) AS prendas
         FROM pedidos p
         JOIN clientes c ON c.id = p.cliente_id
         WHERE ($1::text IS NULL OR p.estado = $1)
         ORDER BY p.id DESC`, [estado || null]);
    return r.rows;
}

// Cabecera de un pedido con los datos del cliente
async function obtenerPedido(id) {
    const r = await pool.query(
        `SELECT p.id, p.fecha, p.estado, p.total, p.direccion_envio,
                c.nombre AS cliente, c.email, c.telefono
         FROM pedidos p
         JOIN clientes c ON c.id = p.cliente_id
         WHERE p.id = $1`, [id]);
    return r.rows[0];
}

// Las líneas del pedido con el nombre de la prenda (JOIN)
async function obtenerDetalle(pedido_id) {
    const r = await pool.query(
        `SELECT d.producto_id, pr.nombre, pr.imagen_url, d.talla,
                d.cantidad, d.precio_unitario, d.subtotal
         FROM detalle_pedido d
         JOIN productos pr ON pr.id = d.producto_id
         WHERE d.pedido_id = $1
         ORDER BY d.id`, [pedido_id]);
    return r.rows;
}

async function cambiarEstado(id, estado) {
    const r = await pool.query(
        `UPDATE pedidos SET estado = $1 WHERE id = $2
         RETURNING id, fecha, estado, total`, [estado, id]);
    return r.rows[0];
}

module.exports = {
    crearPedidoCompleto,
    listarPedidos,
    obtenerPedido,
    obtenerDetalle,
    cambiarEstado
};
