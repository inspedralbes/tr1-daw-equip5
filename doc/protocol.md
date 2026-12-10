# Alerta Roja · Protocol de comunicació (v5)

> Estat: **v5 – verificat contra el codi** (`backend/src/**` i `frontend/src/**`, 10/12/2026, inclou `feature/124-gameover-estadisticas`). Tot el que surt a les seccions 3 i 4 **està implementat**. Els esdeveniments que van ser a versions anteriors i **no s'han implementat** són a la §7, perquè ningú els busqui pensant que existeixen.
> Abast: esdeveniments de Socket.IO (registre → lobby → intro → sala → moviment → zones → partida → reparació) i senyalització WebRTC.
> Els noms d'esdeveniments i els *payloads* són el contracte entre client (Vue/Phaser) i servidor (Node). **Qualsevol canvi s'ha d'acordar i reflectir en aquest fitxer abans d'implementar-lo.**
> Els missatges del bus intern Vue ↔ Phaser (`failure:alarm`, `player:freeze`…) **no** són d'aquest protocol: estan a [`arquitectura/bus-vue-phaser.md`](arquitectura/bus-vue-phaser.md).

---

## 1. Convencions

| Tema | Decisió |
|---|---|
| Llibreria | Socket.IO v4, espai de noms per defecte (`/`). En producció passa per nginx (`/socket.io/`, amb WebSocket) |
| Format d'esdeveniments | `domini:acció` en minúscules i amb guions (`player:move`, `rtc:ice-candidate`). Els de la partida porten prefix de direcció: `client:*` (client→servidor) i `server:*` (servidor→client) |
| Payloads | Objectes JSON. Mai valors solts |
| Identificador de jugador | `id = socket.id` (efímer). No hi ha reconnexió a mitja partida: si es perd el socket, el jugador surt de la nau |
| Naus | Cada nau és una *room* de Socket.IO amb nom `room.id` (p. ex. `nave-3f9a1c2e`). Hi ha una nau permanent per cada mapa (`nave`) |
| Canals de zona | `zone:<roomId>:<groupId>` (veure §3.4) |
| Coordenades | Píxels del món de Phaser (origen a dalt a l'esquerra) |
| Direcció (`dir`) | `"up" \| "down" \| "left" \| "right"` |
| Temps | `ts` / `serverTime` / `endsAt` = `Date.now()` del servidor (ms) |
| Autoritat | **El servidor és l'autoritat** sobre qui és a quina nau, sala (zona), grup de trucada, avaria i resultat de la partida. El client només decideix la seva posició, i el servidor la valida |
| Peticions amb resposta | *Acknowledgement* de Socket.IO (`socket.emit(ev, payload, cb)`) |
| Esdeveniments d'alta freqüència | `player:move` (client) i `players:positions` (servidor) són *volatile*: es poden perdre |

### 1.1 Format d'*ack*

Hi ha **dos formats**, segons l'àrea. És una incoherència coneguda (veure §8).

**Lobby i sala** (`lobby:*`, `room:enter`):

```jsonc
{ "ok": true,  "data": { /* depèn de l'esdeveniment */ } }
{ "ok": false, "error": { "code": "ROOM_FULL", "message": "La nau està plena" } }
```

**Partida** (`client:readManual`, `client:repairAttempt`, `operator:request-swap`):

```jsonc
{ "ok": true,  "message": "Reactor reparado correctamente." }
{ "ok": false, "message": "Error crítico. Parámetros incorrectos." }
```

### 1.2 Codis d'error (lobby i sala)

| Codi | Significat |
|---|---|
| `INVALID_PAYLOAD` | Falten camps o tenen un tipus/valor no vàlid |
| `ROOM_NOT_FOUND` | La nau no existeix |
| `ROOM_FULL` | Nau amb `maxPlayers` assolit |
| `ROOM_NAME_TAKEN` | Ja hi ha una nau amb aquest nom |
| `TOO_MANY_ROOMS` | S'ha arribat al màxim de naus (`MAX_ROOMS` = 20) |
| `ROOM_IN_MISSION` | La nau ja ha enlairat i no admet més jugadors |
| `ALREADY_IN_ROOM` | El jugador ja és dins d'una altra nau |
| `NOT_IN_ROOM` | L'esdeveniment requereix ser dins d'una nau |
| `NOT_CAPTAIN` | Només el capità pot fer aquesta acció |
| `NOT_ENOUGH_PLAYERS` | Calen com a mínim 2 tripulants per enlairar |
| `NOT_EVERYONE_READY` | Encara no tots els tripulants són a punt |
| `MAP_NOT_FOUND` | El `mapId` demanat no existeix |
| `RATE_LIMITED` | Massa creacions de nau seguides (1 cada 5 s) |
| `PEER_NOT_ALLOWED` | *(només a `rtc:error`)* Senyalització cap a algú que no és al mateix grup de trucada |

---

## 2. Tipus de dades compartits

```ts
type Dir = "up" | "down" | "left" | "right";

// Jugador dins d'una nau (backend/src/state/rooms.js)
interface Player {
  id: string;            // socket.id
  name: string;
  color: string;         // "#rrggbb"
  ready: boolean;
  x?: number; y?: number; // només un cop ha fet room:enter
  dir?: Dir;
  anim?: "idle" | "walk";
  zoneId: string | null;  // sala o intercom on és (null = passadís)
  groupId: string | null; // grup de trucada: = zoneId a una sala, "intercom" a qualsevol intercom
  callId: string | null;  // trucada de proximitat (només als passadissos)
  media: { audio: boolean; video: boolean };
}

interface LobbyUser   { id: string; name: string; color: string }
interface LobbyPlayer { id: string; name: string; color: string; ready: boolean }

// Tal com el construeix `summarize()` a backend/src/state/rooms.js
interface RoomSummary {
  id: string; name: string; mapId: string; maxPlayers: number;
  capitanId: string | null;
  enMision: boolean;        // true des que el capità enlaira
  jugadores: LobbyPlayer[]; // (nom en castellà al codi)
}

// Avaria activa tal com es publica a server:shipState
interface Averia {
  id: string;        // p. ex. "r-cables-1733737000000"
  zoneId: string;    // sala on és (= zones del mapa)
  nombre: string;    // nom de la sala (p. ex. "Reactor")
  tipo: string;      // títol (p. ex. "Cortocircuito primario")
  mecanica: "cables" | "simbolos" | "codigo-numerico" | "interruptores"
          | "sliders" | "diales" | "patron" | "secuencia-botones";
  createdAt: number;
}

interface ShipState {
  status: "playing" | "won" | "lost";
  timeRemaining: number;       // segons fins al rescat
  integrity: number;           // 0-100, arrodonida
  integrityExact: number;
  averias: Averia[];
  averiasActivas: number;
  operador: string | null;     // id de qui té el manual obert (només un alhora)
  swapRequest: { fromId: string; fromName: string } | null;
  ts: number;
}

// Estadístiques de la partida (backend/src/state/stats.js), dins de server:gameOver
interface GameStats {
  roomId: string; mapId: string;
  iniciadaAt: number; finalizadaAt: number; duracionSeg: number;
  resultado: "won" | "lost"; motivo: "survived" | "ship_destroyed";
  integridadFinal: number;
  jugadores: {
    playerId: string; playerName: string;
    tiempoConectadoSeg: number; tiempoOperadorSeg: number; lecturasManual: number;
  }[];
  averias: {
    averiaId: string; templateId: string; zoneId: string; mecanica: string;
    creadaAt: number; resueltaAt: number | null;
    tiempoResolucionSeg: number | null; resueltaPorId: string | null; // playerId
  }[];
  intentos: { averiaId: string; playerId: string; exito: boolean; ts: number }[];
}

interface IceServer { urls: string | string[]; username?: string; credential?: string }
```

---

## 3. Esdeveniments de Socket.IO

Llegenda: **C→S** client al servidor · **S→C** servidor al client.

### 3.1 Registre i lobby (Entrada i Hangar)

| Esdeveniment | Dir. | Payload | Resposta / Efecte |
|---|---|---|---|
| `user:hello` | C→S | `{ name, avatar }` | Sense ack. `name` 2–16 caràcters (després de `trim`; si no, s'ignora); `avatar` = color `#rrggbb` (per defecte `#64b5f6`). Registra l'usuari i el servidor difon `lobby:users-updated`. **El client l'ha de tornar a enviar a cada `connect`**, també en reconnectar (`services/socket.js`) |
| `lobby:users-updated` | S→C | `{ users: LobbyUser[] }` | A **tots** els sockets, cada cop que algú entra, surt o es registra |
| `lobby:list-rooms` | C→S | `{}` | ack `data: { rooms: RoomSummary[] }` |
| `lobby:rooms-updated` | S→C | `{ rooms: RoomSummary[] }` | Difusió a qui és al canal `lobby` quan canvia una nau |
| `lobby:create-room` | C→S | `{ name, mapId, maxPlayers? }` | ack `data: { room: RoomSummary }`. `name` 3–30 caràcters; `maxPlayers` s'ajusta entre 2 i el màxim del mapa. Qui la crea hi entra i en passa a ser el **capità**. Errors: `INVALID_PAYLOAD`, `RATE_LIMITED`, `ALREADY_IN_ROOM`, `MAP_NOT_FOUND`, `TOO_MANY_ROOMS`, `ROOM_NAME_TAKEN` |
| `lobby:join-room` | C→S | `{ roomId }` | ack `data: { room: RoomSummary }`. Errors: `ROOM_NOT_FOUND`, `ROOM_IN_MISSION`, `ROOM_FULL`, `ALREADY_IN_ROOM` |
| `lobby:leave-room` | C→S | `{}` | ack `{ ok: true }` |
| `lobby:ready` | C→S | `{ ready: boolean }` | Sense ack. Es difon `lobby:rooms-updated` |
| `lobby:start-game` | C→S | `{}` | ack `{ ok: true }`. Errors: `NOT_IN_ROOM`, `NOT_CAPTAIN`, `ROOM_IN_MISSION`, `NOT_ENOUGH_PLAYERS`, `NOT_EVERYONE_READY`. Posa la nau en missió, inicia el bucle de la partida (§3.6) i emet `game:started` |
| `game:started` | S→C | `{ roomId, endsAt, serverTime, ship: { oxygen } }` | A tots els de la nau. El client ho desa al `useGameStore` (`clockOffset = serverTime - Date.now()`) i navega a `/nave/:roomId`. **Compte:** `endsAt` i `ship.oxygen` són un residu del disseny inicial; el temps i l'estat reals de la partida els dona `server:shipState` (veure §8) |

**Notes**

- Una nau sense jugadors que no sigui permanent s'esborra; una de nova que ningú ocupa s'esborra al cap d'1 minut.
- Quan algú es desconnecta es neteja de la zona, de la trucada i de la nau, i es difonen `room:player-left`, `lobby:users-updated` i `lobby:rooms-updated`.

### 3.2 Introducció (vídeo inicial)

Quan s'enlaira, tothom veu el vídeo d'introducció. Es tanca per a tots alhora només quan **tota** la tripulació prem «saltar».

| Esdeveniment | Dir. | Payload | Efecte |
|---|---|---|---|
| `intro:skip` | C→S | `{}` | Vota saltar-se la intro. S'ignora si no és en una nau en missió |
| `intro:skip-progress` | S→C | `{ count, total }` | A tota la nau: vots rebuts i jugadors totals. També en enlairar (`count: 0`) i quan algú es desconnecta durant la intro. Quan `count === total` el client tanca el vídeo |

### 3.3 Sala (ja dins la nau)

| Esdeveniment | Dir. | Payload | Resposta / Efecte |
|---|---|---|---|
| `room:enter` | C→S | `{ x?, y? }` (posició inicial, si encara no en té) | ack `data: { self: Player, players: Player[], shipState: ShipState \| null, iceServers: IceServer[] }`. `players` = només els que **ja són a la nau** i tenen posició. Després el servidor emet `room:player-joined` a la resta i calcula la zona inicial. Error: `NOT_IN_ROOM`. **Sense ack-function no fa res** |
| `room:player-joined` | S→C | `{ player: Player }` | Difusió a la resta de la nau |
| `room:player-left` | S→C | `{ id }` | Difusió a la nau (també en desconnexió) |
| `room:player-zone` | S→C | `{ id, zoneId }` | Difusió a la resta de la nau cada cop que un jugador canvia de zona (`zoneId: null` = passadís). L'usa el panell de tripulació per mostrar a quina sala és cadascú |

**Regles**

- El client ha de registrar els *listeners* de `room:player-joined`, `room:player-left` i `players:positions` **abans** d'emetre `room:enter`.
- Entrar a una nau passa en dos temps: a l'Hangar (`lobby:join-room`) i, un cop iniciada la partida, a la vista de la nau (`room:enter`). Sortir-ne és `lobby:leave-room`.

### 3.4 Moviment i zones

#### Moviment

| Esdeveniment | Dir. | Payload | Efecte |
|---|---|---|---|
| `player:move` | C→S (volàtil) | `{ x, y, dir, anim }` | El servidor valida (`state/movimiento.js`) i, si és vàlid, actualitza l'estat, recalcula la zona (`actualizarZona`) i la proximitat (`recalcularProximidad`) |
| `players:positions` | S→C (volàtil) | `{ positions: { id, x, y, dir, anim }[], ts }` | Difusió **en lot** a la nau cada **100 ms (10 Hz)**, només si hi ha hagut moviment. Inclou tots els jugadors amb posició, també el receptor: el client ha d'ignorar el seu propi `id` |
| `player:correct` | S→C | `{ x, y }` | Moviment impossible (fora del mapa, massa ràpid, travessa col·lisions): el servidor ignora el missatge i força la posició bona. Un payload mal format simplement s'ignora |

El client emet `player:move` com a màxim a **10 Hz** i només si ha canviat la posició, la direcció o l'animació (`services/movimiento.js`), i envia un últim missatge amb `anim: "idle"` en aturar-se. Els clients remots **interpolen** entre posicions rebudes.

#### Zones, grups i intercoms

Les zones es defineixen al mapa del servidor (`backend/src/maps/nave.json`, camps `zones` i `consoles`), que es **genera** a partir del mapa de Tiled del frontend amb `node backend/scripts/exportar-zonas.mjs` (veure §8: hi ha dues còpies del mapa).

```jsonc
{ "id": "reactor", "type": "room", "name": "Reactor", "rect": { "x": 32, "y": 32, "w": 352, "h": 256 } }
{ "id": "intercom-puente", "type": "intercom", "name": "intercom-puente", "rect": { "x": 608, "y": 96, "w": 32, "h": 32 } }
```

| `type` | Descripció |
|---|---|
| `room` | Sala de la nau. El rectangle és la zona. Tothom qui hi és dins forma la trucada de la sala. Ids actuals: `reactor`, `puente`, `soporte-vital`, `motores`, `comunicaciones`, `enfermeria` |
| `intercom` | Botó d'intercomunicador. Ids actuals: `intercom-puente`, `intercom-comunicaciones` |

Cada zona té un **grup** (`groupId`): una sala és el seu propi grup (`groupId = zoneId`) i **tots els intercoms comparteixen** `groupId: "intercom"`. El grup és el que decideix qui parla amb qui: cada grup és una *room* de Socket.IO `zone:<roomId>:<groupId>` i la senyalització WebRTC (§4) compara `groupId`. El `zoneId` serveix per saber a quin punt concret és el jugador (HUD, panell de tripulació).

```text
Puente                       Comunicaciones
[intercom-puente] ─┐   ┌─ [intercom-comunicaciones]
                   └───┴─► grup "intercom"  →  canal zone:<roomId>:intercom
```

El servidor calcula la zona de cada jugador a cada `player:move` vàlid i en fer `room:enter`, i emet **només quan canvia**. Sempre surt primer de l'antiga i després entra a la nova.

| Esdeveniment | Dir. | Payload | Efecte |
|---|---|---|---|
| `zone:entered` | S→C | `{ zoneId, groupId, type, name, members: string[] }` | Al jugador que entra. `members` = ids que ja hi eren **al mateix grup** (a l'intercom, inclou els de l'altre intercom) |
| `zone:left` | S→C | `{ zoneId }` | Al jugador que surt |
| `zone:member-joined` | S→C | `{ zoneId, groupId, id }` | Als que ja hi eren al grup; `zoneId` = punt on ha entrat |
| `zone:member-left` | S→C | `{ zoneId, id }` | Als que es queden al grup |
| `intercom:state` | S→C | `{ members: string[] }` | A **tota la nau** cada cop que algú entra o surt d'un intercom (també en desconnectar-se). `members` = ids als intercoms; `[]` = intercom apagat. Fa parpadejar en verd els botons d'intercom |

### 3.5 Estat dels mitjans

| Esdeveniment | Dir. | Payload | Efecte |
|---|---|---|---|
| `media:state` | C→S | `{ audio: boolean, video: boolean }` | Actualitza `player.media`. Si no canvia res o el payload és invàlid, s'ignora |
| `media:state-changed` | S→C | `{ id, audio, video }` | Difusió a la resta de la nau (icones de micro/càmera mutejats) |

### 3.6 Partida (específic d'Alerta Roja)

**Regles de la partida** (`backend/src/state/gameLoop.js`, tot al servidor):

- El bucle fa un *tick* cada **1 s** i difon `server:shipState`.
- **Victòria:** aguantar `SURVIVAL_TIME_SEC` = **300 s** (5 min). **Derrota:** la **integritat** de la nau (100 → 0) arriba a 0.
- La primera avaria salta als 10 s; després, una cada 15–25 s. Mai hi ha més de **jugadors − 1** avaries alhora (mínim 1) ni dues a la mateixa sala.
- Durant la partida el servidor recull **estadístiques en memòria** (`room.stats`): temps connectat i temps d'operador de cada jugador, lectures del manual, cada avaria (creació, resolució i qui la resol) i cada intent de reparació.
- La integritat només baixa si hi ha avaries actives; el drenatge creix amb el nombre d'avaries i amb el temps que porten sense reparar.
- Cada avaria té una mecànica (`mecanica`) amb una solució **aleatòria** generada pel servidor. La solució només la coneix el servidor i el **manual** (veure sota); el panell de la sala mai la porta.

| Esdeveniment | Dir. | Payload | Efecte |
|---|---|---|---|
| `server:shipState` | S→C | `ShipState` | Estat de la nau per al HUD. Cada segon, i immediatament quan canvia alguna cosa (avaria nova o reparada, operador, intercanvi). També dins l'*ack* de `room:enter` |
| `server:breakdown` | S→C | `{ averia: { id, zoneId, nombre, tipo, createdAt } }` | Salta una avaria: sona l'alarma i el HUD l'afegeix. La sala es posa vermella (bus `failure:alarm`) |
| `server:breakdownResolved` | S→C | `{ zoneId, nombre }` | Avaria reparada: la sala torna a la normalitat (bus `failure:cleared`) |
| `server:gameOver` | S→C | `{ status: "won" \| "lost", reason: "survived" \| "ship_destroyed", timeRemaining, integrity, stats: GameStats }` | **Fi de partida**, a tota la nau (després d'un últim `server:shipState`). El bucle s'atura. És l'esdeveniment que escolta el client (`NaveView`, `MissionHud`, `sonido`). Després el servidor desa `stats` a PostgreSQL (§3.8) |
| `game:ended` | S→C | el mateix payload que `server:gameOver` | **Àlies antic**: s'emet igualment «per compatibilitat», però el client ja no l'escolta. A esborrar |

#### Reparació (panell de la sala)

| Esdeveniment | Dir. | Payload | Resposta / Efecte |
|---|---|---|---|
| `client:requestPanel` | C→S | `{}` | **És el camí que fa servir el panell real.** `NaveView.vue` l'envia en prémer **E** (en qualsevol punt de la sala averiada) o en clicar el botó «Reparar». Demana el panell de l'avaria de la sala on és; respon amb `server:panelData` (si no hi ha avaria, no respon) |
| `client:consoleOpen` | C→S | `{ consoleId }` | Phaser detecta que el jugador és a prop d'una consola i en prem **E**; `PlazaCanvas.vue` ho envia. El servidor comprova que és a la sala de la consola **i** que hi ha una avaria activa; si no, ignora. Respon amb `server:panelData` **amb un payload de prova** (vegeu sota) |
| `server:panelData` | S→C | de `client:requestPanel`: `{ id, zoneId, sala, titulo, mecanica, descripcion, config, lockedForUser: false, lockReason: null }` | Dades del panell (només per a qui és a la sala). `config` és la part **pública** de la mecànica (colors, opcions, controls…), mai la solució |
| `client:repairAttempt` | C→S | `{ respuesta }` (forma segons `mecanica`, veure sota) | ack `{ ok, message }`. Valida contra la avaria de **la sala on és el jugador**. Si és correcta: treu l'avaria, difon `server:shipState` + `server:breakdownResolved` |

> ⚠️ `client:consoleOpen` respon amb un `server:panelData` **diferent** (`{ consoleId, zoneId, failureId, nombre, tipo, createdAt, wires }`, amb uns cables fixos de prova i **sense `mecanica`**). És un `TODO` de `handlers/consolas.js`. Com que en prémer **E** a prop d'una consola s'envien **tots dos** esdeveniments, el client rep dos `server:panelData` i es queda amb l'últim: si el de prova arriba el darrer, el panell no es pinta bé. Veure §8.

Forma de `respuesta` segons `mecanica`:

| `mecanica` | `respuesta` |
|---|---|
| `cables` | `{ [color]: color }` (connexions fetes) |
| `codigo-numerico` | `string` amb el PIN |
| `secuencia-botones` | `string[]` en ordre |
| `interruptores` | `{ [nom]: boolean }` |
| `sliders` | `{ [idControl]: number }` (tolerància ±3 per defecte) |
| `diales` | `number[]` (graus; múltiples de 90) |
| `patron` | `number[]` (índexs de cel·la 0–8, en qualsevol ordre) |
| `simbolos` | `string[]` en ordre |

#### Manual i operador

El **manual** és el registre de totes les avaries amb la seva solució (`manualLog`). Només **un jugador alhora** pot tenir-lo obert: l'**operador**. Els altres han de demanar-li la informació per veu (intercom o vídeo) o demanar-li el relleu.

| Esdeveniment | Dir. | Payload | Resposta / Efecte |
|---|---|---|---|
| `client:readManual` | C→S | `{}` | ack `{ ok: true, log: ManualEntry[] }` i el jugador passa a ser l'operador (es difon `server:shipState`). Si ja hi ha un altre operador: `{ ok: false, message: "La consola ya está siendo usada." }` |
| `server:manualUpdate` | S→C | `ManualEntry[]` | **Només a l'operador**, cada cop que salta o es repara una avaria. `ManualEntry = { id, sala, titulo, instrucciones, resolved, timestamp }` |
| `operator:release` | C→S | `{}` | L'operador allibera el manual. Es difon `server:shipState` |
| `operator:request-swap` | C→S | `{}` | ack `{ ok: true }`. Demana el relleu a l'operador actual (es publica a `shipState.swapRequest`). Si no hi ha operador, o ja ho ets, no passa res |
| `operator:answer-swap` | C→S | `{ accept: boolean }` | Només l'operador actual. Si accepta, el sol·licitant passa a ser operador |
| `client:forceOpenManual` | S→C | `{}` | Al nou operador després d'un relleu acceptat: el client obre el manual |

#### Ajuda entre tripulants

| Esdeveniment | Dir. | Payload | Efecte |
|---|---|---|---|
| `crew:help-request` | C→S | `{ to, fromName?, zoneId? }` | Reenvia l'avís a `to` |
| `server:helpRequested` | S→C | `{ fromId, fromName, zoneId }` | Al destinatari: «X et demana ajuda a <sala>» |

> ⚠️ `crew:help-request` **no valida** que `to` sigui de la mateixa nau: qualsevol `socket.id` el rep. Veure §8.

### 3.7 REST

| Mètode | Ruta | Resposta |
|---|---|---|
| `GET` | `/api/estado` | `{ "ok": true }`. Comprovació de salut |
| `GET` | `/api/stats/resumen` | `{ total_partidas, porcentaje_victorias, duracion_media_seg }` |
| `GET` | `/api/stats/averias-frecuentes` | `[{ template_id, mecanica, veces, tiempo_medio_resolucion_seg }]` (màx. 10; només avaries resoltes) |
| `GET` | `/api/stats/ranking-jugadores` | `[{ player_name, partidas_jugadas, lecturas_manual_totales, tiempo_operador_total_seg }]` (màx. 10, ordenat per partides jugades) |

Les tres rutes `/api/stats/*` responen `500 { "error": "DB_ERROR" }` si la base de dades no és disponible.

### 3.8 Persistència (PostgreSQL)

Quan acaba una partida, `startRoomLoop` crida `guardarPartida(stats)` (`backend/src/db/statsRepository.js`), que insereix en **una transacció** a les taules `partidas`, `jugadores_partida`, `averias` i `intentos_reparacion` (esquema a `backend/src/db/schema.sql`, diagrama a [`arquitectura/estadisticas-er.png`](arquitectura/estadisticas-er.png)). Al arrencar, `initDb()` crea les taules si no existeixen i reintenta fins a 10 vegades (cada 2 s) mentre la base de dades no respon. **Si la BD falla, la partida no es veu afectada**: només es registra l'error per consola i les estadístiques d'aquella partida es perden.

Només es desa el resum final. Les naus, els jugadors i la partida en curs continuen vivint **només en memòria**.

---

## 4. Senyalització WebRTC

Socket.IO només **transporta** la senyalització; el vídeo i l'àudio viatgen *peer-to-peer* (o via TURN). El client usa `simple-peer` (`services/webrtc.js`).

### 4.1 Topologia i grups de trucada

- **Malla (*mesh*)**: cada membre del grup té una connexió amb tots els altres. El límit pràctic és el de la nau (màxim 5 jugadors al mapa actual); **no hi ha cap límit explícit de grup** al servidor.
- **Grup de trucada** = els membres d'un mateix `groupId` (una sala, o tots els intercoms junts; veure §3.4).
- **Prioritat:** **intercom > sala > proximitat**. Qui és en una zona fa servir el `groupId` de la zona i surt de qualsevol trucada de proximitat.
- **Proximitat (passadissos):** als jugadors sense `groupId` el servidor els agrupa pels que són a menys de `RADIO_PROXIMIDAD` = **80 px** entre ells (cadena: si A és a prop de B i B de C, tots tres són al mateix grup) i els assigna un `callId` comú. Es recalcula com a molt cada 300 ms (`backend/src/state/llamadas.js`). **Estat actual:** el servidor ho calcula i ho usa per **autoritzar** la senyalització, però **no avisa els clients** (no hi ha `call:started`), de manera que als passadissos encara no s'obre vídeo. Veure §7 i §8.
- **Qui inicia?** Per evitar *glare* (dues ofertes creuades), **sempre ofereix qui acaba d'entrar** al grup: en rebre `zone:entered` amb `members`, crea una oferta per a cada `id` de `members`. Els que ja hi eren només esperen `rtc:offer`.

### 4.2 Esdeveniments

| Esdeveniment | Dir. | Payload C→S | Payload S→C | Notes |
|---|---|---|---|---|
| `rtc:offer` | C→S→C | `{ to, sdp }` | `{ from, sdp }` | `sdp` = dades de senyalització de `simple-peer` |
| `rtc:answer` | C→S→C | `{ to, sdp }` | `{ from, sdp }` | |
| `rtc:ice-candidate` | C→S→C | `{ to, candidate }` | `{ from, candidate }` | |
| `rtc:hangup` | C→S→C | `{ to }` | `{ from }` | Tancament explícit d'una connexió amb un peer |
| `rtc:error` | S→C | — | `{ code, to?, message }` | `INVALID_PAYLOAD` o `PEER_NOT_ALLOWED` |

**Àlies antics** (compatibilitat, a esborrar): el servidor també escolta `webrtc:offer`, `webrtc:answer`, `webrtc:ice` i `rtc:ice`, i **reenvia cada missatge amb els dos noms** (`rtc:*` i `webrtc:*`). El client només escolta `rtc:*`.

**El servidor només fa de repetidor**, però abans de reenviar comprova que:

1. L'emissor i el destinatari són a la mateixa nau i el destinatari existeix.
2. Si algun dels dos té grup (`groupId ?? callId`), han de ser **el mateix**.

Si no, respon `rtc:error` amb `PEER_NOT_ALLOWED` i no reenvia res. El servidor **no inspecciona ni emmagatzema** l'SDP.

### 4.3 Servidors ICE (STUN/TURN)

- Es lliuren al client dins l'*ack* de `room:enter` (`iceServers`), no pas codificats al front.
- STUN públic de Google + **TURN propi (coturn)** del `docker-compose`, amb credencials **temporals** generades pel servidor (mode `use-auth-secret`: usuari = `<caducitat>:<socketId>`, contrasenya = HMAC-SHA1 del secret, caducitat d'1 h). Si no hi ha `TURN_HOST` i `TURN_SECRET`, només es dona l'STUN.

### 4.4 Cicle de vida d'una trucada

```mermaid
sequenceDiagram
    autonumber
    participant A as Client A (ja a la sala)
    participant S as Servidor Socket.IO
    participant B as Client B (entra a la sala)

    B->>S: player:move (entra al rectangle de la sala)
    S-->>B: zone:entered { zoneId, groupId, members:[A] }
    S-->>A: zone:member-joined { zoneId, groupId, id:B }
    Note over B: getUserMedia() + connexió amb iceServers
    B->>S: rtc:offer { to:A, sdp }
    S->>A: rtc:offer { from:B, sdp }
    A->>S: rtc:answer { to:B, sdp }
    S->>B: rtc:answer { from:A, sdp }
    B->>S: rtc:ice-candidate { to:A, candidate }
    S->>A: rtc:ice-candidate { from:B, candidate }
    A->>S: rtc:ice-candidate { to:B, candidate }
    S->>B: rtc:ice-candidate { from:A, candidate }
    Note over A,B: Connexió P2P establerta (vídeo + àudio)
    B->>S: player:move (surt de la sala)
    S-->>B: zone:left { zoneId }
    S-->>A: zone:member-left { zoneId, id:B }
    Note over A,B: Tots dos tanquen la connexió
```

### 4.5 Regles de tancament

Un client tanca la connexió amb un peer (i elimina el seu `<video>`) quan:

- rep `zone:member-left` d'aquell peer, o `zone:left` (les tanca totes);
- rep `room:player-left` d'aquell peer (desconnexió brusca);
- rep `rtc:hangup` d'aquell peer;
- la connexió falla o es tanca.

Si el client **local** surt de la zona, envia `rtc:hangup` a cadascun dels peers abans de tancar.

#### Canvi net de trucada (sala ↔ intercom ↔ passadís)

1. El servidor emet sempre **primer** `zone:left` (o `zone:member-left` als que es queden) i **després** `zone:entered`. Mai hi ha un jugador a dos grups alhora.
2. El client, en rebre `zone:left` o un `zone:entered` d'un altre grup, **tanca totes les connexions antigues** abans d'obrir les noves.
3. Si arriben dos canvis seguits mentre el client espera la càmera, només s'obren les connexions del **darrer** grup.
4. El client **ignora** les `rtc:offer` que arriben quan ja no és a cap grup, i el servidor rebutja (`PEER_NOT_ALLOWED`) la senyalització entre jugadors de grups diferents. Així no queden connexions «fantasma».
5. En entrar en una zona, el servidor treu el jugador de la seva trucada de proximitat.

---

## 5. Cicle de vida de la connexió

1. `connect` → el client **no** és encara a cap nau. Només pot emetre `user:hello` i `lobby:*`.
2. `user:hello` (a cada connexió) → el servidor el registra i difon `lobby:users-updated`.
3. `lobby:create-room` / `lobby:join-room` → entra a una nau a l'Hangar; `lobby:ready` per marcar-se a punt.
4. `lobby:start-game` (el capità) → `game:started` → tothom navega a `/nave/:roomId` i veu el vídeo d'introducció (`intro:*`).
5. `room:enter` → ack amb l'estat; la resta rep `room:player-joined`.
6. Joc: `player:move` / `players:positions`, `zone:*`, `rtc:*`, `media:*`, `server:*`, `client:*`, `operator:*`.
7. `server:gameOver` → el bucle s'atura, es desen les estadístiques i el client mostra el modal de fi de partida (`GameOverModal`). «Sortir» porta a `/summary`.
8. `disconnect` (o `lobby:leave-room`) → el servidor treu el jugador de la zona i de la trucada, el treu de la nau i emet `room:player-left`, `zone:member-left` / `intercom:state` i les actualitzacions de lobby.

**No hi ha reconnexió** a una partida en curs: un socket nou és un jugador nou.

---

## 6. Seguretat i robustesa

- **Validar al servidor:** tipus, longituds i existència de `roomId`, `to`, `consoleId`. Un payload invàlid s'ignora o respon amb error.
- **Mai confiar en `from`:** el servidor posa `from`/`id` amb el `socket.id` real.
- **Qui pot veure què:** el panell només el rep qui és a la sala de l'avaria; el manual només l'operador; la solució no surt mai del servidor en `server:shipState`, `server:breakdown` ni `server:panelData`.
- **Rate limiting:** només existeix a `lobby:create-room` (1 cada 5 s). Moviment, mitjans i RTC **no** en tenen (veure §8).
- Els noms es renderitzen sempre com a **text pla** (mai `v-html`).

---

## 7. Esdeveniments que NO estan implementats

Van sortir a versions anteriors (v1–v3) com a proposta i **no existeixen** al codi. No els feu servir.

| Esdeveniment | Què havia de fer | Estat |
|---|---|---|
| `chat:send` / `chat:message` | Xat de nau/zona/proximitat | Descartat: es parla per vídeo i intercom. (`stores/chat.js` existeix al client però no escolta res del servidor) |
| `object:interact` / `object:state` | Interacció genèrica amb objectes | Substituït per `client:consoleOpen` i el panell de reparació |
| `player:update` / `player:updated` | Canviar nom o avatar dins la nau | No fet |
| `proximity:update` | Llista de jugadors a prop | No fet; la proximitat es resol al servidor (§4.1) |
| `call:started` / `call:ended` | Avisar els clients d'una trucada (sala, intercom o proximitat) | **No s'emeten.** El client ja els escolta (`services/webrtc.js`), de manera que és el que falta per tenir vídeo als passadissos |
| `session:resume` | Reconnexió en 30 s | No fet |
| `game:over`, `manual:open/data`, `repair:attempt/result`, `panel:data`, `console:open` | Noms provisionals de la §3.7 de v3 | Els noms reals són `server:gameOver`, `client:readManual`, `server:manualUpdate`, `client:repairAttempt` (amb ack), `server:panelData`, `client:consoleOpen` |
| `GET /api/leaderboard` i SQLite | Rànquing i estadístiques | **Substituïts** per PostgreSQL i `GET /api/stats/*` (§3.7 i §3.8) |
| Pantalla `/informe` (`InformeView.vue`) | Informe de misió | **No feta**: és una còpia de la vista d'entrada i el router encara la té registrada. L'informe real és `/summary` (`SummaryView.vue`, veure §8) |
| `server:zoneEnter`, `server:zoneLeave`, `server:callStart`, `server:callEnd` | Noms antics de zona i trucada | **El servidor no els emet mai.** El client encara els escolta (`ZonaFeedback.vue`, `services/webrtc.js`) en paral·lel als nous `zone:*`: codi mort a esborrar |
| `game:restart-request` (C→S) | El botó «Repetir» del modal de fi de partida el desa | **El servidor no l'escolta** |
| `game:reset-to-lobby` (S→C) | `NaveView` l'escolta per tornar al hangar | **El servidor no l'emet mai** |
| `rtc:leave` | El client l'emet a `VideoPanel.vue` | El servidor no l'escolta; no fa res |

---

## 8. Deute tècnic i incoherències conegudes

1. **«Repetir» i `game:reset-to-lobby` no funcionen:** el botó emet `game:restart-request`, que el servidor ignora, i no es torna al hangar (§7). Per ara només va el botó «Sortir».
2. **`/summary` és mig fet:** les estadístiques globals sí vénen de la BD (`/api/stats/*`), però l'**MVP és inventat** (`SummaryView.vue` tria un tripulant a l'atzar amb un nombre aleatori d'avaries). No usa les `stats` del `server:gameOver`. A més, la ruta no té *guard* (es pot obrir sense nom) i `NaveView` hi navega amb `router.push('/summary')`.
3. **Dades fixes al client:** `GameOverModal.vue` suposa 300 s de partida (`'05:00'`), no llegeix la durada real de `stats.duracionSeg`.
4. **Durada de la partida:** el bucle del servidor usa **300 s** (`SURVIVAL_TIME_SEC`), però `game:started` envia `endsAt` amb **10 min** (`MISSION_DURATION_MS` a `state/rooms.js`) i `ship.oxygen: 100`. El HUD s'ha de guiar per `server:shipState.timeRemaining` i `integrity`.
5. **Dos formats d'*ack*** (§1.1). Unificar quan hi hagi temps.
6. **Doble petició de panell en prémer E** (§3.6): `client:requestPanel` (real) i `client:consoleOpen` (cables de prova fixos) s'envien alhora i el client es queda amb l'últim `server:panelData`. Solució: que `client:consoleOpen` respongui amb el payload de `buildPanelPayload`, o treure'l i deixar només `client:requestPanel`. A més, `NaveView.vue` escolta el missatge del bus `interact:console`, que ningú emet (Phaser emet `console:interact`).
7. **`crew:help-request` sense validar** que el destinatari sigui de la mateixa nau.
8. **Proximitat sense avís al client** (§4.1 i §7).
9. **Dues còpies del mapa**: Tiled al frontend (`frontend/public/assets/maps/nave.json`, que es **genera** amb els scripts de `frontend/scripts/mapa/`) i versió reduïda al servidor (`backend/src/maps/nave.json`). Després de regenerar el mapa cal executar `node backend/scripts/exportar-zonas.mjs`. Les **portes** (objectes `door` de Tiled, `game/Puertas.js`) només existeixen al client: s'obren per proximitat i el servidor no en sap res. Un mapa únic (`shared/`) seria millor.
10. **`lobby:users-updated` va a tots els sockets**, no només al canal `lobby`.
11. **`CORS_ORIGIN`** el defineix el `docker-compose` però el servidor Socket.IO no l'aplica (no es configura `cors`). Funciona perquè client i servidor comparteixen origen via nginx / proxy de Vite.
12. **Àlies `webrtc:*`** i duplicació de missatges RTC (§4.2).
13. **Sense límit de mida de grup** (`CALL_FULL` mai no s'emet).
14. **Doble `server:gameOver` / `game:ended`** (§3.6) i el *fallback* que `handlers/room.js` fa a `client:requestPanel` quan l'avaria no té `mecanica`.

---

## 9. Registre de canvis

| Versió | Data | Canvis |
|---|---|---|
| **v5** | 2026-12-10 | Revisat després de `feature/124-gameover-estadisticas` i de les portes: `server:gameOver` amb `stats` (i `game:ended` com a àlies), estadístiques en memòria, persistència a PostgreSQL (§3.8), `GET /api/stats/*`, vista `/summary`. `game:restart-request` i `game:reset-to-lobby` anotats com a no implementats. Portes només al client |
| v4 | 2026-12-09 | Revisió completa contra el codi. Afegits `intro:*`, `room:player-zone`, tota la partida (`server:*`, `client:*`, `operator:*`, `crew:*`, `game:ended`) amb les regles de joc, la forma de `respuesta` per mecànica i `GET /api/estado`. Corregit l'ack de `room:enter` (`shipState`, sense `limits`). Eliminats com a «no implementats» el xat, `object:*`, `player:update`, `proximity:update`, `call:*`, la BD i el rànquing (§7). Afegit deute tècnic (§8) |
| v3.2 | 2026-12-01 | Nou `intercom:state` (§3.4) |
| v3.1 | 2026-12-01 | Zona distribuïda dels intercoms amb `groupId`. Prioritat intercom > sala > proximitat i canvi net de trucada |
| v3 | 2026-12-01 | `room:enter` amb *ack* i eliminat `room:state`. Sales i intercomunicadors del mapa |
| v2 | 2026-11-27 | Noms unificats amb el bus. `user:hello` i lobby real, `players:positions`, 10 Hz, partida d'Alerta Roja |
| v1 | 2026-11-24 | Primera versió (kick-off) |