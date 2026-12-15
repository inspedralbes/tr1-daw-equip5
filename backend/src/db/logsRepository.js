import { pool } from "./pool.js";

export async function registrarPeticionRtc({ emisorIp, receptorIp }) {
  await pool.query(
    `INSERT INTO logs (emisor_ip, receptor_ip) VALUES ($1, $2)`,
    [emisorIp, receptorIp]
  );
}
