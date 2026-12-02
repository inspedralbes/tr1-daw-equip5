// Copia las zonas del mapa de Tiled (frontend) al mapa del servidor (backend).
// Ejecutar desde la carpeta backend:  node scripts/exportar-zonas.mjs
// Volver a ejecutarlo si se cambia el mapa en Tiled.
import { readFileSync, writeFileSync } from "node:fs";

const TILED = new URL(
  "../../frontend/public/assets/maps/nave.json",
  import.meta.url,
);
const SERVIDOR = new URL("../src/maps/nave.json", import.meta.url);

const tiled = JSON.parse(readFileSync(TILED, "utf-8"));
const servidor = JSON.parse(readFileSync(SERVIDOR, "utf-8"));

// Las propiedades de Tiled vienen como lista [{ name, value }]: las pasamos a objeto
const props = (o) =>
  Object.fromEntries((o.properties ?? []).map((p) => [p.name, p.value]));

const objetos = tiled.layers.find((l) => l.name === "objetos").objects;

const zones = objetos
  .filter((o) => o.type === "room" || o.type === "intercom")
  .map((o) => ({
    id: o.name,
    type: o.type,
    name: props(o).nombre ?? o.name,
    rect: { x: o.x, y: o.y, w: o.width, h: o.height },
  }));

const consoles = objetos
  .filter((o) => o.type === "console")
  .map((o) => ({ id: props(o).consoleId, roomZone: props(o).roomZone }));
const spawn = objetos.find((o) => o.type === "spawn");

servidor.width = tiled.width * tiled.tilewidth; // 1280
servidor.height = tiled.height * tiled.tileheight; // 800
servidor.spawn = spawn ? { x: spawn.x, y: spawn.y } : undefined;
servidor.zones = zones;
servidor.consoles = consoles;

writeFileSync(SERVIDOR, JSON.stringify(servidor, null, 2) + "\n");
console.log(`Exportadas ${zones.length} zonas y ${consoles.length} consolas a src/maps/nave.json`);
