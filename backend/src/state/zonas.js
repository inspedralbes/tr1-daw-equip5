function dentro(zona, x, y) {
  const r = zona.rect;
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

export function zonaEn(mapa, x, y) {
  const zonas = mapa?.zones ?? [];
  return (
    zonas.find((z) => z.type === "intercom" && dentro(z, x, y)) ??
    zonas.find((z) => dentro(z, x, y)) ??
    null
  );
}

export const canalDeZona = (roomId, zoneId) => `zone:${roomId}:${zoneId}`;

export const grupoDeZona = (zona) =>
  zona.type === "intercom" ? "intercom" : zona.id;
