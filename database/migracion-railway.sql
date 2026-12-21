-- ============================================================================
-- Jeymi Store · Actualizar la base de datos con las funciones nuevas
-- Se puede ejecutar varias veces: si algo ya existe, no lo vuelve a crear.
-- Ejecutar en pgAdmin (Query Tool) en tu base local y en la de Railway.
-- ============================================================================

-- 1. Recuperar clave: código del enlace (solo su hash) y vencimiento
ALTER TABLE clientes
  ADD COLUMN IF NOT EXISTS reset_hash   CHAR(64),
  ADD COLUMN IF NOT EXISTS reset_expira TIMESTAMPTZ;

-- 2. Código QR, fecha de entrega y método de pago (contra entrega)
ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS codigo       UUID        NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  ADD COLUMN IF NOT EXISTS entregado_en TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS metodo_pago  VARCHAR(20) NOT NULL DEFAULT 'efectivo'
                           CHECK (metodo_pago IN ('efectivo', 'transferencia'));

-- 3. Estado "cancelado"
ALTER TABLE pedidos DROP CONSTRAINT IF EXISTS pedidos_estado_check;
ALTER TABLE pedidos ADD CONSTRAINT pedidos_estado_check
  CHECK (estado IN ('pendiente', 'enviado', 'entregado', 'cancelado'));

-- 4. Comprobar: deben aparecer las columnas nuevas
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_name IN ('clientes', 'pedidos')
  AND column_name IN ('reset_hash', 'reset_expira', 'codigo', 'entregado_en', 'metodo_pago')
ORDER BY table_name, column_name;
