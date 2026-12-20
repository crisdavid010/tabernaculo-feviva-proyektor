/**
 * Tipos principales de Tabernáculo Fe Viva - ProPresenter Web
 */

export type PresentationCategory = 'cancion' | 'biblia' | 'mensaje' | 'anuncio';

export type BackgroundType = 'color' | 'gradient' | 'image' | 'video';

export type ProjectionMode = 'normal' | 'black' | 'clear-text' | 'logo';

export type TextAlignment = 'center' | 'left' | 'right';

export type TextPosition = 'center' | 'lower-third';

export type OutputStyle = 'standard' | 'lower-third' | 'chroma-green' | 'chroma-blue';

export type ProjectionFontCategory = 'biblia' | 'cancion' | 'titulo' | 'mono';

export type BuiltinFontFamilyOption =
  | 'sans'
  | 'display'
  | 'montserrat'
  | 'inter'
  | 'poppins'
  | 'raleway'
  | 'nunito'
  | 'oswald'
  | 'barlow-condensed'
  | 'bebas'
  | 'playfair'
  | 'merriweather'
  | 'lora'
  | 'eb-garamond'
  | 'newsreader'
  | 'roboto-slab'
  | 'bitter'
  | 'geist-mono';

/** Permite fuentes integradas del catálogo o fuentes locales cargadas (`custom:<id>`) */
export type FontFamilyOption = BuiltinFontFamilyOption | `custom:${string}`;

export interface CustomFontRecord {
  id: `custom:${string}`;
  label: string;
  familyName: string;
  category: ProjectionFontCategory;
  recommendedWeight: number;
  fileName: string;
  mediaId: string;
  createdAt: number;
}

export type TickerPosition = 'bottom' | 'top';

export type TickerSpeed = 'slow' | 'normal' | 'fast';

export type CountdownDisplayMode = 'corner' | 'center';

export type AppTab = 'live' | 'bible' | 'songbooks' | 'media' | 'editor' | 'settings';

export type SidebarMode = 'library' | 'rundown';

export type StorageBackend = 'localStorage' | 'indexedDB' | 'memory';

export interface SlideBackground {
  id: string;
  name: string;
  type: BackgroundType;
  /** Color CSS, linear-gradient CSS, URL de imagen o data URL */
  value: string;
  /** ID de medio almacenado en IndexedDB para videos/imágenes locales grandes */
  mediaId?: string;
  /** Miniatura compacta en data URL para vistas previas sin saturar localStorage */
  thumbnail?: string;
  /** Opacidad de la capa oscura (0 a 0.85) para asegurar contraste de texto */
  scrimOpacity: number;
  /** Indica si es un fondo preinstalado o cargado por el usuario */
  isCustom?: boolean;
}

export interface SlideItem {
  id: string;
  /** Etiqueta de sección: Estrofa 1, Coro, Puente, Salmo 23:1, etc. */
  label: string;
  text: string;
  /** Subtítulo o referencia bíblica opcional */
  subtitle?: string;
  /** Fondo individual opcional; si no se define, usa el de la presentación */
  backgroundOverride?: SlideBackground | null;
  /** Tamaño de fuente base en px a escala de 1280x720 (cq/relativo) */
  fontSize?: number;
  /** Si es true (o undefined cuando settings.autoFitEnabled es true), ajusta el texto automáticamente al contenedor */
  autoFit?: boolean;
  align?: TextAlignment;
  /** Posición vertical del bloque de texto (centrado o tercio inferior) */
  textPosition?: TextPosition;
  fontFamily?: FontFamilyOption;
  fontWeight?: number;
  parallelText?: string;
  parallelSubtitle?: string;
}

export interface Presentation {
  id: string;
  title: string;
  category: PresentationCategory;
  author?: string;
  defaultBackground: SlideBackground;
  slides: SlideItem[];
  updatedAt: string;
}

export type RundownItemType = 'presentation' | 'bible' | 'song' | 'announcement' | 'media';

