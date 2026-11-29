import mysql from "mysql2/promise";

const config = {
  host: process.env.DB_HOST || process.env.MYSQL_HOST || "localhost",
  port: Number(process.env.DB_PORT || process.env.MYSQL_PORT || 3306),
  user: process.env.DB_USER || process.env.MYSQL_USER || "qsa_user",
  password: process.env.DB_PASSWORD || process.env.MYSQL_PASSWORD || "Qsa@Demo2026",
  database: process.env.DB_NAME || process.env.MYSQL_DATABASE || "qsa_erp",
};

let connection;
try {
  connection = await mysql.createConnection(config);
  const [columns] = await connection.query("SHOW COLUMNS FROM payslips LIKE 'slip_data'");
  if (columns.length === 0) {
    await connection.query("ALTER TABLE payslips ADD COLUMN slip_data LONGTEXT NULL");
  }
  console.log("slip_data ready");
} finally {
  if (connection) await connection.end();
}
