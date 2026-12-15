-- Esquema de estadísticas de partida (ver docs/estadisticas-er.png)

CREATE TABLE IF NOT EXISTS partidas (
  id SERIAL PRIMARY KEY,
  room_id VARCHAR(64) NOT NULL,
  map_id VARCHAR(64) NOT NULL,
  iniciada_at TIMESTAMPTZ NOT NULL,
  finalizada_at TIMESTAMPTZ NOT NULL,
  duracion_seg INTEGER NOT NULL,
  resultado VARCHAR(16) NOT NULL,
  motivo VARCHAR(32) NOT NULL,
  integridad_final NUMERIC(5, 2) NOT NULL,
  num_jugadores INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS jugadores_partida (
  id SERIAL PRIMARY KEY,
  partida_id INTEGER NOT NULL REFERENCES partidas(id) ON DELETE CASCADE,
  player_name VARCHAR(32) NOT NULL,
  tiempo_conectado_seg INTEGER NOT NULL DEFAULT 0,
  tiempo_operador_seg INTEGER NOT NULL DEFAULT 0,
  lecturas_manual INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS averias (
  id SERIAL PRIMARY KEY,
  partida_id INTEGER NOT NULL REFERENCES partidas(id) ON DELETE CASCADE,
  template_id VARCHAR(64) NOT NULL,
  zona_id VARCHAR(64) NOT NULL,
  mecanica VARCHAR(32) NOT NULL,
  creada_at TIMESTAMPTZ NOT NULL,
  resuelta_at TIMESTAMPTZ,
  tiempo_resolucion_seg INTEGER,
  resuelta_por_id INTEGER REFERENCES jugadores_partida(id)
);

CREATE TABLE IF NOT EXISTS intentos_reparacion (
  id SERIAL PRIMARY KEY,
  averia_id INTEGER NOT NULL REFERENCES averias(id) ON DELETE CASCADE,
  jugador_partida_id INTEGER REFERENCES jugadores_partida(id),
  exito BOOLEAN NOT NULL,
  creada_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_jugadores_partida_partida ON jugadores_partida(partida_id);
CREATE INDEX IF NOT EXISTS idx_averias_partida ON averias(partida_id);
CREATE INDEX IF NOT EXISTS idx_intentos_averia ON intentos_reparacion(averia_id);
CREATE INDEX IF NOT EXISTS idx_intentos_jugador ON intentos_reparacion(jugador_partida_id);

-- Registro de peticiones de llamada (oferta WebRTC inicial de audio/vídeo)
CREATE TABLE IF NOT EXISTS logs (
  id SERIAL PRIMARY KEY,
  creada_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  emisor_ip VARCHAR(45) NOT NULL,
  receptor_ip VARCHAR(45) NOT NULL
);
