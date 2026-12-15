# 🚀 Alerta Roja

Aplicación web multijugador en tiempo real. Sois la tripulación de una nave averiada: os movéis por un mapa 2D, os veis por **videollamada** y tenéis que reparar las averías antes de que la nave se destruya.

## ⚡ Arranque rápido

```bash
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

Frontend con hot-reload en **http://localhost:5173**. Más detalle y otras opciones en [Instalación y ejecución](#️-instalación-y-ejecución).

## Integrantes

* Claudia
* Ilia
* Jordi
* Kilian

## Enlaces

| | |
|---|---|
| Gestor de tareas | [Taiga](https://tree.taiga.io/project/kiliangp-tr1/timeline) |
| Prototipo gráfico | [Penpot](https://design.penpot.app/?screen=viewer&file-id=3db45ae8-1dfd-81ce-8008-ffad2991b5c5&page-id=3db45ae8-1dfd-81ce-8008-ffad2991b5c6&section=interactions&index=2&share-id=8a96bef4) |
| Producción | https://alertaroja.daw.inspedralbes.cat/ |
| **Protocolo de comunicación** | [`doc/protocol.md`](doc/protocol.md) |
| Resto de la documentación | [`doc/README.md`](doc/README.md) |

---

## 🎮 Cómo se juega

1. Escribes tu nombre, eliges el color del traje y pruebas la cámara.
2. En el **hangar** creas una nave (te conviertes en capitán) o te unes a una. Cuando todos están listos y sois al menos 2, el capitán despega.
3. Todos ven el **vídeo de introducción**; se cierra cuando toda la tripulación lo salta.
4. En la **nave** saltan averías en las salas (primera a los 10 s, luego una cada 15–25 s, nunca más de *jugadores − 1* a la vez). Cada avería que sigue activa **hace bajar la integridad** de la nave.
5. Quien está en la sala averiada abre la **consola** (tecla **E**) y ve el panel de reparación, pero **no sabe la solución**: está en el **manual**, que solo puede leer **un operador a la vez**. Hay que coordinarse:
   - por **vídeo**, con quien está en tu misma sala;
   - por el **intercomunicador**, para hablar entre salas (los botones del puente y de comunicaciones comparten una sola llamada).
6. **Ganáis** si aguantáis 5 minutos. **Perdéis** si la integridad llega a 0.
7. Al terminar sale un modal con el resultado. Las estadísticas de la partida (tiempos, averías, intentos) se guardan en la base de datos, y la pantalla `/summary` muestra las estadísticas globales.

---

## 🛠 Tecnologías

| Parte | Tecnología |
|---|---|
| Interfaz | Vue 3 (`<script setup>`), **Vue Router**, Pinia |
| Mapa 2D | Phaser 4 + Tiled |
| Tiempo real | Node.js + Express + Socket.IO |
| Vídeo y audio | WebRTC (simple-peer) |
| Base de datos | PostgreSQL 16 (estadísticas de las partidas) |
| Despliegue | Docker, Docker Compose, Nginx, coturn (TURN), GitHub Actions |

---

## 📁 Estructura del proyecto

```
tr1-daw-equip5/
├── frontend/                  # Aplicación Vue + Phaser
│   ├── src/
│   │   ├── views/             # Entrada, Hangar, Nave, Informe
│   │   ├── components/        # HUD, panel de vídeo, tripulación, reparación, manual…
│   │   ├── stores/            # Pinia: user, game, players, presence, call, chat
│   │   ├── game/              # Phaser: NaveScene, avatares, bus de eventos (mitt)
│   │   ├── services/          # socket, webrtc, movimiento, media, sonido
│   │   └── router/            # Vue Router y guards
│   ├── public/assets/         # Sprites, sonidos, vídeo y mapa de Tiled
│   ├── scripts/mapa/          # Scripts que generan el mapa y los sprites
│   ├── nginx.conf             # Sirve la SPA y hace de proxy a /socket.io y /api
│   └── Dockerfile
├── backend/                   # Servidor Node + Socket.IO
│   ├── src/
│   │   ├── handlers/          # Un fichero por área: lobby, room, movimiento, rtc, consolas…
│   │   ├── db/                # PostgreSQL: pool, schema.sql, initDb y statsRepository
│   │   ├── routes/            # API REST: /api/stats/*
│   │   ├── state/             # Estado en memoria: naves, zonas, llamadas, bucle de partida, stats
│   │   ├── maps/              # nave.json (zonas) y averias-manuales.json (catálogo de averías)
│   │   └── services/          # Credenciales temporales de TURN
│   ├── scripts/               # exportar-zonas.mjs (Tiled → servidor)
│   └── Dockerfile
├── doc/                       # Documentación (protocolo, arquitectura, UX, mapa)
├── .github/workflows/         # Despliegue automático a producción
├── docker-compose.yml         # frontend + backend + db (PostgreSQL) + coturn
└── .env.example
```

---

## ▶️ Instalación y ejecución

### Requisitos

- [Docker](https://www.docker.com/) y Docker Compose (opción recomendada).
- [Node.js](https://nodejs.org/) **22.18 o superior** (solo para desarrollo sin Docker; es lo que exige el `package.json` del frontend).

### Opción 1: con Docker (recomendada)

```bash
git clone <url-del-repositorio>
cd tr1-daw-equip5
cp .env.example .env        # y ajusta los valores (ver tabla de abajo)
docker compose up --build
```

Abre **http://localhost:8080** (el puerto sale de `FRONTEND_PORT`). Se levantan cuatro servicios: `frontend` (nginx), `backend` (Node), `db` (PostgreSQL) y `coturn` (TURN). El backend espera a que la base de datos esté lista y crea las tablas él solo al arrancar.

Para pararlo: `docker compose down`. Los datos de la base de datos viven en el volumen `pgdata` y se conservan; para **borrarlos** usa `docker compose down -v`.

### Opción 2: con Docker, en desarrollo (hot-reload)

El overlay `docker-compose.dev.yml` monta el código de `frontend/` y `backend/` dentro de los contenedores, así que los cambios se ven al momento, sin reconstruir la imagen:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

- **Frontend** (Vite, con recarga en caliente): **http://localhost:5173** (puerto `FRONTEND_DEV_PORT`, no el `FRONTEND_PORT` de nginx).
- **Backend**: se reinicia solo al guardar (`node --watch`), en el mismo puerto `BACKEND_PORT` de siempre.
- **Adminer** (inspeccionar la BD Postgres desde el navegador): **http://localhost:8081** (puerto `ADMINER_PORT`). Sistema `PostgreSQL`, servidor `db`, usuario/clave/BD los de tu `.env`.

Este overlay es solo para desarrollo local: no se usa en producción ni lo toca el despliegue automático.

### Opción 3: en desarrollo, sin Docker

Abre dos terminales.

```bash
# Terminal 1: backend (puerto 3000)
cd backend
npm install
npm run dev
```

```bash
# Terminal 2: frontend
cd frontend
npm install
npm run dev
```

Abre la URL que indique Vite (normalmente **http://localhost:5173**). Vite redirige `/socket.io` y `/api` a `http://localhost:3000`, así que **el backend tiene que estar en el 3000**.

