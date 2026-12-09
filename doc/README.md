# 📚 Documentación · Alerta Roja

**Equipo TR1:** Claudia · Ilia · Jordi · Kilian

> La instalación, la ejecución, las variables de entorno, la estructura del proyecto y las decisiones de diseño (Vue Router, proximidad en el servidor…) están en el [**README principal**](../README.md).

---

## 📖 Índice

1. [Mapa de la documentación](#-mapa-de-la-documentación)
2. [GitFlow](#-gitflow)
3. [Guía de commits](#-guía-de-commits)
4. [Pull requests](#-pull-requests)

---

## 🗂 Mapa de la documentación

| Documento | Contenido |
|---|---|
| [README principal](../README.md) | Qué es el juego, instalación, ejecución, variables de entorno y justificaciones |
| [Protocolo de comunicación](protocol.md) | Todos los eventos de Socket.IO y la señalización WebRTC, verificados contra el código |
| [Diagramas finales](arquitectura/diagramas.md) | Arquitectura, flujo de pantallas, secuencia de una partida, grupos de llamada y estados de la misión |
| [Bus Vue ↔ Phaser](arquitectura/bus-vue-phaser.md) | Cómo se comunican Vue y Phaser |
| [Diseño UX/UI](ux/README.md) | Flujo de usuario, wireframes y mapa de la nave |
| [Mapa de la nave](mapa/) | Mapa de Tiled (`.tmx`/`.json`) y tileset |
| [Prototipo en Penpot](penpot/) | Capturas del prototipo gráfico |
| [Tutorial en vídeo](alerta-roja-tutorial.mp4) | Cómo se juega |
| [Tecnologías (propuesta inicial)](arquitectura/tecnologies.md) | Documento del kick-off. **Histórico**, el juego final es otro |
| [Taiga](https://tree.taiga.io/project/kiliangp-tr1) | Backlog, sprints y tareas |

---

## 🌳 GitFlow

### Ramas

| Rama | Para qué sirve | ¿Se puede hacer push directo? |
|---|---|---|
| `main` | Código que está en producción (versión entregada) | ❌ No, solo con PR desde `dev` |
| `dev` | Código en desarrollo, donde se juntan las funcionalidades | ❌ No, solo con PR |
| `feature/...` | Una rama por cada funcionalidad | ✅ Sí, es tu rama de trabajo |
| `fix/...` | Arreglar un error | ✅ Sí |

### Nombres de las ramas

Usad el número de la historia de Taiga y una descripción corta en minúsculas con guiones:

```
feature/18-docker-compose
feature/30-vista-entrada
fix/66-avatar-no-desaparece
```

### Pasos para trabajar en una funcionalidad

```bash
# 1. Ponerte al día con dev
git checkout dev
git pull

# 2. Crear tu rama
git checkout -b feature/30-vista-entrada

# 3. Trabajar y hacer commits
git add .
git commit -m "feat(frontend): añade formulario de nombre en la vista de entrada"

# 4. Subir tu rama
git push -u origin feature/30-vista-entrada

# 5. Abrir una Pull Request en GitHub hacia dev
```

### Antes de abrir la PR: actualiza tu rama

Si `dev` ha cambiado mientras trabajabas:

```bash
git checkout dev
git pull
git checkout feature/30-vista-entrada
git merge dev
# Si hay conflictos, resuélvelos, haz commit y vuelve a subir
git push
```

### Pasar a producción (final de sprint)

Al final de cada sprint, cuando `dev` funciona bien, se hace una PR de `dev` a `main` y se marca la versión:

```bash
git checkout main
git pull
git tag v1.0-sprint1
git push --tags
```

---

## ✍️ Guía de commits

Cada commit tiene que explicar **qué cambia y por qué**. Mensajes como `cambios`, `fix` o `asdf` **no se aceptan**.

### Formato

```
tipo(parte): descripción corta en presente
```

### Tipos

| Tipo | Cuándo usarlo |
|---|---|
| `feat` | Añades algo nuevo |
| `fix` | Arreglas un error |
| `docs` | Cambias documentación |
| `style` | Cambios de formato o CSS que no cambian el funcionamiento |
| `refactor` | Reorganizas código sin cambiar lo que hace |
| `test` | Añades o cambias pruebas |
| `chore` | Configuración, dependencias, Docker... |

### Partes

`frontend`, `backend`, `phaser`, `webrtc`, `docker`, `docs`

### Ejemplos

✅ **Bien**

```
feat(backend): envía las posiciones de los jugadores cada 100 ms
fix(phaser): elimina el avatar cuando un jugador se desconecta
docs: añade el protocolo de eventos de la partida
chore(docker): añade el servicio coturn al docker-compose
feat(frontend): permite entrar sin cámara si se deniega el permiso
```

❌ **Mal**

```
cambios
fix
arreglado
asdf
cosas del lobby
```

### Consejos

- **Un commit = un cambio.** Mejor varios commits pequeños que uno enorme.
- Descripción **corta** (máximo unos 70 caracteres).
- Si hace falta explicar más, deja una línea en blanco y escríbelo debajo:

  ```
  fix(webrtc): evita que los dos jugadores envíen la oferta a la vez

  Ahora el servidor decide quién inicia la llamada con el campo initiator.
  ```

- Si el commit es de una historia de Taiga, puedes añadir su número al final, por ejemplo `TG-30`.

---

## 🔀 Pull requests

1. Toda funcionalidad entra en `dev` **mediante una PR**.
2. La PR la tiene que **revisar y aprobar al menos otro miembro** del equipo.
3. El título de la PR sigue el mismo formato que los commits.
4. En la descripción explica:
   - **Qué** has hecho
   - **Cómo** probarlo
   - **Historia de Taiga** relacionada (por ejemplo, `#30`)
5. Antes de pedir revisión, comprueba que el proyecto arranca con `docker compose up`.
6. Cuando la PR se aprueba se hace el merge y **se borra la rama**.

### Plantilla de PR

```markdown
## Qué hace esta PR
-

## Cómo probarlo
1.

## Historia de Taiga
#

## Checklist
- [ ] Arranca con docker compose up
- [ ] He probado con al menos 2 pestañas
- [ ] He actualizado la documentación si hacía falta
```
