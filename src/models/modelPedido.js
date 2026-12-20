const pool = require('../config/db.js');

// Error con código HTTP, para que el controlador sepa qué responder
const errorHttp = (status, mensaje) => Object.assign(new Error(mensaje), { status });

// ─── Crear el pedido completo en UNA transacción ──────────────────────────
// clienteId: id de la cuenta (sale del token)
// envio:     { telefono, direccion, metodo_pago }
// items:     [{ producto_id, cantidad, talla }]
// Si algo falla (producto inexistente, sin stock, talla inválida) se hace
// ROLLBACK: no queda ni el pedido a medias ni el stock descontado.
async function crearPedidoCompleto(clienteId, envio, items) {
    const db = await pool.connect();
    try {
        await db.query('BEGIN');

        // 1. Guardar el teléfono y la dirección en la cuenta (para la próxima compra)
        const { rows: [comprador] } = await db.query(
            `UPDATE clientes SET telefono = $2, direccion = $3
             WHERE id = $1 AND activo = true AND rol = 'cliente'
             RETURNING id`,
            [clienteId, envio.telefono, envio.direccion]);
        if (!comprador) {
            throw errorHttp(400, 'La cuenta no existe o está desactivada');
        }

        // 2. Cabecera del pedido
        const { rows: [pedido] } = await db.query(
            `INSERT INTO pedidos (cliente_id, direccion_envio, metodo_pago)
             VALUES ($1, $2, $3) RETURNING id`,
            [comprador.id, envio.direccion, envio.metodo_pago]);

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
        `SELECT p.id, p.fecha, p.estado, p.total, p.metodo_pago,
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
        `SELECT p.id, p.fecha, p.estado, p.total, p.direccion_envio, p.metodo_pago,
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

// ─── Consultas para el cliente ────────────────────────────────────────────

// Los pedidos de UNA cuenta, cada uno con sus prendas (json_agg arma la lista)
async function listarPedidosDeCliente(clienteId) {
    const r = await pool.query(
        `SELECT p.id, p.fecha, p.estado, p.total, p.direccion_envio, p.metodo_pago,
                COALESCE(json_agg(json_build_object(
                    'producto_id', d.producto_id, 'nombre', pr.nombre,
                    'imagen_url', pr.imagen_url, 'talla', d.talla,
                    'cantidad', d.cantidad, 'precio_unitario', d.precio_unitario,
                    'subtotal', d.subtotal) ORDER BY d.id)
                  FILTER (WHERE d.id IS NOT NULL), '[]') AS detalle
         FROM pedidos p
         LEFT JOIN detalle_pedido d ON d.pedido_id = p.id
         LEFT JOIN productos pr ON pr.id = d.producto_id
         WHERE p.cliente_id = $1
         GROUP BY p.id
         ORDER BY p.id DESC`, [clienteId]);
    return r.rows;
}

// Cambiar el estado (panel admin).
// Al CANCELAR se devuelve al inventario lo que el pedido había descontado,
// todo en la misma transacción.
// Suma de vuelta al inventario las prendas de un pedido (dentro de una transacción)
async function devolverStock(db, pedidoId) {
    await db.query(
        `UPDATE productos pr
         SET    stock = pr.stock + d.cantidad
         FROM   (SELECT producto_id, SUM(cantidad) AS cantidad
                 FROM detalle_pedido WHERE pedido_id = $1
                 GROUP BY producto_id) d
         WHERE  pr.id = d.producto_id`, [pedidoId]);
}

// El CLIENTE cancela su propio pedido: solo si es suyo (evita IDOR)
// y solo mientras está "pendiente" (si ya se envió, no).
async function cancelarDeCliente(id, clienteId) {
    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        const { rows: [actual] } = await db.query(
            'SELECT estado FROM pedidos WHERE id = $1 AND cliente_id = $2 FOR UPDATE',
            [id, clienteId]);
        if (!actual) {
            await db.query('ROLLBACK');
            return undefined;                                // → 404
        }
        if (actual.estado !== 'pendiente') {
            throw errorHttp(409, `Solo puedes cancelar pedidos pendientes; este está ${actual.estado}`);
        }
        await devolverStock(db, id);
        const { rows: [pedido] } = await db.query(
            `UPDATE pedidos SET estado = 'cancelado' WHERE id = $1
             RETURNING id, fecha, estado, total`, [id]);
        await db.query('COMMIT');
        return pedido;
    } catch (error) {
        await db.query('ROLLBACK');
        throw error;
    } finally {
        db.release();
    }
}

// ─── Resumen para el panel (estadísticas) ──────────────────────────────────
// Los pedidos cancelados NO cuentan como venta.
async function resumen() {
    const [ventas, porEstado, porPago, top, stockBajo] = await Promise.all([
        pool.query(
            `SELECT COALESCE(SUM(total), 0)                                         AS total,
                    COALESCE(SUM(total) FILTER (WHERE date_trunc('month', fecha)
                                                    = date_trunc('month', NOW())), 0) AS mes,
                    COUNT(*)::int                                                   AS pedidos,
                    COALESCE(ROUND(AVG(total), 2), 0)                               AS ticket_promedio
             FROM pedidos WHERE estado <> 'cancelado'`),
        pool.query(
            `SELECT estado, COUNT(*)::int AS cantidad
             FROM pedidos GROUP BY estado ORDER BY cantidad DESC`),
        pool.query(
            `SELECT metodo_pago, COUNT(*)::int AS cantidad, COALESCE(SUM(total), 0) AS total
             FROM pedidos WHERE estado <> 'cancelado'
             GROUP BY metodo_pago ORDER BY total DESC`),
        pool.query(
            `SELECT pr.id, pr.nombre, pr.imagen_url,
                    SUM(d.cantidad)::int AS unidades, SUM(d.subtotal) AS ingresos
             FROM detalle_pedido d
             JOIN pedidos p    ON p.id = d.pedido_id AND p.estado <> 'cancelado'
             JOIN productos pr ON pr.id = d.producto_id
             GROUP BY pr.id, pr.nombre, pr.imagen_url
             ORDER BY unidades DESC, ingresos DESC
             LIMIT 5`),
        pool.query(
            `SELECT id, nombre, stock FROM productos
             WHERE activo = true AND stock < 5
             ORDER BY stock, nombre`),
    ]);
    return {
        ventas: ventas.rows[0],
        por_estado: porEstado.rows,
        por_pago: porPago.rows,
        mas_vendidos: top.rows,
        stock_bajo: stockBajo.rows,
    };
}

// ─── Código QR ──────────────────────────────────────────────────────────────

// El código de un pedido, solo si es del cliente que lo pide (evita IDOR)
async function obtenerCodigoDeCliente(id, clienteId) {
    const r = await pool.query(
        `SELECT id, estado, codigo FROM pedidos
         WHERE id = $1 AND cliente_id = $2`, [id, clienteId]);
    return r.rows[0];
}

// Lo que ve quien escanea el QR: datos del pedido, sin teléfono ni dirección
async function obtenerPorCodigo(codigo) {
    const r = await pool.query(
        `SELECT p.id, p.fecha, p.estado, p.total, p.entregado_en, p.metodo_pago,
                c.nombre AS cliente
         FROM pedidos p
         JOIN clientes c ON c.id = p.cliente_id
         WHERE p.codigo = $1`, [codigo]);
    return r.rows[0];
}

// Admin: marcar como entregado con el QR (solo si estaba pendiente o enviado)
async function entregarPorCodigo(codigo) {
    const r = await pool.query(
        `UPDATE pedidos
         SET estado = 'entregado', entregado_en = NOW()
         WHERE codigo = $1 AND estado IN ('pendiente', 'enviado')
         RETURNING id, estado, total, entregado_en`, [codigo]);
    return r.rows[0];
}

async function cambiarEstado(id, estado) {
    const db = await pool.connect();
    try {
        await db.query('BEGIN');

        // 1. Estado actual; FOR UPDATE bloquea el pedido para que dos
        //    cancelaciones al mismo tiempo no devuelvan el stock dos veces
        const { rows: [actual] } = await db.query(
            'SELECT estado FROM pedidos WHERE id = $1 FOR UPDATE', [id]);
        if (!actual) {
            await db.query('ROLLBACK');
            return undefined;                               // → 404
        }

        // 2. Reglas: un cancelado no vuelve atrás; un entregado no se cancela
        if (actual.estado === 'cancelado' && estado !== 'cancelado') {
            throw errorHttp(409, 'Un pedido cancelado no se puede reactivar');
        }
        if (actual.estado === 'entregado' && estado === 'cancelado') {
            throw errorHttp(409, 'Un pedido entregado no se puede cancelar');
        }

        // 3. Cancelar: sumar de vuelta la cantidad de cada prenda del detalle
        if (estado === 'cancelado' && actual.estado !== 'cancelado') {
            await db.query(
                `UPDATE productos pr
                 SET    stock = pr.stock + d.cantidad
                 FROM   (SELECT producto_id, SUM(cantidad) AS cantidad
                         FROM detalle_pedido WHERE pedido_id = $1
                         GROUP BY producto_id) d
                 WHERE  pr.id = d.producto_id`, [id]);
        }

        // 4. Guardar el estado nuevo
        const { rows: [pedido] } = await db.query(
            `UPDATE pedidos
             SET estado = $1::varchar,
                 entregado_en = CASE WHEN $1::varchar = 'entregado' THEN COALESCE(entregado_en, NOW())
                                     ELSE entregado_en END
             WHERE id = $2
             RETURNING id, fecha, estado, total`, [estado, id]);

        await db.query('COMMIT');
        return pedido;
    } catch (error) {
        await db.query('ROLLBACK');
        throw error;
    } finally {
        db.release();
    }
}

module.exports = {
    crearPedidoCompleto,
    listarPedidosDeCliente,
    obtenerCodigoDeCliente,
    cancelarDeCliente,
    resumen,
    obtenerPorCodigo,
    entregarPorCodigo,
    listarPedidos,
    obtenerPedido,
    obtenerDetalle,
    cambiarEstado
};
