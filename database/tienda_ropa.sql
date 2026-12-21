-- =====================================================================
--  Kuyay Moda · Tienda en línea de ropa
--  Script de la base de datos (PostgreSQL)
--  1) En pgAdmin crear la base:  CREATE DATABASE tienda_ropa;
--  2) Abrir el Query Tool de tienda_ropa y ejecutar este archivo completo.
-- =====================================================================

-- Si se vuelve a ejecutar, se empieza limpio (borra solo estas tablas)
DROP TABLE IF EXISTS detalle_pedido;
DROP TABLE IF EXISTS pedidos;
DROP TABLE IF EXISTS productos;
DROP TABLE IF EXISTS categorias;
DROP TABLE IF EXISTS clientes;

-- 1. Categorías de ropa
CREATE TABLE categorias (
    id      SERIAL PRIMARY KEY,
    nombre  VARCHAR(60) NOT NULL UNIQUE,
    activo  BOOLEAN NOT NULL DEFAULT TRUE
);

-- 2. Productos: cada prenda pertenece a una categoría (FK)
CREATE TABLE productos (
    id            SERIAL PRIMARY KEY,
    nombre        VARCHAR(100)  NOT NULL,
    descripcion   VARCHAR(500)  NOT NULL DEFAULT '',
    precio        NUMERIC(10,2) NOT NULL CHECK (precio > 0),
    stock         INTEGER       NOT NULL CHECK (stock >= 0),
    tallas        VARCHAR(50)   NOT NULL DEFAULT 'Única',   -- ej. 'S,M,L,XL'
    imagen_url    VARCHAR(300)  NOT NULL DEFAULT '',          -- enlace https de Cloudinary
    categoria_id  INTEGER       NOT NULL REFERENCES categorias(id),
    activo        BOOLEAN       NOT NULL DEFAULT TRUE,
    creado_en     TIMESTAMP     NOT NULL DEFAULT NOW()
);

-- 3. Clientes: los compradores (sin clave) y el administrador (con clave y rol admin)
CREATE TABLE clientes (
    id         SERIAL PRIMARY KEY,
    nombre     VARCHAR(100) NOT NULL,
    email      VARCHAR(120) NOT NULL UNIQUE,
    telefono   VARCHAR(15)  NOT NULL DEFAULT '',
    direccion  VARCHAR(200) NOT NULL DEFAULT '',
    password   VARCHAR(100),                          -- hash bcrypt; NULL para compradores
    rol        VARCHAR(20)  NOT NULL DEFAULT 'cliente' CHECK (rol IN ('cliente', 'admin')),
    activo     BOOLEAN      NOT NULL DEFAULT TRUE,
    creado_en  TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- 4. Pedidos (cabecera): quién compró, cuándo, a dónde, el estado y el total
CREATE TABLE pedidos (
    id               SERIAL PRIMARY KEY,
    cliente_id       INTEGER       NOT NULL REFERENCES clientes(id),
    fecha            TIMESTAMP     NOT NULL DEFAULT NOW(),
    direccion_envio  VARCHAR(200)  NOT NULL,
    estado           VARCHAR(20)   NOT NULL DEFAULT 'pendiente'
                     CHECK (estado IN ('pendiente', 'enviado', 'entregado')),
    total            NUMERIC(10,2) NOT NULL DEFAULT 0
);

-- 5. Detalle del pedido: una fila por prenda, con el precio de ese día
CREATE TABLE detalle_pedido (
    id               SERIAL PRIMARY KEY,
    pedido_id        INTEGER       NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    producto_id      INTEGER       NOT NULL REFERENCES productos(id),
    talla            VARCHAR(10)   NOT NULL DEFAULT 'Única',
    cantidad         INTEGER       NOT NULL CHECK (cantidad > 0),
    precio_unitario  NUMERIC(10,2) NOT NULL,
    subtotal         NUMERIC(10,2) NOT NULL
);

-- ---------------------------------------------------------------------
--  Datos iniciales
-- ---------------------------------------------------------------------
INSERT INTO categorias (nombre) VALUES
('Camisetas'), ('Buzos y chaquetas'), ('Pantalones'), ('Vestidos'), ('Accesorios');

INSERT INTO productos (nombre, descripcion, precio, stock, tallas, imagen_url, categoria_id) VALUES
('Camiseta Kuyay Básica', 'Camiseta de algodón peinado, cuello redondo y corte regular.', 14.99, 40, 'S,M,L,XL', '', 1),
('Camiseta Estampado Andino', 'Camiseta con estampado inspirado en tejidos andinos.', 18.50, 25, 'S,M,L', '', 1),
('Buzo Hoodie Cotopaxi', 'Buzo con capucha, interior afelpado y bolsillo canguro.', 34.90, 15, 'M,L,XL', '', 2),
('Chaqueta Jean Clásica', 'Chaqueta de jean con botones metálicos y dos bolsillos.', 45.00, 8, 'S,M,L', '', 2),
('Jean Slim Azul', 'Pantalón jean slim fit, tela con elasticidad.', 32.00, 20, '28,30,32,34', '', 3),
('Jogger Urbano', 'Pantalón jogger de algodón con puños elásticos.', 24.99, 18, 'S,M,L,XL', '', 3),
('Vestido Floral Quito', 'Vestido midi con estampado floral y tirantes ajustables.', 39.90, 10, 'S,M,L', '', 4),
('Gorra Kuyay', 'Gorra con visera curva y logo bordado.', 12.00, 30, 'Única', '', 5),
('Bolso Tejido', 'Bolso tejido a mano por artesanas de Otavalo.', 27.50, 0, 'Única', '', 5);

-- Administrador de la tienda
--   correo: admin@kuyaymoda.ec    clave: Admin12345   (cámbiala después)
INSERT INTO clientes (nombre, email, password, rol) VALUES
('Administrador Kuyay', 'admin@kuyaymoda.ec',
 '$2b$10$36h5t7Sl8yFf6OACjaPJrOddzmaViJQTv9v2XFgR5lUs8d5VE1htm', 'admin');

-- ---------------------------------------------------------------------
--  Consulta de revisión: cada pedido con su cliente, sus prendas y el total
-- ---------------------------------------------------------------------
-- SELECT p.id AS pedido, c.nombre AS cliente, pr.nombre AS producto, d.talla,
--        d.cantidad, d.precio_unitario, d.subtotal, p.total, p.estado
-- FROM pedidos p
-- JOIN clientes c       ON c.id = p.cliente_id
-- JOIN detalle_pedido d ON d.pedido_id = p.id
-- JOIN productos pr     ON pr.id = d.producto_id
-- ORDER BY p.id, d.id;
