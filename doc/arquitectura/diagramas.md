# Diagramas finales · Alerta Roja

Versión del **10/12/2026**, hechos a partir del código (no del diseño inicial). Se ven directamente en GitHub (Mermaid). Los nombres de eventos son los de [`protocol.md`](../protocol.md).

Índice: [1. Arquitectura](#1-arquitectura-del-sistema) · [2. Pantallas y rutas](#2-pantallas-y-rutas) · [3. Una partida completa](#3-secuencia-de-una-partida) · [4. Reparar una avería](#4-reparar-una-avería-y-el-manual) · [5. Grupos de llamada](#5-grupos-de-llamada) · [6. Estados de la misión](#6-estados-de-la-misión) · [7. Modelo de datos](#7-estadísticas-de-partida-modelo-de-datos)

---

## 1. Arquitectura del sistema

```mermaid
flowchart LR
    subgraph NAV["Navegador (cada jugador)"]
        direction TB
        VUE["Vue 3 + Vue Router + Pinia<br/>vistas, HUD, paneles"]
        PH["Phaser<br/>mapa y avatares"]
        RTC["simple-peer<br/>WebRTC"]
        VUE <-- "bus mitt" --> PH
        VUE --- RTC
    end

    subgraph DOCKER["Servidor (docker compose)"]
        direction TB
        NGX["frontend · nginx :80<br/>sirve la SPA<br/>proxy /socket.io y /api"]
        BE["backend · Node + Express + Socket.IO :3000<br/>estado en memoria"]
        DB[("db · PostgreSQL 16<br/>estadísticas de partidas")]
        COT["coturn :3478<br/>TURN con credenciales temporales"]
        NGX -- "WebSocket y /api" --> BE
        BE -- "al terminar la partida" --> DB
    end

    VUE -- "HTTP(S): SPA" --> NGX
    VUE -- "Socket.IO: eventos y señalización" --> NGX
    RTC -. "vídeo y audio P2P" .-> RTC2["otro navegador"]
    RTC -. "si hay NAT" .-> COT
    BE -. "credenciales TURN en el ack de room:enter" .-> VUE
```

**Dónde vive cada cosa en el backend**

```mermaid
flowchart TB
    IDX["index.js<br/>user:hello · disconnect · /api/estado"]
    subgraph H["handlers/ (reciben eventos)"]
        L["lobby.js"]
        R["room.js<br/>room:enter · client:* · operator:*"]
        M["movimiento.js<br/>player:move · tick 100 ms"]
        Z["zonas.js<br/>zone:* · intercom:state"]
        C["consolas.js"]
        W["rtc.js"]
        I["intro.js"]
        ME["media.js"]
    end
    subgraph S["state/ (estado en memoria)"]
        RO["rooms.js<br/>naves, capitán, listos"]
        ZO["zonas.js<br/>zona y grupo por posición"]
        CA["llamadas.js<br/>proximidad en pasillos"]
        GL["gameLoop.js<br/>tick 1 s: tiempo, averías, integridad"]
        MV["movimiento.js<br/>validación"]
    end
    DBM["db/<br/>pool · schema.sql · statsRepository"]
    RT["routes/stats.js<br/>GET /api/stats/*"]
    ST["state/stats.js<br/>estadísticas en memoria"]
    MAP[("maps/nave.json<br/>maps/averias-manuales.json")]
    IDX --> H
    L --> RO
    R --> GL
    M --> MV
    M --> Z
    M --> CA
    Z --> ZO
    W --> CA
    ZO --> MAP
    GL --> MAP
    GL --> ST
    ST -. "al terminar" .-> DBM
    RT --> DBM
```

---

## 2. Pantallas y rutas

```mermaid
flowchart LR
    A(["Inicio"]) --> E["/ · Entrada<br/>nombre · color · cámara"]
    E -- "Embarcar<br/>user:hello" --> H["/hangar<br/>naves y conectados"]
    H -- "lobby:create-room<br/>(eres capitán)" --> ESP
    H -- "lobby:join-room" --> ESP
    ESP["Sala de espera<br/>lobby:ready"] --> OK{"¿≥ 2 y todos listos?<br/>el capitán pulsa Despegar"}
    OK -- "no" --> ESP
    OK -- "sí · lobby:start-game<br/>→ game:started" --> N

    subgraph N["/nave/:roomId"]
        direction TB
        N0["Vídeo de introducción<br/>intro:skip"] --> N1["Moverse<br/>player:move"]
        N1 --> N2["Entrar en sala<br/>→ vídeo de la sala"]
        N1 --> N3["Intercom<br/>→ llamada entre salas"]
        N1 --> N4["Alarma de avería<br/>server:breakdown"]
        N4 --> N5["Consola [E]<br/>panel de reparación"]
        N4 --> N6["Manual del operador"]
    end

    N -- "server:gameOver" --> FIN["Modal de fin de partida<br/>victoria / derrota"]
    FIN -- "Sortir" --> SUM["/summary<br/>estadísticas globales (BD)"]
    FIN -- "Repetir · game:restart-request → game:reset-to-lobby" --> H
    N -- "Salir" --> H

    G{{"Guards de Vue Router<br/>sin nombre → /<br/>/nave/:id sin game:started de esa nave → /hangar<br/>ruta desconocida → /"}}
    G -.-> H
    G -.-> N
```

> `/informe` sigue definido en el router pero es una copia de la vista de entrada y nada navega a ella. El informe real es **`/summary`**, aunque el MVP que muestra es de prueba (aleatorio). `/summary` no está protegida por el *guard* de nombre.

---

## 3. Secuencia de una partida

```mermaid
sequenceDiagram
    autonumber
    participant C as Capitán
    participant J as Otro jugador
    participant S as Servidor
    participant Lp as Bucle de partida (1 s)
    participant DB as PostgreSQL

    C->>S: user:hello { name, avatar }
    J->>S: user:hello { name, avatar }
    C->>S: lobby:create-room { name, mapId }
    S-->>C: ack { room }
    J->>S: lobby:join-room { roomId }
    S-->>J: ack { room }
    J->>S: lobby:ready { ready: true }
    C->>S: lobby:ready { ready: true }
    C->>S: lobby:start-game
    S-->>C: ack { ok: true }
    S-)C: game:started
    S-)J: game:started
    Note over C,J: navegan a /nave/:roomId y ven el vídeo de intro
    C->>S: intro:skip
    J->>S: intro:skip
    S-)C: intro:skip-progress { count, total }
    S-)J: intro:skip-progress { count, total }
    C->>S: room:enter { x, y }
    S-->>C: ack { self, players, shipState, iceServers }
    S-)J: room:player-joined { player }

    loop cada 100 ms si hay movimiento
        C->>S: player:move (volátil)
        S-)J: players:positions { positions, ts } (volátil)
    end

    S->>Lp: arranca al despegar
    Lp-)C: server:shipState (cada segundo)
    Lp-)J: server:shipState
    Lp-)C: server:breakdown (a los 10 s, luego cada 15–25 s)
    Lp-)J: server:breakdown
    Note over C,J: ... reparación (diagrama 4) ...
    alt 300 s sin que la integridad llegue a 0
        Lp-)C: server:gameOver { status: won, stats }
        Lp-)J: server:gameOver { status: won, stats }
    else integridad = 0
        Lp-)C: server:gameOver { status: lost, stats }
        Lp-)J: server:gameOver { status: lost, stats }
    end
    Lp->>DB: guardarPartida(stats) en una transacción
    Note over C,J: el modal de fin de partida enseña el resultado
```

---

## 4. Reparar una avería y el manual

```mermaid
sequenceDiagram
    autonumber
    participant Op as Operador (lee el manual)
    participant Rp as Reparador (en la sala averiada)
    participant S as Servidor
    participant P as Phaser

    S-)Rp: server:breakdown { averia }
    S-)Op: server:breakdown { averia }
    S-)Op: server:manualUpdate [ { sala, instrucciones, resolved } ]
    Note over P: failure:alarm → la sala parpadea en rojo

    Op->>S: client:readManual
    S-->>Op: ack { ok: true, log }
    Note over S: Op pasa a ser el operador (único)<br/>→ server:shipState a toda la nave

    Rp->>Rp: pulsa E (o el botón «Reparar»)
    Rp->>S: client:requestPanel
    S-->>Rp: server:panelData { mecanica, config }
    Note over Rp: player:freeze → el panel solo muestra<br/>la parte pública, nunca la solución

    Note over P,S: ⚠ si además está junto a una consola, Phaser emite console:interact<br/>y PlazaCanvas envía client:consoleOpen, que devuelve un panel de prueba.<br/>Llegan dos server:panelData y gana el último (ver protocolo §8)
    Op-->>Rp: por vídeo o intercom: "la solución es…"
    Rp->>S: client:repairAttempt { respuesta }

    alt respuesta correcta
        S-->>Rp: ack { ok: true, message }
        S-)Rp: server:breakdownResolved { zoneId }
        S-)Op: server:manualUpdate (resolved: true)
        Note over P: failure:cleared → la sala vuelve a la normalidad
    else respuesta incorrecta
        S-->>Rp: ack { ok: false, message }
        Note over S: la avería sigue activa y la integridad sigue bajando
    end

    opt otro tripulante quiere el manual
        Rp->>S: operator:request-swap
        S-)Op: server:shipState { swapRequest }
        Op->>S: operator:answer-swap { accept: true }
        S-)Rp: client:forceOpenManual
    end
```

---

## 5. Grupos de llamada

El servidor decide en qué grupo está cada jugador a partir de su posición. **Solo se puede hablar con quien está en tu mismo grupo.**

```mermaid
flowchart TB
    POS["player:move válido<br/>(x, y)"] --> Q{"¿Dentro de una zona<br/>del mapa?"}
    Q -- "sí: intercom" --> GI["groupId = intercom<br/>canal zone:roomId:intercom<br/>una sola llamada para los dos botones"]
    Q -- "sí: sala" --> GS["groupId = id de la sala<br/>canal zone:roomId:sala"]
    Q -- "no: pasillo" --> GP["sin groupId<br/>callId por proximidad ≤ 80 px<br/>(en cadena, cada 300 ms)"]

    GI --> EV1["zone:left antiguo<br/>zone:entered nuevo<br/>intercom:state a toda la nave"]
    GS --> EV2["zone:left antiguo<br/>zone:entered nuevo"]
    GP --> EV3["⚠ solo autoriza señalización<br/>aún no se avisa al cliente"]

    EV1 --> SIG["rtc:offer / answer / ice-candidate / hangup"]
    EV2 --> SIG
    SIG --> CHK{"¿mismo groupId<br/>o mismo callId?"}
    CHK -- "sí" --> FWD["el servidor reenvía"]
    CHK -- "no" --> ERR["rtc:error PEER_NOT_ALLOWED"]
```

**Prioridad:** intercom > sala > proximidad. Nunca se está en dos grupos a la vez: el servidor emite `zone:left` antes de `zone:entered`. Quien **acaba de entrar** al grupo es quien envía las ofertas (`rtc:offer`), para evitar ofertas cruzadas.

---

## 6. Estados de la misión

Los eventos que provocan cada cambio: `lobby:create-room`, `lobby:start-game`, `intro:skip`, `server:breakdown`, `server:breakdownResolved` y `server:gameOver`.

```mermaid
stateDiagram-v2
    [*] --> Espera : crear nave
    Espera --> Intro : despegar (capitán, 2 o más jugadores, todos listos)
    Intro --> Jugando : la tripulación salta la intro y entra en la nave
    state Jugando {
        [*] --> SinAverias
        SinAverias --> ConAverias : salta una avería
        ConAverias --> ConAverias : otra avería (máx. jugadores menos 1)
        ConAverias --> SinAverias : reparada la última
        note right of ConAverias
            la integridad baja cada segundo,
            más rápido cuantas más averías
            y cuanto más tiempo llevan sin reparar
        end note
    }
    Jugando --> Ganada : pasan 300 s
    Jugando --> Perdida : integridad a 0
    Ganada --> [*]
    Perdida --> [*]
```

---

## 7. Estadísticas de partida (modelo de datos)

Lo que se recoge en memoria durante la partida (`state/stats.js`) se vuelca a PostgreSQL al terminar. Diagrama original del equipo: [`estadisticas-er.png`](estadisticas-er.png).

```mermaid
erDiagram
    partidas ||--o{ jugadores_partida : tiene
    partidas ||--o{ averias : tiene
    averias ||--o{ intentos_reparacion : recibe
    jugadores_partida ||--o{ intentos_reparacion : realiza
    jugadores_partida ||--o{ averias : resuelve

    partidas {
        int id PK
        string room_id
        string map_id
        timestamptz iniciada_at
        timestamptz finalizada_at
        int duracion_seg
        string resultado "won o lost"
        string motivo "survived o ship_destroyed"
        numeric integridad_final
        int num_jugadores
    }
    jugadores_partida {
        int id PK
        int partida_id FK
        string player_name
        int tiempo_conectado_seg
        int tiempo_operador_seg
        int lecturas_manual
    }
    averias {
        int id PK
        int partida_id FK
        string template_id
        string zona_id
        string mecanica
        timestamptz creada_at
        timestamptz resuelta_at
        int tiempo_resolucion_seg
        int resuelta_por_id FK
    }
    intentos_reparacion {
        int id PK
        int averia_id FK
        int jugador_partida_id FK
        boolean exito
        timestamptz creada_at
    }
```