Sin Docker no hay coturn: sin las variables `TURN_*` el servidor solo ofrece el STUN público de Google, suficiente para probar en el mismo ordenador o en la misma red.

Tampoco hay base de datos. El juego funciona igual, pero el backend avisará por consola de que no puede conectar con PostgreSQL, **no se guardarán las estadísticas** y `/summary` mostrará un error. Si quieres tenerla, levanta solo la BD con Docker y arranca el backend con las mismas credenciales:

```bash
docker compose up -d db          # PostgreSQL (el servicio no publica el puerto: ver nota)
```

> El servicio `db` no publica el puerto 5432 al equipo, así que desde fuera de Docker no se puede conectar tal cual. Lo más sencillo es probar las estadísticas con la opción 1 (Docker completo).

> ⚠️ El navegador solo deja usar cámara y micro en `localhost` o con **HTTPS**. Para probar desde otro ordenador hace falta HTTPS.

### Probar con varios jugadores

Hacen falta **2 jugadores como mínimo** para despegar. Abre varias pestañas (o una ventana de incógnito) en el mismo ordenador: cada pestaña es un jugador. Para verte por vídeo, entrad a la misma sala de la nave.

### Despliegue en producción

Un *push* a `main` ejecuta `.github/workflows/deploy.yml`: comprueba que el frontend compila y el backend instala, copia `docker-compose.yml`, `frontend` y `backend` al servidor por SSH y ejecuta `docker compose up -d --build`. Secretos necesarios en GitHub: `SSH_HOST`, `SSH_USER`, `SSH_KEY`, `SSH_PORT`, `DEPLOY_PATH`.

