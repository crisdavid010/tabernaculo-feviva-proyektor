import bgDawnCloudsImg from '../assets/images/bg_dawn_clouds_1797158076524.jpg';
import bgDawnHillsImg from '../assets/images/bg_dawn_hills_1797152068818.jpg';
import bgGoldenBokehImg from '../assets/images/bg_golden_bokeh_1797152068804.jpg';
import bgTempleGlowImg from '../assets/images/bg_heavenly_rays_1797158063796.jpg';
import bgHeavenlyRaysImg from '../assets/images/bg_heavenly_rays_sky_1797158075602.jpg';
import bgLightWaterImg from '../assets/images/bg_light_water_1797158065408.jpg';
import bgMinimalCrossImg from '../assets/images/bg_minimal_cross_clean_1797158075728.jpg';
import bgStarrySkyImg from '../assets/images/bg_starry_sky_1797158064420.jpg';
import bgWorshipLightImg from '../assets/images/bg_worship_light_1797152068618.jpg';
import eagleLogoImg from '../assets/images/eagle_emblem_tfv_1797152068030.jpg';
import type {
  AppSettings,
  CountdownConfig,
  Presentation,
  SlideBackground,
  TickerConfig,
} from '../types';

/** Ruta del emblema del águila preinstalado (el usuario puede reemplazarlo por un archivo local) */
export const DEFAULT_EAGLE_LOGO_URL = eagleLogoImg;

/** Fondo artístico SVG en tonos azul marino profundo y dorado cálido para proyección limpia */
const CELESTIAL_GOLD_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#040b18"/>
        <stop offset="52%" stop-color="#0a192f"/>
        <stop offset="100%" stop-color="#172d52"/>
      </linearGradient>
      <radialGradient id="halo" cx="50%" cy="32%" r="55%">
        <stop offset="0%" stop-color="#f3d06b" stop-opacity="0.34"/>
        <stop offset="38%" stop-color="#d4af37" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#0a192f" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="horizon" cx="50%" cy="100%" r="70%">
        <stop offset="0%" stop-color="#d4af37" stop-opacity="0.28"/>
        <stop offset="50%" stop-color="#112240" stop-opacity="0.12"/>
        <stop offset="100%" stop-color="#040b18" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#sky)"/>
    <rect width="1600" height="900" fill="url(#halo)"/>
    <rect width="1600" height="900" fill="url(#horizon)"/>
    <polygon points="800,100 540,900 1060,900" fill="#f3d06b" fill-opacity="0.04"/>
    <polygon points="800,100 220,900 1380,900" fill="#d4af37" fill-opacity="0.025"/>
    <path d="M0,740 Q400,660 800,720 T1600,690 L1600,900 L0,900 Z" fill="#071222" fill-opacity="0.58"/>
    <circle cx="800" cy="288" r="140" fill="none" stroke="#f3d06b" stroke-opacity="0.12" stroke-width="1.5"/>
    <circle cx="260" cy="180" r="1.8" fill="#f3d06b" fill-opacity="0.55"/>
    <circle cx="410" cy="110" r="1.4" fill="#ffffff" fill-opacity="0.45"/>
    <circle cx="1180" cy="140" r="2" fill="#f3d06b" fill-opacity="0.5"/>
    <circle cx="1340" cy="240" r="1.5" fill="#ffffff" fill-opacity="0.45"/>
    <circle cx="1010" cy="95" r="1.3" fill="#f3d06b" fill-opacity="0.4"/>
    <circle cx="620" cy="165" r="1.3" fill="#ffffff" fill-opacity="0.38"/>
  </svg>`
)}`;

