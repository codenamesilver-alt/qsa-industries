const fs = require("fs");
const mysql = require("D:/PROJECTS+/QSAINDUSTRIES/QSAINDUSTRIES/web/node_modules/mysql2/promise");

(async () => {
  const source = fs.readFileSync(
    "D:/PROJECTS+/QSAINDUSTRIES/QSAINDUSTRIES/web/src/lib/modules-config.ts",
    "utf8"
  );
  const modules = [...source.matchAll(/slug:\s*"([^"]+)",\s*title:\s*"([^"]+)",\s*table:\s*"([^"]+)"/g)].map((m) => ({
    slug: m[1],
    title: m[2],
    table: m[3],
  }));
  const pool = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "qsa_user",
    password: process.env.DB_PASSWORD || "Qsa@Demo2026",
    database: process.env.DB_NAME || "qsa_erp",
  });
  const empty = [];
  for (const mod of modules) {
    const [rows] = await pool.query(`SELECT COUNT(*) AS count FROM \`${mod.table}\``);
    if (Number(rows[0].count) === 0) empty.push(mod);
  }
  console.log(JSON.stringify({ moduleCount: modules.length, empty }, null, 2));
  await pool.end();
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