- El workflow **no copia `.env`**: tiene que existir ya en `DEPLOY_PATH` en el servidor, **con las variables `DB_*`** (si faltan, el compose usa `bombstation` / `change-me`, que no deben llegar a producción).
- `docker-compose.yml` publica el frontend y el backend solo en `127.0.0.1`: delante hace falta un proxy inverso con HTTPS (sin HTTPS no hay cámara).
- En producción, `TURN_HOST` debe ser la **IP pública** del servidor, y han de estar abiertos el puerto `3478` (TCP y UDP) y el rango UDP `49160-49200`.

---

## 🔐 Variables de entorno

Copia `.env.example` a `.env` y rellénalo. **El fichero `.env` nunca se sube al repositorio.**

| Variable | Para qué sirve | Valor de ejemplo |
|---|---|---|
| `FRONTEND_PORT` | Puerto del equipo donde se publica la aplicación (nginx) | `8080` |
| `BACKEND_PORT` | Puerto del equipo donde se publica el backend. Dentro del contenedor es siempre el `3000` y nginx apunta ahí: **no lo cambies** salvo que el 3000 esté ocupado | `3000` |
| `CORS_ORIGIN` | URL pública del frontend. Docker Compose se la pasa al backend, pero **hoy el código no la usa** (frontend y backend comparten origen a través de nginx) | `http://localhost:8080` |
| `TURN_HOST` | IP o dominio público del servidor TURN (el que ven los navegadores). Si falta, solo se usa STUN | `localhost` (local) / IP pública (producción) |
| `TURN_PORT` | Puerto del servidor TURN | `3478` |
| `TURN_REALM` | *Realm* configurado en coturn | `bomb-station` |
| `TURN_SECRET` | Secreto compartido entre backend y coturn para generar credenciales temporales (modo `use-auth-secret`). **Cámbialo en producción** | `change-me` |
| `DB_USER` | Usuario de PostgreSQL (se crea con la base de datos la primera vez) | `bombstation` |
| `DB_PASSWORD` | Contraseña de PostgreSQL. **Cámbiala en producción** | `change-me` |
| `DB_NAME` | Nombre de la base de datos | `bombstation` |
| `NODE_ENV` | Entorno de Node | `production` |

> `DB_HOST` y `DB_PORT` no hace falta ponerlos: `docker-compose.yml` los fija a `db` y `5432`.
>
> Si cambias `DB_USER`, `DB_PASSWORD` o `DB_NAME` **después** de haber arrancado una vez, PostgreSQL no los vuelve a aplicar (ya existe el volumen). Borra el volumen con `docker compose down -v` o cambia las credenciales desde dentro de la BD.

---

## 💡 Decisiones del proyecto

### Vue Router en vez de `v-if`

Cada pantalla tiene su propia URL (`/` entrada, `/hangar`, `/nave/:roomId`, `/informe`). Con un `v-if` sobre un estado global no tendríamos nada de esto:

- **El botón «atrás» y recargar la página funcionan** como en cualquier web, y cada nave tiene una ruta propia.
- **Guards de navegación** (`router.beforeEach`): no se puede entrar en `/hangar` ni en la nave sin haber puesto nombre, y a `/nave/:roomId` **solo si el servidor ha anunciado el despegue de esa nave** (`game:started` guarda el `roomId` en el store `game`). Así nadie llega a la nave escribiendo la URL a mano.
- **Carga diferida:** `NaveView` se importa con `import()`, de modo que Phaser (la parte más pesada) solo se descarga al entrar en la nave.
- **Limpieza automática:** al salir de `/nave/:roomId` el componente se destruye, y con él el juego de Phaser, los *listeners* del socket y las conexiones de vídeo.
- Rutas desconocidas redirigen a `/` (nunca queda la pantalla en blanco). Con `createWebHistory` las URLs no llevan `#`, y por eso nginx devuelve `index.html` a toda ruta que no sea un fichero (`try_files`).