/** Colección integrada de 10 fondos visuales con temática cristiana/religiosa */
export const PRESET_BACKGROUNDS: SlideBackground[] = [
  {
    id: 'bg-worship-light',
    name: 'Luz del Santuario',
    type: 'image',
    value: bgWorshipLightImg,
    scrimOpacity: 0.45,
  },
  {
    id: 'bg-dawn-hills',
    name: 'Amanecer en los Montes',
    type: 'image',
    value: bgDawnHillsImg,
    scrimOpacity: 0.42,
  },
  {
    id: 'bg-golden-bokeh',
    name: 'Destellos Dorados',
    type: 'image',
    value: bgGoldenBokehImg,
    scrimOpacity: 0.3,
  },
  {
    id: 'bg-minimal-cross',
    name: 'Cruz Minimalista',
    type: 'image',
    value: bgMinimalCrossImg,
    scrimOpacity: 0.3,
  },
  {
    id: 'bg-heavenly-rays',
    name: 'Rayos de Luz Celestial',
    type: 'image',
    value: bgHeavenlyRaysImg,
    scrimOpacity: 0.36,
  },
  {
    id: 'bg-dawn-clouds',
    name: 'Nubes al Amanecer',
    type: 'image',
    value: bgDawnCloudsImg,
    scrimOpacity: 0.32,
  },
  {
    id: 'bg-starry-sky',
    name: 'Cielo Estrellado',
    type: 'image',
    value: bgStarrySkyImg,
    scrimOpacity: 0.24,
  },
  {
    id: 'bg-light-water',
    name: 'Luz sobre el Agua',
    type: 'image',
    value: bgLightWaterImg,
    scrimOpacity: 0.3,
  },
  {
    id: 'bg-temple-glow',
    name: 'Templo en Penumbra',
    type: 'image',
    value: bgTempleGlowImg,
    scrimOpacity: 0.48,
  },
  {
    id: 'bg-svg-celestial-gold',
    name: 'Vigilia Azul y Oro',
    type: 'image',
    value: CELESTIAL_GOLD_SVG,
    scrimOpacity: 0.16,
  },
];

