// Guardia para comprar: va DESPUÉS de verificarToken.
// Los pedidos los hace un cliente con su cuenta, no el administrador.
function soloCliente(req, res, next) {
    if (req.usuario?.rol !== 'cliente') {
        return res.status(403).json({ error: 'Inicia sesión con una cuenta de cliente para comprar' });
    }
    next();
}

module.exports = soloCliente;