export type MediaAssetKind = 'image' | 'video' | 'audio' | 'pdf';

export interface MediaAsset {
  id: string;
  name: string;
  kind: MediaAssetKind;
  mimeType: string;
  sizeBytes: number;
  /** ID del Blob almacenado en IndexedDB (evita llenar localStorage) */
  mediaId?: string;
  /** Cantidad de páginas renderizadas si es PDF */
  pageCount?: number;
  /** IDs en IndexedDB de cada página renderizada del PDF */
  pdfPageMediaIds?: string[];
  /** Duración en segundos para video o audio */
  duration?: number;
  /** Miniatura compacta en data URL opcional para vista rápida en librería */
  thumbnailDataUrl?: string;
  createdAt: number;
}

export interface VideoPlaybackState {
  mediaId: string | null;
  name: string;
  isPlaying: boolean;
  isLooping: boolean;
  volume: number;
  isMuted: boolean;
  currentTime: number;
  duration: number;
  seekNonce: number;
  seekTarget: number | null;
}

export interface AudioPlaybackState {
  mediaId: string | null;
  name: string;
  isPlaying: boolean;
  isLooping: boolean;
  volume: number;
  isMuted: boolean;
  currentTime: number;
  duration: number;
}

export interface NextPreviewInfo {
  label: string;
  text: string;
  kind: 'slide' | 'verse' | 'stanza' | 'pdf' | 'media' | 'rundown';
  subtitle?: string;
  background?: SlideBackground;
  slide?: SlideItem | null;
}

export interface RundownItem {
  id: string;
  type: RundownItemType;
  title: string;
  subtitle?: string;
  /** ID de la presentación vinculada en la librería cuando aplica */
  presentationId?: string;
  /** Índice inicial de diapositiva al lanzar */
  slideIndex?: number;
  /** Diapositivas autocontenidas para pasajes, canciones o avisos rápidos */
  slides?: SlideItem[];
  background?: SlideBackground;
  /** Referencia opcional a un archivo multimedia o página PDF */
  mediaAssetId?: string;
  mediaKind?: MediaAssetKind;
  pdfPageIndex?: number;
  createdAt: string;
}

export interface TickerConfig {
  enabled: boolean;
  text: string;
  position: TickerPosition;
  speed: TickerSpeed;
}

export interface CountdownConfig {
  /** Duración configurada por el operador (en segundos) */
  durationSeconds: number;
  /** Segundos restantes cuando está pausado o detenido */
  remainingSeconds: number;
  /** Marca de tiempo Unix (ms) de finalización mientras está corriendo */
  endsAt: number | null;
  isRunning: boolean;
  showOnProjection: boolean;
  displayMode: CountdownDisplayMode;
  label: string;
}

export interface AppSettings {
  churchName: string;
  subtitle: string;
  /** Data URL o ruta de archivo del logo del águila */
  logoUrl: string;
  isCustomLogo: boolean;
  defaultFontSize: number;
  defaultFontFamily: FontFamilyOption;
  /** Auto-ajuste real al tamaño de la ventana por defecto */
  autoFitEnabled?: boolean;
  /** Transición suave (fade) al cambiar de diapositiva o fondo */
  fadeEnabled?: boolean;
  fadeDurationMs?: number;
}

export interface LiveOutputState {
  activePresentationId: string | null;
  activeSlideIndex: number;
  mode: ProjectionMode;
  outputStyle?: OutputStyle;
  logoBackground: SlideBackground;
}

/** Estado completo persistido en localStorage y exportable a JSON */
export interface PersistedAppState {
  version: number;
  presentations: Presentation[];
  rundown: RundownItem[];
  customBackgrounds: SlideBackground[];
  /** Solo metadatos multimedia; los archivos pesados viven en IndexedDB */
  mediaAssets?: MediaAsset[];
  settings: AppSettings;
  ticker: TickerConfig;
  countdown: CountdownConfig;
  live: LiveOutputState;
  selectedPresentationId: string | null;
  updatedAt: number;
}