/** Gradientes clásicos y tonos sólidos complementarios */
export const CLASSIC_GRADIENT_BACKGROUNDS: SlideBackground[] = [
  {
    id: 'bg-grad-royal-navy',
    name: 'Azul Marino Profundo',
    type: 'gradient',
    value: 'linear-gradient(145deg, #091224 0%, #0F1D3A 52%, #1D3566 100%)',
    scrimOpacity: 0.1,
  },
  {
    id: 'bg-grad-night-gold',
    name: 'Noche y Oro',
    type: 'gradient',
    value: 'radial-gradient(circle at 50% 18%, #2B3A5E 0%, #16274B 48%, #091226 100%)',
    scrimOpacity: 0.15,
  },
  {
    id: 'bg-grad-solemn-wine',
    name: 'Vino Solemne',
    type: 'gradient',
    value: 'linear-gradient(160deg, #1B1026 0%, #2C142C 55%, #0F1D3A 100%)',
    scrimOpacity: 0.2,
  },
  {
    id: 'bg-color-navy',
    name: 'Marino Sólido',
    type: 'color',
    value: '#0F1D3A',
    scrimOpacity: 0,
  },
  {
    id: 'bg-color-midnight',
    name: 'Ébano de Proyección',
    type: 'color',
    value: '#070D19',
    scrimOpacity: 0,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  churchName: 'Tabernáculo Fe Viva',
  subtitle: 'ProPresenter Web',
  logoUrl: DEFAULT_EAGLE_LOGO_URL,
  isCustomLogo: false,
  defaultFontSize: 54,
  defaultFontFamily: 'sans',
  autoFitEnabled: true,
  fadeEnabled: true,
  fadeDurationMs: 320,
};

export const DEFAULT_TICKER: TickerConfig = {
  enabled: false,
  text: 'Bienvenidos a Tabernáculo Fe Viva · Culto de Oración miércoles 7:00 PM · Escuela Bíblica domingos 9:30 AM · Síguenos en nuestras redes oficiales',
  position: 'bottom',
  speed: 'normal',
};

export const DEFAULT_COUNTDOWN: CountdownConfig = {
  durationSeconds: 300,
  remainingSeconds: 300,
  endsAt: null,
  isRunning: false,
  showOnProjection: false,
  displayMode: 'corner',
  label: 'Iniciamos en',
};

const nowIso = new Date().toISOString();

export const INITIAL_PRESENTATIONS: Presentation[] = [
  {
    id: 'pres-bienvenida',
    title: 'Bienvenida — Servicio Dominical',
    category: 'anuncio',
    author: 'Tabernáculo Fe Viva',
    defaultBackground: PRESET_BACKGROUNDS[2],
    updatedAt: nowIso,
    slides: [
      {
        id: 'bienv-1',
        label: 'Portada',
        text: 'Bienvenidos a Casa',
        subtitle: 'Tabernáculo Fe Viva',
        fontFamily: 'display',
        fontSize: 58,
      },
      {
        id: 'bienv-2',
        label: 'Lema',
        text: 'Pero los que esperan a Jehová tendrán nuevas fuerzas;\nlevantarán alas como las águilas.',
        subtitle: 'Isaías 40:31 (RV1960)',
        fontFamily: 'display',
        fontSize: 40,
      },
      {
        id: 'bienv-3',
        label: 'Anuncios',
        text: 'Miércoles 7:00 PM · Noche de Oración y Palabra\nViernes 7:30 PM · Reunión de Jóvenes\nDomingos 10:00 AM · Culto General',
        subtitle: 'Agenda Semanal',
        fontFamily: 'sans',
        fontSize: 38,
      },
    ],
  },
  {
    id: 'pres-grande-fidelidad',
    title: 'Grande es Tu Fidelidad',
    category: 'cancion',
    author: 'Himno Tradicional',
    defaultBackground: PRESET_BACKGROUNDS[0],
    updatedAt: nowIso,
    slides: [
      {
        id: 'gf-1',
        label: 'Estrofa 1',
        text: 'Oh Dios eterno, Tu misericordia\nni una sombra de duda tendrá;\nTu compasión y bondad nunca fallan\ny por los siglos el mismo serás.',
        fontSize: 44,
      },
      {
        id: 'gf-2',
        label: 'Coro',
        text: '¡Oh, Tu fidelidad! ¡Oh, Tu fidelidad!\nCada momento la veo en mí.\nNada me falta, pues todo provees,\n¡grande, Señor, es Tu fidelidad!',
        fontSize: 44,
      },
      {
        id: 'gf-3',
        label: 'Estrofa 2',
        text: 'La noche oscura, el sol y la luna,\nlas estaciones del año también,\nunen su canto cual fieles criaturas,\nporque eres bueno, por siempre eres fiel.',
        fontSize: 44,
      },
      {
        id: 'gf-4',
        label: 'Estrofa 3',
        text: 'Tú me perdonas, me impartes el gozo,\ntierno me guías por sendas de paz;\neres mi fuerza, mi fe, mi reposo,\ny por los siglos mi Padre serás.',
        fontSize: 44,
      },
      {
        id: 'gf-5',
        label: 'Coro Final',
        text: '¡Oh, Tu fidelidad! ¡Oh, Tu fidelidad!\nCada momento la veo en mí.\nNada me falta, pues todo provees,\n¡grande, Señor, es Tu fidelidad!',
        fontSize: 44,
      },
    ],
  },
  {
    id: 'pres-cuan-grande',
    title: 'Cuán Grande es Él',
    category: 'cancion',
    author: 'Himno Clásico',
    defaultBackground: PRESET_BACKGROUNDS[1],
    updatedAt: nowIso,
    slides: [
      {
        id: 'cg-1',
        label: 'Estrofa 1',
        text: 'Señor, mi Dios, al contemplar los cielos,\nel firmamento y las estrellas mil,\nal oír Tu voz en los potentes truenos\ny ver brillar el sol en su cenit:',
        fontSize: 44,
      },
      {
        id: 'cg-2',
        label: 'Coro',
        text: 'Mi corazón entona la canción:\n¡Cuán grande es Él! ¡Cuán grande es Él!\nMi corazón entona la canción:\n¡Cuán grande es Él! ¡Cuán grande es Él!',
        fontSize: 46,
      },
      {
        id: 'cg-3',
        label: 'Estrofa 2',
        text: 'Al recorrer los montes y los valles\ny ver las flores bellas al pasar,\nal escuchar el canto de las aves\ny el murmurar del claro manantial:',
        fontSize: 44,
      },
      {
        id: 'cg-4',
        label: 'Coro',
        text: 'Mi corazón entona la canción:\n¡Cuán grande es Él! ¡Cuán grande es Él!\nMi corazón entona la canción:\n¡Cuán grande es Él! ¡Cuán grande es Él!',
        fontSize: 46,
      },
    ],
  },
  {
    id: 'pres-renuevame',
    title: 'Renuévame',
    category: 'cancion',
    author: 'Alabanza Contemporánea',
    defaultBackground: PRESET_BACKGROUNDS[4],
    updatedAt: nowIso,
    slides: [
      {
        id: 'ren-1',
        label: 'Coro',
        text: 'Renuévame, Señor Jesús,\nya no quiero ser igual.\nRenuévame, Señor Jesús,\npon en mí Tu corazón.',
        fontSize: 48,
      },
      {
        id: 'ren-2',
        label: 'Estrofa',
        text: 'Porque todo lo que hay dentro de mí\nnecesita ser cambiado, Señor;\nporque todo lo que hay dentro de mi corazón\nnecesita más de Ti.',
        fontSize: 44,
      },
    ],
  },
  {
    id: 'pres-salmo-23',
    title: 'Salmo 23:1-6 (RV1960)',
    category: 'biblia',
    author: 'Reina-Valera 1960',
    defaultBackground: PRESET_BACKGROUNDS[1],
    updatedAt: nowIso,
    slides: [
      {
        id: 's23-1',
        label: 'Salmo 23:1-2',
        text: 'Jehová es mi pastor; nada me faltará.\nEn lugares de delicados pastos me hará descansar;\njunto a aguas de reposo me pastoreará.',
        subtitle: 'Salmos 23:1-2 · RV1960',
        fontFamily: 'display',
        fontSize: 40,
      },
      {
        id: 's23-2',
        label: 'Salmo 23:3',
        text: 'Confortará mi alma;\nme guiará por sendas de justicia\npor amor de su nombre.',
        subtitle: 'Salmos 23:3 · RV1960',
        fontFamily: 'display',
        fontSize: 42,
      },
      {
        id: 's23-3',
        label: 'Salmo 23:4',
        text: 'Aunque ande en valle de sombra de muerte,\nno temeré mal alguno, porque tú estarás conmigo;\ntu vara y tu cayado me infundirán aliento.',
        subtitle: 'Salmos 23:4 · RV1960',
        fontFamily: 'display',
        fontSize: 38,
      },
      {
        id: 's23-4',
        label: 'Salmo 23:5',
        text: 'Aderezas mesa delante de mí\nen presencia de mis angustiadores;\nunges mi cabeza con aceite; mi copa está rebosando.',
        subtitle: 'Salmos 23:5 · RV1960',
        fontFamily: 'display',
        fontSize: 38,
      },
      {
        id: 's23-5',
        label: 'Salmo 23:6',
        text: 'Ciertamente el bien y la misericordia me seguirán\ntodos los días de mi vida,\ny en la casa de Jehová moraré por largos días.',
        subtitle: 'Salmos 23:6 · RV1960',
        fontFamily: 'display',
        fontSize: 38,
      },
    ],
  },
  {
    id: 'pres-ofrendas',
    title: 'Tiempo de Ofrendas y Diezmos',
    category: 'mensaje',
    author: 'Tabernáculo Fe Viva',
    defaultBackground: PRESET_BACKGROUNDS[3],
    updatedAt: nowIso,
    slides: [
      {
        id: 'ofr-1',
        label: 'Título',
        text: 'Diezmos y Ofrendas',
        subtitle: 'Adoramos con generosidad',
        fontFamily: 'display',
        fontSize: 54,
      },
      {
        id: 'ofr-2',
        label: '2 Corintios 9:7',
        text: 'Cada uno dé como propuso en su corazón:\nno con tristeza, ni por necesidad,\nporque Dios ama al dador alegre.',
        subtitle: '2 Corintios 9:7 · RV1960',
        fontFamily: 'display',
        fontSize: 40,
      },
    ],
  },
];

export const CATEGORY_LABELS: Record<string, string> = {
  all: 'Todo',
  cancion: 'Canciones',
  biblia: 'Biblia',
  mensaje: 'Mensaje',
  anuncio: 'Anuncios',
};

export const INITIAL_RUNDOWN = [
  {
    id: 'run-1',
    type: 'presentation' as const,
    title: 'Bienvenida — Servicio Dominical',
    subtitle: '3 diapositivas · Anuncios',
    presentationId: 'pres-bienvenida',
    slideIndex: 0,
    createdAt: nowIso,
  },
  {
    id: 'run-2',
    type: 'presentation' as const,
    title: 'Grande es Tu Fidelidad',
    subtitle: '5 diapositivas · Himno',
    presentationId: 'pres-grande-fidelidad',
    slideIndex: 0,
    createdAt: nowIso,
  },
  {
    id: 'run-3',
    type: 'presentation' as const,
    title: 'Salmo 23:1-6 (RV1960)',
    subtitle: '5 diapositivas · Lectura bíblica',
    presentationId: 'pres-salmo-23',
    slideIndex: 0,
    createdAt: nowIso,
  },
  {
    id: 'run-4',
    type: 'presentation' as const,
    title: 'Tiempo de Ofrendas y Diezmos',
    subtitle: '2 diapositivas · Mensaje',
    presentationId: 'pres-ofrendas',
    slideIndex: 0,
    createdAt: nowIso,
  },
];
