export const VELOCIDAD_MAX = 160;

export const TOLERANCIA = 1.5;
const RAFAGA_MAX_MS = 500;

const DT_MAX_MS = 1000;

const ANCHO_POR_DEFECTO = 1280;
const ALTO_POR_DEFECTO = 800;

const DIRECCIONES = ["up", "down", "left", "right"];
const ANIMACIONES = ["idle", "walk"];

const estado = new WeakMap();

const esNumero = (n) => typeof n === "number" && Number.isFinite(n);

export function validarMovimiento(jugador, datos, mapa, ahora = Date.now()) {
  const { x, y, dir, anim } = datos ?? {};

  if (
    !esNumero(x) ||
    !esNumero(y) ||
    !DIRECCIONES.includes(dir) ||
    (anim !== undefined && !ANIMACIONES.includes(anim))
  ) {
    return { ok: false, motivo: "INVALID_PAYLOAD" };
  }

  const ancho = mapa?.width ?? ANCHO_POR_DEFECTO;
  const alto = mapa?.height ?? ALTO_POR_DEFECTO;
  if (x < 0 || y < 0 || x > ancho || y > alto) {
    return { ok: false, motivo: "OUT_OF_BOUNDS" };
  }

  const maxPresupuesto = VELOCIDAD_MAX * TOLERANCIA * (RAFAGA_MAX_MS / 1000);

  // Primer movimiento: punto de partida = spawn del mapa (si lo tiene)
  // o, si no, la primera posición recibida
  let est = estado.get(jugador);
  if (!est) {
    const inicio = mapa?.spawn ?? { x, y };
    jugador.x = inicio.x;
    jugador.y = inicio.y;
    est = { t: ahora, presupuesto: maxPresupuesto };
    estado.set(jugador, est);
  }

  // Con el tiempo transcurrido se "gana" distancia permitida (con tope)
  const dt = Math.min(Math.max(ahora - est.t, 0), DT_MAX_MS);
  est.presupuesto = Math.min(
    est.presupuesto + VELOCIDAD_MAX * TOLERANCIA * (dt / 1000),
    maxPresupuesto,
  );
  est.t = ahora;

  const distancia = Math.hypot(x - jugador.x, y - jugador.y);
  if (distancia > est.presupuesto) {
    return { ok: false, motivo: "TOO_FAST" };
  }

  est.presupuesto -= distancia;
  jugador.x = x;
  jugador.y = y;
  jugador.dir = dir;
  if (anim !== undefined) jugador.anim = anim;
  return { ok: true };
}
