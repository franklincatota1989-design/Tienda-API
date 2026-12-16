// 1. Importar la librería pg
const { Pool } = require('pg');

// 2. Crear la conexión leyendo los datos desde process.env (archivo .env)
//    En la nube (Render/Railway) se usa DATABASE_URL con SSL;
//    en la computadora se usan DB_HOST, DB_USER, etc.
const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    })
  : new Pool({
      user: process.env.DB_USER,
      host: process.env.DB_HOST,
      database: process.env.DB_NAME,
      password: process.env.DB_PASSWORD,
      port: Number(process.env.DB_PORT),
    });

// 3. Exportar la conexión para usarla en los modelos
module.exports = pool;