### La proximidad la calcula el servidor

Quién está en qué sala, quién está cerca de quién y por tanto **quién puede hablar con quién** lo decide el servidor, no el cliente:

- **No se puede hacer trampa:** si el cliente decidiera su grupo, cualquiera podría ver la sala de otro o escuchar una conversación ajena. El servidor valida la posición (`player:move`), calcula la zona y solo entonces envía `zone:entered`.
- **Todos ven lo mismo:** hay una única fuente de verdad para zonas, grupos e intercom, en vez de cálculos distintos en cada navegador.
- **La señalización WebRTC se filtra:** antes de reenviar una oferta, el servidor comprueba que emisor y destinatario están en el mismo grupo; si no, responde `PEER_NOT_ALLOWED`.
- **Prioridad intercom > sala > proximidad:** el servidor garantiza que un jugador nunca está en dos grupos a la vez y siempre sale del antiguo antes de entrar al nuevo.
- Los **pasillos** (jugadores sin sala) se agrupan por distancia: a menos de 80 px, y en cadena (si A está cerca de B y B de C, los tres hablan). Se recalcula como máximo cada 300 ms.

> **Estado:** el cálculo de proximidad de los pasillos ya está en el servidor y se usa para autorizar la señalización, pero **todavía no avisa a los clientes**, por lo que en los pasillos aún no se abre vídeo (detalle en [`doc/protocol.md`](doc/protocol.md#7-esdeveniments-que-no-estan-implementats)). En salas e intercom funciona completo.

### Otras decisiones

- **Posiciones cada 100 ms, en lote:** el cliente envía su posición como mucho a 10 Hz y solo si cambia; el servidor difunde las posiciones de toda la nave en un único mensaje por *tick*. Ambos son `volatile`: si se pierde uno, llega el siguiente. Los avatares remotos se interpolan.
- **La solución de las averías nunca sale del servidor:** el panel de la sala recibe solo la parte pública; la solución está únicamente en el manual del operador. La avería se valida en el servidor.
- **Vídeo entre navegadores (P2P):** el vídeo no pasa por nuestro servidor; Socket.IO solo transporta la señalización. El coturn propio, con credenciales temporales, cubre a quienes están detrás de un NAT.
- **Phaser no habla con el servidor:** Vue gestiona Socket.IO y Pinia y se comunica con Phaser por un bus (`mitt`). Detalle en [`doc/arquitectura/bus-vue-phaser.md`](doc/arquitectura/bus-vue-phaser.md).
- **Estado en memoria, y resumen en la base de datos:** naves, partidas en curso y llamadas viven en la memoria del servidor (rápido y sin estado que sincronizar); si se reinicia, se pierden. Solo al **terminar** una partida se vuelca un resumen (jugadores, averías e intentos) a PostgreSQL en una transacción, y si la BD falla la partida no se ve afectada. Esquema: [`doc/arquitectura/estadisticas-er.png`](doc/arquitectura/estadisticas-er.png).

---

## 📌 Estado del proyecto

**Funciona:** entrada, hangar (crear/unirse/listo/despegar), vídeo de introducción, movimiento multijugador, salas y puertas automáticas, intercom, videollamada por sala e intercom, averías con 8 mecánicas, manual con operador único y relevo, HUD, alarmas y sonidos, fin de partida (victoria/derrota) y **registro de estadísticas en PostgreSQL** (`/api/stats/*`).

**A medias:** la pantalla `/summary` muestra las estadísticas globales de la BD, pero el **MVP que enseña es inventado** (aleatorio) y todavía no usa las estadísticas de la partida recién jugada. La funcionalidad «Repetir» permite reiniciar la nave y volver al hangar con la misma tripulación. `/informe` sigue siendo una copia de la entrada.

**Sin hacer:** chat, vídeo por proximidad en pasillos y reconexión a media partida. La lista completa, con la deuda técnica conocida, está en el [protocolo](doc/protocol.md#8-deute-tècnic-i-incoherències-conegudes).

---

## 📚 Documentación

Toda la documentación está en [`doc/`](doc/README.md): protocolo, arquitectura, diagramas, diseño UX/UI, mapa, y la guía de GitFlow, commits y pull requests.

## Licencia

Ver [`LICENSE`](LICENSE).