<div align="center">

# 🦅 Proyektor_FeViva
### Sistema Integral de Proyección Audiovisual y Litúrgica — **Tabernáculo Fe Viva**

[![Estado](https://img.shields.io/badge/Estado-En%20Producci%C3%B3n-D4AF37?style=for-the-badge&logo=checkmarx&logoColor=0A192F)](https://github.com/)
[![Biblia RV1960](https://img.shields.io/badge/Biblia_RV1960-66_Libros_%7C_31,104_Vers%C3%ADculos-112240?style=for-the-badge&logo=bookstack&logoColor=F3D06B)](https://github.com/)
[![Cancioneros](https://img.shields.io/badge/Cancioneros-7_Libros_%7C_2,578_Canciones-0A192F?style=for-the-badge&logo=musicbrainz&logoColor=D4AF37)](https://github.com/)
[![Sincronización](https://img.shields.io/badge/Proyecci%C3%B3n-BroadcastChannel_%2B_IndexedDB-1E3A8A?style=for-the-badge&logo=castorama&logoColor=FFFFFF)](https://github.com/)

*Aplicación web moderna de proyección en vivo inspirada en flujos profesionales tipo ProPresenter, diseñada bajo la identidad visual institucional **Azul Marino (`#0A192F`)** y **Dorado (`#D4AF37`)**.*

---

[✨ Características](#-características-principales) • [📂 Arquitectura](#-estructura-del-proyecto) • [🚀 Guía de Uso](#-guía-de-uso-en-vivo) • [⌨️ Atajos](#-atajos-de-teclado) • [🛡️ Respaldos](#️-flujo-de-respaldos-y-datos)

</div>

---

## 🎯 Descripción General

**Proyektor_FeViva** nace para cubrir las necesidades reales de proyección en los servicios de **Tabernáculo Fe Viva**, eliminando fricciones durante la alabanza y la predicación. Permite proyectar versículos bíblicos y estrofas de canciones **al instante y sin necesidad de crear presentaciones previas**, sincronizando en tiempo real una consola de control con una ventana externa limpia dirigida al proyector o pantalla principal.

---

## ✨ Características Principales

### 📖 Módulo Bíblico Completo (`rv1960.json`)
* **Base de datos íntegra:** Reina Valera 1960 con los **66 libros** y **31,104 versículos** listos para consulta inmediata.
* **Proyección directa al vuelo:** Proyecta cualquier versículo directamente desde el buscador sin armar diapositivas aparte; si el predicador sigue leyendo más allá del pasaje anunciado, basta con avanzar con las flechas o botones (`Anterior` / `Siguiente`), cruzando incluso entre capítulos automáticamente.
* **Búsqueda híbrida:** Localización por **Libro / Capítulo / Versículo**, referencia rápida (ej. `Juan 3:16`, `Salmos 23:1`) o palabras clave.

### 🎵 Gestión de Cancioneros (`cancioneros_fe_viva.json`)
* **Catálogo unificado:** **2,578 canciones** organizadas en **7 cancioneros** principales:
  1. *Canciones* (807)
  2. *Corario IPUC Castilla* (540)
  3. *Himnario de Suprema Alabanza a Jesús* (535)
  4. *Himnario Lluvias de Bendición* (282)
  5. *Manantial de Inspiración* (269)
  6. *Infantiles* (111)
  7. *Mi Cancionero* (34)
* **Proyección estrofa a estrofa:** Control instantáneo sobre cada estrofa (`0..N`) para acompañar repeticiones espontáneas en la adoración.
* **Importación y edición manual:** Posibilidad de completar letras manualmente en formato JSON y reimportar el archivo directamente desde la interfaz sin perder la cola de servicio.

### 🖥️ Sincronización en Vivo y Pantalla Externa
* **Doble canal de sincronización:** Comunicación instantánea sin parpadeos entre la consola de operador y la ventana externa del proyector mediante **`BroadcastChannel`** + respaldo en **`localStorage` / `IndexedDB`**.
* **Modos de pantalla limpia:**
  * 🟢 **Mostrar Texto (`N`):** Proyección normal con tipografía de alto contraste.
  * 🖼️ **Solo Fondo (`C`):** Oculta el texto manteniendo la imagen o escena visual activa.
  * ⬛ **Pantalla Negra (`B`):** Corte limpio a negro.
  * 🛡️ **Logo Institucional (`L`):** Muestra el emblema de *Tabernáculo Fe Viva*.
* **Cola de Servicio (*Rundown*) y Avisos:** Organización secuencial de pasajes, canciones, multimedia, temporizador en vivo y cintillo (*ticker*) de avisos en movimiento.

### 🎨 Multimedia y Galería Temática
* **Soporte multiformato:** Proyección de **Fotos/Imágenes** (`.jpg`, `.png`, `.webp`), **Videos** (`.mp4`, `.webm` con play/pausa, loop y control de volumen), **Audios** (`.mp3`, `.wav` en paralelo sin cortar diapositivas) y **Documentos PDF** (navegación página por página).
* **Fondos artísticos y bíblicos:** Colección visual en tonos azul marino y dorado con escenas bíblicas, vitrales, cruz iluminada y fauna simbólica (águilas, león y paloma) optimizados con control de oscurecimiento (`0%–80%`) para garantizar lectura nítida.

---

## 📂 Estructura del Proyecto

La organización local recomendada en disco (`D:\FE VIVA\Proyektor_FeViva\`) separa el código de la aplicación de los datos maestros y respaldos:

```text
D:\FE VIVA\Proyektor_FeViva\
├── 📁 app/                          # Código fuente de la interfaz web (React / Vite)
├── 📁 datos_maestros/
│   ├── 📄 rv1960.json               # Biblia RV1960 completa (66 libros, 31,104 versículos)
│   └── 📄 cancioneros_fe_viva.json  # Estructura unificada de los 7 cancioneros (2,578 canciones)
├── 📁 multimedia/
│   ├── 🖼️ fondos_religiosos/        # Fondos HD 16:9 (temática bíblica, vitrales, fauna simbólica)
│   ├── 🎬 videos/                   # Clips de apertura, anuncios o fondos animados
│   └── 🔊 audios/                   # Pistas musicales y efectos
├── 📁 respaldos/                    # Copias de seguridad automáticas con fecha y hora
└── 📁 scripts/
    └── ⚙️ respaldar_datos.ps1       # Validador JSON y respaldo automático en PowerShell
```

---

## 🚀 Guía de Uso en Vivo

### 1️⃣ Preparación antes del servicio
1. Abre la aplicación en el navegador principal del equipo de proyección.
2. Verifica en el botón superior **`Datos / JSON`** que tanto **`rv1960.json`** como **`cancioneros_fe_viva.json`** estén cargados en **IndexedDB** (si actualizaste canciones manualmente, impórtalo aquí).
3. Pulsa **`Abrir Pantalla de Proyector`**, arrastra la ventana secundaria al monitor/proyector extendido y activa pantalla completa (`F` o `F11`).

### 2️⃣ Durante la Alabanza
1. Ingresa a la pestaña **`Cancioneros`** (o selecciona una canción desde la **`Cola`**).
2. Filtra por número o título, selecciona la estrofa inicial y haz clic en **`Proyectar Estrofa en Vivo`**.
3. Usa las flechas del teclado para moverte libremente entre estrofas si el director repite el coro o puente.

### 3️⃣ Durante la Predicación
1. Abre la pestaña **`Biblia`**, selecciona el libro, capítulo y versículo (o escribe la cita en el buscador).
2. Haz clic en **`Proyectar en Vivo`**.
3. Si el predicador continúa leyendo versículos siguientes, avanza con **`Siguiente >`** o la tecla `→` sin salir del módulo bíblico.

---

## ⌨️ Atajos de Teclado

| Tecla | Acción en Vivo |
| :--- | :--- |
| `→` / `↓` / `Espacio` | Avanzar a la siguiente estrofa, versículo o página de PDF |
| `←` / `↑` | Retroceder a la estrofa, versículo o página anterior |
| `N` | **Modo Normal:** Mostrar texto sobre el fondo activo |
| `C` | **Solo Fondo (*Clear*):** Ocultar texto dejando visible el fondo |
| `B` | **Pantalla Negra (*Black*):** Apagar salida visual a negro |
| `L` | **Logo:** Mostrar pantalla institucional de *Tabernáculo Fe Viva* |
| `M` | **Silenciar (*Mute*):** Activar/desactivar sonido de video o audio |
| `F` / `Esc` | Entrar o salir de pantalla completa en la vista de proyección |

> *Nota: Los atajos se desactivan automáticamente mientras escribes en cualquier campo de búsqueda o edición.*

---

## 🛡️ Flujo de Respaldos y Datos

Dado que las letras de **`cancioneros_fe_viva.json`** se van enriqueciendo de forma manual, sigue este protocolo antes de cada actualización:

1. **Validar y respaldar:** Ejecuta el script de PowerShell antes de editar o reimportar:
   ```powershell
   powershell -ExecutionPolicy Bypass -File "D:\FE VIVA\Proyektor_FeViva\scripts\respaldar_datos.ps1"
   ```
2. **Estructura esperada por canción en `cancioneros_fe_viva.json`:**
   ```json
   {
     "id": "001",
     "numero": "1",
     "titulo": "Título de la Canción",
     "autor": "Autor (opcional)",
     "estrofas": [
       "Primera estrofa de la canción...",
       "Coro de la canción..."
     ]
   }
   ```
3. **Respaldo de configuración:** Desde **`Datos / JSON`**, utiliza **`Exportar Respaldo Completo (.json)`** para guardar tu cola de servicio, fondos y preferencias visuales.

---

<div align="center">

Desarrollado para el ministerio audiovisual de **Tabernáculo Fe Viva** ✨  
*«Todo lo que hagáis, hacedlo de corazón, como para el Señor...» — Colosenses 3:23*

</div>
