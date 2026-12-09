# Alerta Roja · Protocol de comunicació (v3)
 
> Estat: **v3 – ajustat al codi actual**; noms d'esdeveniments unificats amb `doc/arquitectura/bus-vue-phaser.md` i `doc/ux/README.md`. Els esdeveniments de la §3.0 ja estan implementats al backend; la resta són el contracte per implementar.
> Abast: esdeveniments de Socket.IO (registre → lobby → sala → moviment → zones → xat → interacció → partida) i senyalització de WebRTC.
> Els noms d'esdeveniments i els *payloads* són el contracte entre client (Vue/Phaser) i servidor (Node). **Qualsevol canvi s'ha d'acordar i reflectir en aquest fitxer abans d'implementar-lo.**
 
---
 
## 1. Convencions
 
| Tema | Decisió |
|---|---|
| Llibreria | Socket.IO v4, espai de noms per defecte (`/`) |
| Format d'esdeveniments | `domini:acció` en minúscules i amb guions (`player:move`, `rtc:ice-candidate`) |
| Payloads | Objectes JSON. Mai valors solts. |
| Identificador de jugador | `id = socket.id` (efímer). Per a la reconnexió (stretch goal) s'afegirà un `sessionToken`. |
| Sales | Cada sala és una *room* de Socket.IO amb nom `room:<roomId>`. Les zones, `zone:<roomId>:<zoneId>`. |
| Coordenades | Píxels del món de Phaser (origen a dalt a l'esquerra). Enters. |
| Direcció (`dir`) | `"up" \| "down" \| "left" \| "right"` |
| Temps | `ts` = `Date.now()` del servidor (ms). |
| Autoritat | **El servidor és l'autoritat** sobre qui és a quina sala, zona i trucada. El client és autoritari només sobre la seva posició, però el servidor la valida. |
| Peticions amb resposta | S'usa *acknowledgement* de Socket.IO (`socket.emit(ev, payload, cb)`). |
| Esdeveniments d'alta freqüència | `player:move` s'envia amb `socket.volatile.emit` (es pot perdre sense problema). |
 
### 1.1 Format d'*ack*
 
```jsonc
// èxit
{ "ok": true,  "data": { /* depèn de l'esdeveniment */ } }
// error
{ "ok": false, "error": { "code": "ROOM_FULL", "message": "La sala està plena" } }
```
 
### 1.2 Codis d'error
 
| Codi | Significat |
|---|---|
| `INVALID_PAYLOAD` | Falten camps o tenen un tipus/valor no vàlid |
| `ROOM_NOT_FOUND` | La sala no existeix |
| `ROOM_FULL` | Sala amb `maxPlayers` assolit |
| `NAME_TAKEN` | Ja hi ha algú amb aquest nom a la sala |
| `NOT_IN_ROOM` | L'esdeveniment requereix ser dins d'una nau (`lobby:create-room` o `lobby:join-room`) |
| `NOT_IN_ZONE` | Es demana una acció de zona però el jugador no hi és |
| `RATE_LIMITED` | Massa missatges en poc temps |
| `PEER_NOT_ALLOWED` | Senyalització RTC cap a un jugador que no és al mateix grup de trucada |
| `CALL_FULL` | El grup de trucada ha arribat al màxim (`maxCallSize`) |
| `MAP_NOT_FOUND` | El `mapId` demanat no existeix |
| `ROOM_NAME_TAKEN` | Ja hi ha una nau amb aquest nom |
| `TOO_MANY_ROOMS` | S'ha arribat al màxim de naus creades |
| `ROOM_IN_MISSION` | La nau ja ha enlairat i no admet més jugadors |
| `ALREADY_IN_ROOM` | El jugador ja és dins d'una altra nau |
| `NOT_CAPTAIN` | Només el capità pot fer aquesta acció |
| `NOT_ENOUGH_PLAYERS` | Calen com a mínim 2 tripulants per enlairar |
| `NOT_EVERYONE_READY` | Encara no tots els tripulants són a punt |
 
---
 
## 2. Tipus de dades compartits
 
```ts
type Dir = "up" | "down" | "left" | "right";
 
interface Player {
  id: string;            // socket.id
  name: string;          // 2–20 caràcters
  avatarId: string;      // clau de l'sprite (p. ex. "avatar-03")
  x: number; y: number;  // posició en píxels
  dir: Dir;
  anim: "idle" | "walk";
  zoneId: string | null; // zona actual (o null)
  media: { audio: boolean; video: boolean };
}
 
interface LobbyUser { id: string; name: string; color: string }   // color = "#rrggbb"
 
interface LobbyPlayer { id: string; name: string; color: string; ready: boolean }
 
// Tal com el construeix `summarize()` a backend/src/state/rooms.js
interface RoomSummary {
  id: string;
  name: string;
  mapId: string;
  maxPlayers: number;
  capitanId: string | null;
  enMision: boolean;       // true des que el capità enlaira
  jugadores: LobbyPlayer[]; // (nom en castellà al codi actual)
}
 
interface WorldObject {
  id: string;            // identificador a l'arxiu del mapa
  type: string;          // "door" | "board" | "npc" | ... (segons la temàtica)
  state: Record<string, unknown>; // estat lliure per objecte
}
 
interface IceServer { urls: string | string[]; username?: string; credential?: string }
```
 
---
 
## 3. Esdeveniments de Socket.IO
 
Llegenda: **C→S** client al servidor · **S→C** servidor al client · **Sprint** és una proposta; l'equip la pot reajustar.
 
### 3.0 Registre i lobby (implementat al backend)
 
Són els esdeveniments de l'Entrada i l'Hangar. Les peticions amb resposta segueixen el format d'*ack* de la §1.1.
 
| Esdeveniment | Dir. | Payload | Resposta / Efecte | Sprint |
|---|---|---|---|---|
| `user:hello` | C→S | `{ name, avatar }` | Sense ack. `name` 2–16 caràcters (després de `trim`); `avatar` = color `#rrggbb`. Registra l'usuari i el servidor difon `lobby:users-updated`. **El client l'ha de tornar a enviar a cada `connect`**, també en reconnectar | S1 |
| `lobby:users-updated` | S→C | `{ users: LobbyUser[] }` | Llista d'usuaris connectats | S1 |
| `lobby:list-rooms` | C→S | `{}` | ack `data: { rooms: RoomSummary[] }` | S1 |
| `lobby:rooms-updated` | S→C | `{ rooms: RoomSummary[] }` | Difusió als que són al lobby quan canvia una nau | S1 |
| `lobby:create-room` | C→S | `{ name, mapId, maxPlayers? }` | ack `data: { room: RoomSummary }`. `name` 3–30 caràcters. Qui la crea hi entra i en passa a ser el capità. Errors: `INVALID_PAYLOAD`, `ALREADY_IN_ROOM`, `MAP_NOT_FOUND`, `ROOM_NAME_TAKEN`, `TOO_MANY_ROOMS`, `RATE_LIMITED` (1 creació cada 5 s) | S1 |
| `lobby:join-room` | C→S | `{ roomId }` | ack `data: { room: RoomSummary }`. Errors: `ROOM_NOT_FOUND`, `ROOM_IN_MISSION`, `ROOM_FULL`, `ALREADY_IN_ROOM` | S1 |
| `lobby:leave-room` | C→S | `{}` | ack `{ ok: true }` | S1 |
| `lobby:ready` | C→S | `{ ready: boolean }` | Sense ack. Es marca llest / no llest i es difon `lobby:rooms-updated` | S1 |
| `lobby:start-game` | C→S | `{}` | ack `{ ok: true }`. Errors: `NOT_IN_ROOM`, `NOT_CAPTAIN`, `NOT_ENOUGH_PLAYERS`, `NOT_EVERYONE_READY` | S1 |
| `game:started` | S→C | `{ roomId, endsAt, serverTime, ship: { oxygen } }` | A tots els de la nau quan el capità enlaira. `endsAt` = fi de la missió (ms, hora del servidor); `serverTime` = hora del servidor en enviar-ho (el client calcula `serverTime - Date.now()` per corregir la diferència de rellotges); `ship.oxygen` = oxigen inicial. El client ho desa al `useGameStore` i navega a `/nave/:roomId` | S1 |
 
**Notes**
 
- Una nau sense jugadors que no sigui permanent s'esborra; una de nova que ningú ocupa s'esborra al cap d'1 minut.
- Pendent: `lobby:users-updated` s'envia ara a tots els sockets; hauria d'anar només al canal `lobby`.
### 3.1 Sala (ja dins la nau)
 
| Esdeveniment | Dir. | Payload | Resposta / Efecte | Sprint |
|---|---|---|---|---|
| `room:enter` | C→S | `{ x?, y? }` (posició inicial, opcional) | ack `data: { self: Player, players: Player[], iceServers }`. `players` = només els que **ja són a la nau** (amb posició). Els altres reben `room:player-joined`. Errors: `NOT_IN_ROOM`. Pendent d'afegir a l'ack: `objects`, `mapId`, `maxCallSize` | S1 |
| `room:player-joined` | S→C | `{ player: Player }` | Difusió a la resta de la sala | S1 |
| `room:player-left` | S→C | `{ id }` | Difusió a la resta de la sala. En desconnexió també s'emet. | S1 |
| `player:update` | C→S | `{ name?, avatarId? , media?: {audio, video} }` | ack amb el `Player` actualitzat | S2 |
| `player:updated` | S→C | `{ id, name?, avatarId?, media? }` | Difusió a la sala | S2 |
 
**Notes**
 
- Entrar a una nau passa en dos temps: a l'Hangar (`lobby:join-room`, §3.0) i, un cop iniciada la partida, a la vista de la nau (`room:enter`). Sortir de la nau és `lobby:leave-room`.
- El client ha de registrar els listeners de `room:player-joined`, `room:player-left` i `players:positions` **abans** d'emetre `room:enter`, perquè a partir d'aquell moment ja els pot rebre.
- `limits` = `{ maxCallSize: 6, chatMaxLength: 280, moveRateHz: 10 }`, perquè client i servidor comparteixin les constants.
### 3.2 Moviment
 
| Esdeveniment | Dir. | Payload | Efecte | Sprint |
|---|---|---|---|---|
| `player:move` | C→S (volàtil) | `{ x, y, dir, anim }` | El servidor valida i actualitza l'estat | S1 |
| `players:positions` | S→C | `{ positions: { id, x, y, dir, anim }[], ts }` | Difusió **en lot** a la sala cada 100 ms (10 Hz) si hi ha hagut moviment. Inclou tots els jugadors amb posició, també el receptor: el client ha d'ignorar el seu propi `id`. Es dona com a `volatile` | S1 |
 
**Regles**
 
- El client emet `player:move` com a màxim a **10 Hz** (un cop cada 100 ms) i només si la posició o l'animació han canviat. Cal enviar un últim missatge amb `anim: "idle"` en aturar-se.
- Els clients remots **interpolen** entre posicions rebudes (no es teletransporta l'sprite).
- Validació al servidor: dins dels límits del mapa, velocitat màxima (≈ `speed * Δt * 1.5`), no travessar col·lisions fixes si es té el mapa carregat. Si és invàlid, el servidor ignora el missatge i envia `player:correct`.
| Esdeveniment | Dir. | Payload | Efecte | Sprint |
|---|---|---|---|---|
| `player:correct` | S→C | `{ x, y }` | Força la posició del jugador local (anti-trampa / re-sincronització) | S2 |
 
### 3.3 Zones i proximitat
 
Les zones es defineixen a l'arxiu del mapa (`shared/maps/<mapId>.json`), que **llegeixen tant client com servidor**. (Pendent: ara el servidor només té un mapa mínim a `backend/src/maps/nave.json` i el client el de Tiled a `public/assets/maps/`; cal una única font.)
 
```jsonc
{ "id": "meeting-1", "type": "call", "rect": { "x": 320, "y": 160, "w": 192, "h": 128 }, "name": "Sala de reunions" }
```
 
Tipus de zona: `call` (tothom dins és al mateix grup de videotrucada), `chat` (només xat de zona), `info` (només UI, sense comunicació).

El servidor calcula la zona de cada jugador a partir de la seva posició a cada `player:move` vàlid i també en fer `room:enter`, i emet només quan canvia. Si un intercom és dins d'una sala, té prioritat l'intercom.

Cada zona pertany a un **grup** (`groupId`): una sala és el seu propi grup (`groupId` = `zoneId`) i tots els intercoms tenen `groupId: "intercom"`. El grup és el que decideix qui parla amb qui: cada grup és una *room* de Socket.IO `zone:<roomId>:<groupId>`, `members` són els jugadors del mateix grup i el servidor de senyalització WebRTC (§4.2) compara `groupId`. El `zoneId` es manté per saber a quin punt concret és el jugador (HUD).

```text
Pont                      Comunicacions
[intercom-puente] ─┐   ┌─ [intercom-comunicaciones]
                   └───┴─► grup "intercom"  →  canal zone:<roomId>:intercom
```

| Esdeveniment | Dir. | Payload | Efecte | Sprint |
|---|---|---|---|---|
| `zone:entered` | S→C | `{ zoneId, groupId, type, name, members: string[] }` | Al jugador que entra; `members` = ids que ja hi eren **al mateix grup** (en un intercom, inclou els dels altres intercoms) | S2 |
| `zone:left` | S→C | `{ zoneId }` | Al jugador que surt | S2 |
| `zone:member-joined` | S→C | `{ zoneId, groupId, id }` | Als que ja hi eren al grup; `zoneId` = punt on ha entrat | S2 |
| `zone:member-left` | S→C | `{ zoneId, id }` | Als que es queden al grup | S2 |
| `intercom:state` | S→C | `{ members: string[] }` | A **tota la nau** cada cop que algú entra o surt d'un intercom (també si es desconnecta), i al jugador que fa `room:enter` (estat actual). `members` = ids dels que són a qualsevol intercom; `[]` = intercom apagat (#91) | S2 |
| `proximity:update` | S→C | `{ near: { id: string, distance: number }[] }` | Només quan canvia el conjunt de jugadors a prop (radi `PROXIMITY_RADIUS`, p. ex. 96 px) | S3 |
 
#### Sales i intercomunicadors (Alerta Roja)
 
Al mapa de Tiled (capa `objetos`) hi ha dos tipus d'objecte que el servidor ha de llegir per saber en quina zona és cada jugador:
 
| Tipus | Propietats | Descripció |
|---|---|---|
| `room` | `nombre` | Sala de la nau. El rectangle (`x`, `y`, `width`, `height`) és la zona. Tothom qui hi és dins forma la trucada de la sala |
| `intercom` | `roomZone` (id de la sala on és), `radio` (px, per defecte 64) | Botó d'intercomunicador. Un jugador hi «és» quan la distància entre la seva posició i el centre de l'objecte (`x + 16`, `y + 16`) és menor que `radio` |
 
Ids actuals: sales `reactor`, `puente`, `soporte-vital`, `motores`, `comunicaciones` i `enfermeria`; intercoms `intercom-puente` (a `puente`) i `intercom-comunicaciones` (a `comunicaciones`).
 
Regles:
 
- Tots els punts d'intercom formen **una sola trucada compartida**, encara que siguin a sales diferents: tots tenen `groupId: "intercom"` (implementat a #89).
- En entrar a un intercom, el servidor treu el jugador de la trucada de la seva sala (`call:ended`) i **després** l'afegeix a la de l'intercom (`call:started`). En sortir-ne fa el contrari. L'ordre és sempre `call:ended` → `call:started`, i el client tanca les connexions antigues abans d'obrir les noves.

Els esdeveniments de zona són el **disparador** de la videotrucada (veure §4). La proximitat (`proximity:update`) és opcional i s'usa per al xat de proximitat o per a trucades per veïnatge.
 
### 3.4 Xat
 
| Esdeveniment | Dir. | Payload | Resposta / Efecte | Sprint |
|---|---|---|---|---|
| `chat:send` | C→S | `{ scope: "room" \| "zone" \| "proximity", text }` | ack `data: { id }` | S2 |
| `chat:message` | S→C | `{ id, scope, from: { id, name }, text, ts }` | Es lliura segons l'`scope` | S2 |
 
- `room` → tota la sala · `zone` → membres de la zona actual (si no és en cap, `NOT_IN_ZONE`) · `proximity` → jugadors a prop (S3).
- El servidor **valida** (1–280 caràcters, `trim`), **escapa/neteja** el text i aplica un límit de **5 missatges / 5 s** per jugador (`RATE_LIMITED`).
- El client mostra el text com a text pla (mai `v-html`).
### 3.5 Interacció amb objectes
 
| Esdeveniment | Dir. | Payload | Resposta / Efecte | Sprint |
|---|---|---|---|---|
| `object:interact` | C→S | `{ objectId, action?: string, data?: object }` | ack `data: { state }`. El servidor comprova que el jugador és a prop (≤ `INTERACT_RADIUS`) | S2 |
| `object:state` | S→C | `{ objectId, state, by: string, ts }` | Difusió a la sala quan l'estat canvia (p. ex. una porta s'obre) | S2 |
 
> L'estat inicial dels objectes viatjarà dins l'*ack* de `room:enter` (pendent). Els tipus d'objecte i les `action` concretes les defineix cada temàtica; aquí només es fixa el sobre.
 
### 3.6 Estat dels mitjans
 
| Esdeveniment | Dir. | Payload | Efecte | Sprint |
|---|---|---|---|---|
| `media:state` | C→S | `{ audio: boolean, video: boolean }` | Actualitza `player.media` | S3 |
| `media:state-changed` | S→C | `{ id, audio, video }` | Difusió a la sala (per mostrar icones de micro/càmera mutejats) | S3 |
 
---
 
### 3.7 Partida (específic d'Alerta Roja)
 
Els esdeveniments `server:*` ja estan implementats (`backend/src/state/gameLoop.js`); la resta, pendents. Els *payloads* marcats «pendent» s'han de definir abans d'implementar-los.
 
| Esdeveniment | Dir. | Payload | Efecte | Sprint |
|---|---|---|---|---|
| `server:shipState` | S→C | `{ status, timeRemaining, integrity, integrityExact, averias: { id, zoneId, nombre, tipo, mecanica, createdAt }[], averiasActivas, operador, swapRequest, ts }` | Estat de la nau per al HUD. Cada segon (tick) i quan canvia alguna cosa; també dins l'*ack* de `room:enter` | S3 |
| `server:breakdown` | S→C | `{ averia: { id, zoneId, nombre, tipo, createdAt } }` | Salta una avaria: el HUD l'afegeix a la llista i sona l'alarma (#107). La sala es posa vermella (bus `failure:alarm`, #106) | S3 |
| `server:breakdownResolved` | S→C | `{ zoneId, nombre }` | Avaria reparada: la sala torna a la normalitat (bus `failure:cleared`) | S3 |
| `console:open` | C→S | `{ consoleId }` | El jugador prem **E** davant una consola; el servidor comprova que és a la sala de l'avaria | S3 |
| `panel:data` | S→C | pendent | Dades del panell de reparació (només per a qui és a la sala) | S3 |
| `manual:open` | C→S | pendent | Demana les pàgines del manual (només al pont) | S3 |
| `manual:data` | S→C | pendent | Contingut del manual per a les avaries actives | S3 |
| `repair:attempt` | C→S | pendent | Intent de reparació | S3 |
| `repair:result` | S→C | pendent | Resultat de l'intent (correcte / incorrecte) | S3 |
| `call:started` | S→C | `{ callId, kind: 'room' \| 'intercom', members: { id, name }[] }` *(proposta, pendent d'acordar)* | El jugador entra a una trucada: la de la seva sala o la de l'intercom | S3 |
| `call:ended` | S→C | `{ callId }` *(proposta, pendent d'acordar)* | El jugador surt d'una trucada. Sempre arriba **abans** del `call:started` següent | S3 |
| `game:over` | S→C | pendent | Fi de partida (victòria o derrota); el client navega a l'informe | S3 |
 
A més, `GET /api/leaderboard` retorna el rànquing (REST, no Socket.IO).
 
---
 
## 4. Senyalització WebRTC
 
Socket.IO només **transporta** la senyalització; el vídeo i l'àudio viatgen *peer-to-peer* (o via TURN).
 
### 4.1 Topologia i grups de trucada
 
- **Malla (*mesh*)**: cada membre del grup té una `RTCPeerConnection` amb tots els altres. Màxim **`maxCallSize` = 6** persones per grup (si no, `CALL_FULL`).
- **Grup de trucada** = els membres d'un mateix `groupId` (una sala, o tots els intercoms junts; veure §3.3). Als **passadissos** (jugadors sense `groupId`), el servidor agrupa per **proximitat** els que són a menys de `RADIO_PROXIMIDAD` = 80 px i els assigna un `callId` comú (`backend/src/state/llamadas.js`, recalculat com a molt cada 300 ms).
- **Prioritat (#90)**: **intercom > sala > proximitat**. Qui és en una zona fa servir el `groupId` de la zona i surt de qualsevol trucada de proximitat; la proximitat només compta als passadissos.
- **Qui inicia?** Per evitar *glare* (dues ofertes creuades), **sempre ofereix qui acaba d'entrar** al grup: en rebre `zone:entered` amb `members`, crea una oferta per a cada `id` de `members`. Els que ja hi eren només esperen `rtc:offer`.
### 4.2 Esdeveniments
 
| Esdeveniment | Dir. | Payload C→S | Payload S→C | Notes |
|---|---|---|---|---|
| `rtc:offer` | C→S→C | `{ to, sdp }` | `{ from, sdp }` | `sdp` = `RTCSessionDescriptionInit` |
| `rtc:answer` | C→S→C | `{ to, sdp }` | `{ from, sdp }` | |
| `rtc:ice-candidate` | C→S→C | `{ to, candidate }` | `{ from, candidate }` | `candidate` = `RTCIceCandidateInit`; es pot enviar `null` per marcar el final |
| `rtc:hangup` | C→S→C | `{ to }` | `{ from }` | Tancament explícit d'una connexió amb un peer |
| `rtc:error` | S→C | — | `{ code, to?, message }` | P. ex. `PEER_NOT_ALLOWED`, `CALL_FULL` |
 
**El servidor només fa de repetidor**, però abans de reenviar comprova que:
 
1. L'emissor i el destinatari són a la mateixa sala.
2. Tots dos són al mateix grup de trucada. El grup de cada jugador és `groupId ?? callId` (primer la zona, després la proximitat); si algun dels dos en té, han de coincidir.

Si no, respon `rtc:error` amb `PEER_NOT_ALLOWED` i no reenvia res. El servidor **no inspecciona ni emmagatzema** l'SDP.
 
### 4.3 Servidors ICE (STUN/TURN)
 
- Es lliuren al client dins l'*ack* de `room:enter` (`iceServers`), no pas codificats al front.
- STUN públic + **TURN propi (coturn)** al `docker-compose`, amb credencials **temporals** generades pel servidor (mode `use-auth-secret`, usuari = `timestamp:id`, caducitat d'1 h).
### 4.4 Cicle de vida d'una trucada
 
```mermaid
sequenceDiagram
    autonumber
    participant A as Client A (ja a la zona)
    participant S as Servidor Socket.IO
    participant B as Client B (entra a la zona)
 
    B->>S: player:move (entra al rect de la zona)
    S-->>B: zone:entered { zoneId, members:[A] }
    S-->>A: zone:member-joined { zoneId, id:B }
    Note over B: getUserMedia() + new RTCPeerConnection(iceServers)
    B->>S: rtc:offer { to:A, sdp }
    S->>A: rtc:offer { from:B, sdp }
    A->>S: rtc:answer { to:B, sdp }
    S->>B: rtc:answer { from:A, sdp }
    B->>S: rtc:ice-candidate { to:A, candidate }
    S->>A: rtc:ice-candidate { from:B, candidate }
    A->>S: rtc:ice-candidate { to:B, candidate }
    S->>B: rtc:ice-candidate { from:A, candidate }
    Note over A,B: Connexió P2P establerta (vídeo + àudio)
    B->>S: player:move (surt de la zona)
    S-->>B: zone:left { zoneId }
    S-->>A: zone:member-left { zoneId, id:B }
    Note over A,B: Tots dos tanquen la RTCPeerConnection
```
 
### 4.5 Regles de tancament
 
Un client tanca la `RTCPeerConnection` amb un peer (i elimina el seu `<video>`) quan:
 
- rep `zone:member-left` d'aquell peer, o `zone:left` (tanca totes);
- rep `room:player-left` d'aquell peer (desconnexió brusca);
- rep `rtc:hangup` d'aquell peer;
- `connectionState` passa a `failed` o `closed`.
Si el client **local** surt de la zona, envia `rtc:hangup` a cadascun dels peers abans de tancar.

#### Canvi net de trucada (#90)

Quan un jugador passa d'un grup a un altre (sala → intercom, intercom → sala, sala → passadís...):

1. El servidor emet sempre **primer** `zone:left` (o `zone:member-left` als que es queden) i **després** `zone:entered`. Mai hi ha un jugador a dos grups alhora.
2. El client, en rebre `zone:left` o un `zone:entered` d'un altre grup, **tanca totes les connexions antigues** (`rtc:hangup` a cada peer) abans d'obrir les noves.
3. Si arriben dos canvis seguits mentre el client espera la càmera, només s'obren les connexions del **darrer** grup (es comprova `groupId` després de l'`await`).
4. El client **ignora** les `rtc:offer` que arriben quan ja no és a cap grup, i el servidor rebutja (`PEER_NOT_ALLOWED`) la senyalització entre jugadors de grups diferents. Així no queden connexions «fantasma» del grup anterior.
5. En entrar en una zona, el servidor treu el jugador de la seva trucada de proximitat (`callId = null`).
 
---
 
## 5. Cicle de vida de la connexió
 
1. `connect` → el client **no** és encara a cap nau. Només pot emetre `user:hello` i `lobby:*`.
2. `user:hello` (a cada connexió) → el servidor el registra.
3. `lobby:create-room` / `lobby:join-room` → entra a una nau a l'Hangar.
4. `game:started` → el client navega a la nau i emet `room:enter`; el servidor respon amb l'*ack* (`self` i `players`) i la resta rep `room:player-joined`.
5. Joc normal: `player:move`, `players:positions`, `chat:*`, `object:*`, zones, RTC…
6. `disconnect` (o `lobby:leave-room`) → el servidor:
   - elimina el jugador de la sala i de la seva zona,
   - emet `room:player-left` i `zone:member-left`,
   - allibera les seves dades.
**Reconnexió (stretch goal, no inclosa a v2):** el servidor entregarà un `sessionToken` a l'*ack* de `room:enter`; en reconnectar, el client emetria `session:resume { token }` i el servidor mantindria el jugador reservat durant 30 s.
 
---
 
## 6. Seguretat i robustesa
 
- **Validar tot al servidor**: tipus, longituds, rangs numèrics i existència de `roomId`, `objectId`, `to`. Un payload invàlid → `INVALID_PAYLOAD` i es descarta.
- **Mai confiar en `from`**: el servidor posa `from`/`id` amb el `socket.id` real; ignora qualsevol valor equivalent que enviï el client.
- **Rate limiting** per esdeveniment (moviment, xat, interacció, RTC).
- **CORS** restringit a l'origen del frontend.
- El text de xat i els noms es renderitzen sempre com a **text pla** (prevenció d'XSS).
---
 
## 7. Integració amb el client (resum)
 
- Un únic mòdul `services/socket.js` crea la connexió i **tradueix els esdeveniments rebuts** en accions dels *stores* de Pinia. L'enunciat n'exigeix com a mínim tres: l'usuari actual (`useUserStore`), la llista d'usuaris presents (`usePlayersStore`) i l'estat de les trucades (`useCallStore`). A més, l'equip hi afegeix `useChatStore` (xat) i `usePresenceStore` (usuaris connectats i llista de naus de l'Hangar). `useWorldStore` (estat dels objectes) és opcional i només si la temàtica el necessita.
- Phaser **no parla directament amb Socket.IO**: emet i escolta a través d'un bus d'esdeveniments / el *store* (detall a `doc/arquitectura/bus-vue-phaser.md`).
- `useCallStore` gestiona les `RTCPeerConnection` i reacciona a `zone:*` i `rtc:*`.
| Esdeveniment rebut | Store que l'escolta |
|---|---|
| *ack* de `room:enter` (`self`), `player:correct` | `user` |
| *ack* de `room:enter` (`players`), `room:player-*`, `players:positions`, `player:updated`, `media:state-changed` | `players` |
| `lobby:users-updated`, `lobby:rooms-updated` | `presence` |
| `zone:*`, `proximity:update`, `rtc:*` | `call` |
| `chat:message` | `chat` |
| `connect` (i reconnexions) | `user` (`socket.js` actualitza l'`id` i reenvia `user:hello`) |
| `object:state` | `world` (opcional) |
 
---
 
## 8. Resum per sprint (proposta)
 
| Sprint | Esdeveniments que han de funcionar |
|---|---|
| **S1 – Entrar i moure's** | `user:hello`, `lobby:*`, `game:started`, `room:enter`, `room:player-joined`, `room:player-left`, `player:move`, `players:positions` |
| **S2 – Trobar-se i interactuar** | `zone:*`, `chat:send`/`chat:message`, `object:interact`/`object:state`, `player:update`/`updated`, `player:correct` |
| **S3 – Videotrucada** | `rtc:offer`, `rtc:answer`, `rtc:ice-candidate`, `rtc:hangup`, `rtc:error`, `media:state`/`state-changed`, `proximity:update` (opcional) |
| **Partida (Alerta Roja)** | `game:state`, `game:failure`, `console:open`, `panel:data`, `manual:open`, `manual:data`, `repair:attempt`, `repair:result`, `call:started`/`call:ended`, `game:over` |
 
---
 
## 9. Preguntes obertes (per a la sessió de validació)
 
1. La temàtica concreta, defineix quins `type` d'objecte i quines `action` necessitem a `object:interact`?
2. Ens cal el `lobby` i les sales múltiples abans de l'S3, o ho deixem com a *stretch goal*?
3. Videotrucada **per zona**, **per proximitat** o **les dues**? (A v1 és per zona.)
4. Es manté el límit de 6 persones per grup amb malla? Si cal més, caldrà un SFU (fora d'abast).
5. Pregunta clau del kick-off: **la informació d'aquest protocol és suficient per pintar totes les pantalles i el mapa dels esbossos?** Registrar aquí els buits que es detectin:
   - [ ] …
---
 
## 10. Registre de canvis
 
| Versió | Data | Canvis |
|---|---|---|
| v1 | 2026-11-24 | Primera versió (kick-off) |
| v3.2 | 2026-12-01 | Nou `intercom:state` (§3.3) per mostrar a tota la nau si l'intercom està actiu (#91) |
| v3.1 | 2026-12-01 | Zona distribuïda dels intercoms amb `groupId` (#89). Prioritat intercom > sala > proximitat i regles de canvi net de trucada (§4.1, §4.2, §4.5; #90) |
| v3 | 2026-12-01 | `room:enter` documentat amb *ack* (com al codi) i eliminat `room:state`. Tick de `players:positions` tal com és. Sales i intercomunicadors del mapa (§3.3) i proposta de `call:started`/`call:ended` |
| v2 | 2026-11-27 | Noms unificats amb el bus i la documentació d'UX. Afegits `user:hello` i el lobby real (§3.0), `room:enter`/`room:state` en lloc de `room:join`, `players:positions` en lloc de `player:moved`, límit de moviment a 10 Hz, partida d'Alerta Roja (§3.7) i nous codis d'error |