/** Estado único centralizado de proyección en vivo (sincronizado con feviva_live_state) */
export interface LiveProjectionState {
  title: string;
  subtitle: string;
  text: string;
  reference: string;
  backgroundUrl: string;
  displayMode: ProjectionMode;
  outputStyle?: OutputStyle;
  tickerText: string;
  timer: CountdownConfig;
  /** ID exacto de la diapositiva, versículo o estrofa activa en vivo */
  activeSlideId: string | null;
  activePresentationId: string | null;
  activeSlideIndex: number;
  /** Tipo de contenido multimedia activo */
  mediaKind?: 'slide' | 'image' | 'video' | 'pdf';
  /** Estado sincronizado del video en proyector */
  video?: VideoPlaybackState | null;
  /** Referencia de página PDF activa */
  pdfPage?: {
    assetId: string;
    name: string;
    pageIndex: number;
    pageCount: number;
    mediaId: string;
  } | null;
  /** Silencio global (mutear video y audio en vivo) */
  allMuted?: boolean;
  /** Transición suave fade al cambiar diapositiva o fondo */
  transitionEnabled?: boolean;
  transitionDurationMs?: number;
  /** Información de vista previa del siguiente elemento */
  nextItem?: NextPreviewInfo | null;
  /** Tipografía y peso efectivos sincronizados para ventana secundaria / OBS */
  fontFamily?: FontFamilyOption;
  fontWeight?: number;
  /** Metadatos de fuente local personalizada si la diapositiva activa usa una */
  customFont?: CustomFontRecord | null;
  /** Datos completos para fidelidad visual de fondo, fuente, alineación y logo */
  slide: SlideItem | null;
  background: SlideBackground;
  logoBackground: SlideBackground;
  settings: AppSettings;
  ticker: TickerConfig;
  timestamp: number;
}

/** Alias de compatibilidad para el payload sincronizado */
export type SyncProjectionPayload = LiveProjectionState;

export interface SyncMessage {
  type:
    | 'STATE_UPDATE'
    | 'REQUEST_STATE'
    | 'REQUEST_MEDIA'
    | 'MEDIA_DATA'
    | 'REQUEST_FONT'
    | 'FONT_DATA'
    | 'PING'
    | 'PONG';
  payload?: LiveProjectionState;
  mediaId?: string;
  mediaType?: 'image' | 'video';
  fontRecord?: CustomFontRecord;
  dataUrl?: string;
  buffer?: ArrayBuffer;
  mimeType?: string;
  senderId: string;
  timestamp: number;
}

/** Estructura normalizada interna para el módulo bíblico RV1960 */
export interface BibleVerse {
  verse: number;
  text: string;
}

export interface BibleChapter {
  chapter: number;
  verses: BibleVerse[];
}

export interface BibleBook {
  abbrev: string;
  name: string;
  testament: 'AT' | 'NT';
  chapters: BibleChapter[];
}

export interface BibleDataset {
  version: string;
  abbreviation?: string;
  church?: string;
  totalVerses?: number;
  name: string;
  isSample?: boolean;
  source?: 'fetch' | 'import' | 'sample';
  fileName?: string;
  loadedAt?: number;
  storageBackend?: StorageBackend;
  books: BibleBook[];
}

/** Estructura exacta de Cancioneros (.json) */
export interface SongItem {
  id: string;
  numero: number | string;
  titulo: string;
  autor?: string;
  estrofas: string[];
}

export interface Songbook {
  id: string;
  nombre: string;
  archivo_origen?: string;
  total_canciones?: number;
  canciones: SongItem[];
}

export interface SongbookDataset {
  iglesia?: string;
  version?: string;
  cancioneros: Songbook[];
  totalSongs: number;
  fileName?: string;
  loadedAt?: number;
  isSample?: boolean;
  storageBackend?: StorageBackend;
}
