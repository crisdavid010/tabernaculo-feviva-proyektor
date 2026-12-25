# Proyektor_FeViva v4.0.2

**Consola profesional de proyección litúrgica en vivo para Tabernáculo Fe Viva** (estilo ProPresenter Web), construida con **React 19**, **TypeScript**, **Tailwind CSS v4** y **Vite**.

Repositorio oficial: [https://github.com/crisdavid010/tabernaculo-feviva-proyektor](https://github.com/crisdavid010/tabernaculo-feviva-proyektor)

---

## Novedades destacadas en v4.0.2

- **Biblia RV1960 con control directo de tamaño y Auto-Fit real**:
  - Controles `-` / `+`, deslizador, indicador en `px` y botón de restablecer dentro del panel de Biblia (guardado en `localStorage`).
  - Motor **Auto-Fit** real en la pantalla de proyección que mide el área disponible para aprovechar la ventana sin recortes ni desbordes.
  - Soporte para pasajes en rango y Biblia paralela.
- **Cancioneros Fe Viva + Arreglos (Arrangements)**:
  - Reordenamiento flexible de estrofas/coros, tamaño manual o Auto-Fit, y vista previa sincronizada.
- **Buscador rápido tipo paleta de comandos (`Ctrl + K` / `Cmd + K`)**:
  - Parser inteligente de citas bíblicas en español (ej.: `jn 3 16`, `1co 13 4-7`, `sal 23`, `ap 21 4`) y búsqueda en tiempo real por título o letra en cancioneros.
  - Navegación por teclado (`↑`/`↓`), envío directo a pantalla (`Enter`) o añadir a la cola de servicio (`Shift + Enter`).
- **Selector ampliado de tipografías (18 fuentes + fuentes locales)**:
  - Incluye familias optimizadas para proyector (`Montserrat`, `Plus Jakarta Sans`, `Inter`, `Bebas Neue`, `Lora`, `Merriweather`, `EB Garamond`, `Oswald`, `Barlow Condensed`, `Cinzel`, `Newsreader`, `Geist Mono`, entre otras).
  - Permite cargar archivos locales `.ttf`, `.otf` o `.woff2` desde la cabina con persistencia en `IndexedDB`.
- **Avisos deslizantes (Ticker / Marquee) en vivo**:
  - Enciende, edita, ajusta velocidad y retira cintillos informativos sin interrumpir el versículo o canción en proyección.
- **Cronómetro / Cuenta regresiva por timestamps**:
  - Basado en reloj real (`Date.now()`) para no perder precisión en segundo plano, con alertas visuales en amarillo y rojo sincronizadas con el proyector.
- **Sincronización integral con pantalla externa (`/?mode=projector`)**:
  - Canal en tiempo real `BroadcastChannel` con respaldo en `localStorage` e `IndexedDB`, fondos multimedia, oscurecimiento, modos rápidos (`N` Normal, `C` Limpiar texto, `B` Negro, `L` Logo), Lower Thirds / Chroma para OBS y **Seguro en Vivo**.
- **Red Local LAN, Control Remoto (`/remote`) y Catálogos Centralizados (WebSocket + SSE + IndexedDB)**:
  - Conserva `BroadcastChannel` + `localStorage` para el proyector local y suma sincronización bidireccional en red desde `server-prod.mjs` / `server.ts` con **snapshot inicial inmediato** al conectarse nuevos dispositivos.
  - Catálogos maestros compartidos desde `datos_maestros/` vía `GET /api/catalog/meta`, `GET/POST /api/catalog/biblia` y `GET/POST /api/catalog/cancioneros` (con respaldo `.bak` y evento WebSocket `CATALOG_UPDATED`). Los celulares y tablets cachean `rv1960.json` y `cancioneros_fe_viva.json` en **IndexedDB** y solo descargan cuando cambia la versión/hash del servidor.
  - Rutas dedicadas en `http://<IP-LOCAL>:3000`:
    - `/live` — Pantalla limpia en vivo para TV o proyector secundario en red local.
    - `/stage` — Monitor de retorno en alto contraste (bloque actual grande, siguiente diapositiva, reloj y cronómetro).
    - `/lower-third` — Franja inferior transparente (alpha) para OBS Browser Source, con variantes `?bg=chroma-green` y `?bg=chroma-blue`.
    - `/remote` — Consola móvil táctil en modo seguro (Anterior/Siguiente, modos N/C/B/L, tamaño de fuente, Auto-Fit, tipografía, cronómetro, avisos, buscador rápido en Biblia/Cancioneros cacheados y cola de servicio).
  - Desde el botón **Espejo Red** en la consola PC puedes ver la IP local, activar/desactivar **"Permitir control remoto LAN"**, verificar el estado de los catálogos JSON en servidor, copiar enlaces y escanear el **código QR offline**.
- **Nota sobre transmisión de video con cámara y audio hacia internet**:
  - El espejo web sincroniza únicamente el **estado de proyección** (versículos, letras, fondos, avisos y cronómetro) en tu red local. Para transmitir **video con cámara y audio en vivo hacia internet** (YouTube, Facebook Live, etc.), agrega `http://<IP-LOCAL>:3000/lower-third` (o `/live`) como **Browser Source** en **OBS Studio** y transmite desde OBS mediante **RTMP** o **WebRTC**.
- **Easter Egg — Modo Cabina AV**:
  - Activación discreta sin interrumpir la proyección: `Alt + Shift + A`, escribir `avmode` fuera de campos de texto o hacer **5 clics rápidos** sobre la insignia/logo en la barra superior.
- **Empaquetado único para Windows (`Proyektor_FeViva_Setup_4.0.2.exe`)**:
  - Servidor local (`server-prod.mjs` + `server/liveHub.mjs`), lanzador de escritorio (`Iniciar_Proyektor.bat`), instalador de complementos (`scripts/install-deps.ps1`) y script de Inno Setup (`Proyektor_FeViva.iss`).

---

## Instalación rápida en cualquier PC con Windows (Recomendado)

1. Descargue **`Proyektor_FeViva_Setup_4.0.2.exe`** desde la sección [Releases](https://github.com/crisdavid010/tabernaculo-feviva-proyektor/releases) del repositorio.
2. Ejecute el instalador:
   - Instala la aplicación en `{autopf}\TabernaculoFeViva\Proyektor_FeViva` (o en la carpeta del usuario si no cuenta con permisos de administrador).
   - Crea accesos directos en el **Escritorio** y el **Menú Inicio**.
   - Verifica o instala automáticamente los complementos necesarios (`Node.js` portable y `dist/`) si faltan.
3. Al concluir, deje marcada la casilla **Iniciar Proyektor Fe Viva v4.0.2 ahora** o abra el acceso directo del Escritorio.
4. La consola se abrirá en `http://localhost:3000`. Para el segundo monitor o proyector, use el botón **Abrir Pantalla Proyector** (`http://localhost:3000/?mode=projector`).

---

## Ejecución portátil / desde código fuente (sin instalador)

Si descargó o clonó el repositorio directamente:

### Opción A — Lanzador de escritorio en Windows
Haga doble clic en **`Iniciar_Proyektor.bat`**. El script:
1. Detecta `runtime\node.exe` portable o el `Node.js` instalado en el sistema (e intenta instalarlo con `scripts\install-deps.ps1` si no existe).
2. Instala dependencias y compila `dist/` automáticamente si aún no está compilado.
3. Inicia `server-prod.mjs` en `http://0.0.0.0:3000` y abre el navegador en `http://localhost:3000`.

### Opción B — Línea de comandos (Windows / macOS / Linux)
```bash
npm install
npm run build
npm start
```

Para desarrollo con recarga rápida:
```bash
npm run dev
```

---

## Archivos de datos maestros

El servidor local (`server-prod.mjs`) resuelve automáticamente los catálogos JSON desde `dist/`, `public/`, `datos_maestros/` o la raíz del proyecto:
- `public/rv1960.json` — Texto completo de la Biblia Reina-Valera 1960.
- `public/cancioneros_fe_viva.json` (opcional si desea precargar el cancionero institucional en disco; también puede importarse desde la consola).

---

## Generar el instalador `.exe` localmente (Windows)

Requisitos: **Node.js 18+** e **[Inno Setup 6](https://jrsoftware.org/isinfo.php)**.

```powershell
# 1. Instalar dependencias y compilar dist/
npm ci
npm run build

# 2. (Opcional) Descargar runtime portable de Node.js en .\runtime\
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-deps.ps1

# 3. Compilar el instalador único con Inno Setup 6
& "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe" .\Proyektor_FeViva.iss
```

El ejecutable final se generará en:
```text
Output\Proyektor_FeViva_Setup_4.0.2.exe
```

---

## Publicación automática en GitHub Releases (v4.0.2)

El flujo `.github/workflows/release-v4.0.2.yml` compila automáticamente la app, incrusta el runtime portable de Node.js x64, genera `Proyektor_FeViva_Setup_4.0.2.exe` con su firma `.sha256` y lo publica en **GitHub Releases** cada vez que se sube una etiqueta `v*`:

```bash
git add .
git commit -m "chore(release): preparar Proyektor_FeViva v4.0.2 con instalador Windows"
git tag -a v4.0.2 -m "Proyektor_FeViva v4.0.2"
git push origin main --follow-tags
```

---

## Atajos de teclado principales

| Atajo | Acción |
| --- | --- |
| `Ctrl + K` / `Cmd + K` | Abrir buscador rápido (Biblia + Cancioneros) |
| `N` / `C` / `B` / `L` | Modos de salida: Normal / Limpiar texto / Negro / Logo |
| `←` / `→` | Diapositiva o versículo anterior / siguiente |
| `Alt + Shift + A` | Abrir/cerrar **Modo Cabina AV** (Easter Egg) |

---

© Tabernáculo Fe Viva — Equipo de Audiovisual.
