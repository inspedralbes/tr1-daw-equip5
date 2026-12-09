import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { pool } from "./pool.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function initDb(retries = 10, delayMs = 2000) {
  const schema = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf-8");

  for (let intento = 1; intento <= retries; intento++) {
    try {
      await pool.query(schema);
      console.log("BD: esquema de estadísticas listo");
      return;
    } catch (err) {
      if (intento === retries) throw err;
      console.warn(`BD: no disponible todavía (intento ${intento}/${retries}), reintentando...`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
