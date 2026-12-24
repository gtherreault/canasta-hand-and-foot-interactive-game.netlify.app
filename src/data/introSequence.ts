import { Language } from '../types/canasta';

export type IntroSlideId = 'gurus' | 'experts' | 'intermediates' | 'beginners' | 'all_players';

export type IntroPhase = 'logo' | 'slides' | 'done';

export interface IntroSlideConfig {
  id: IntroSlideId;
  imageSrc: string;
  durationMs: number;
  accentClass: string;
  borderAccentClass: string;
  labels: Record<Language, string>;
  alt: string;
}

export const INTRO_LOGO_IMAGE_SRC =
  '/assets/aistudio/95441706-B788-43AC-B7D7-7BB880AD11EB_e6114af4.png';

export const INTRO_LOGO_DURATION_MS = 2600;
export const INTRO_SLIDE_DURATION_MS = 3200;
export const INTRO_FINAL_AUTO_CONTINUE_MS = 10_000;

export const INTRO_LOGO_MESSAGES: Record<Language, readonly string[]> = {
  en: [
    'Setting up the card table...',
    'Preparing 104-card decks & jokers...',
    'Gathering the 16 Rimouski players...',
    'Ready for Canasta Hand and Foot!',
  ],
  fr: [
    'Préparation de la table de jeu...',
    'Préparation des paquets de 104 cartes...',
    'Rassemblement des 16 joueurs de Rimouski...',
    'Prêt pour Canasta Main et Pied !',
  ],
  es: [
    'Preparando la mesa de cartas...',
    'Preparando mazos de 104 cartas y comodines...',
    'Reuniendo a los 16 jugadores...',
    '¡Listo para Canasta Mano y Pie!',
  ],
  de: [
    'Kartentisch wird vorbereitet...',
    '104-Karten-Decks und Joker werden gemischt...',
    'Die 16 Spieler versammeln sich...',
    'Bereit für Canasta Hand und Fuß!',
  ],
  it: [
    'Preparazione del tavolo da gioco...',
    'Preparazione dei mazzi da 104 carte...',
    'Raduno dei 16 giocatori...',
    'Pronti per Canasta Mano e Piede!',
  ],
};

export const INTRO_SLIDES: readonly IntroSlideConfig[] = [
  {
    id: 'gurus',
    imageSrc: '/assets/aistudio/IMG_1201_721b9802.jpeg',
    durationMs: INTRO_SLIDE_DURATION_MS,
    accentClass: 'text-amber-200',
    borderAccentClass: 'border-amber-300/45',
    labels: {
      en: 'Gurus',
      fr: 'Gurus',
      es: 'Gurús',
      de: 'Gurus',
      it: 'Guru',
    },
    alt: 'Canasta Gurus group portrait',
  },
  {
    id: 'experts',
    imageSrc: '/assets/aistudio/IMG_1203_4344a498.png',
    durationMs: INTRO_SLIDE_DURATION_MS,
    accentClass: 'text-sky-200',
    borderAccentClass: 'border-sky-300/45',
    labels: {
      en: 'Experts',
      fr: 'Experts',
      es: 'Expertos',
      de: 'Experten',
      it: 'Esperti',
    },
    alt: 'Canasta Experts group portrait',
  },
  {
    id: 'intermediates',
    imageSrc: '/assets/aistudio/IMG_1204_e35777e6.png',
    durationMs: INTRO_SLIDE_DURATION_MS,
    accentClass: 'text-emerald-200',
    borderAccentClass: 'border-emerald-300/45',
    labels: {
      en: 'Intermediates',
      fr: 'Intermédiaires',
      es: 'Intermedios',
      de: 'Fortgeschrittene',
      it: 'Intermedi',
    },
    alt: 'Canasta Intermediates group portrait',
  },
  {
    id: 'beginners',
    imageSrc: '/assets/aistudio/IMG_1205_5e565dab.png',
    durationMs: INTRO_SLIDE_DURATION_MS,
    accentClass: 'text-rose-200',
    borderAccentClass: 'border-rose-300/45',
    labels: {
      en: 'Beginners',
      fr: 'Débutants',
      es: 'Principiantes',
      de: 'Anfänger',
      it: 'Principianti',
    },
    alt: 'Canasta Beginners group portrait',
  },
  {
    id: 'all_players',
    imageSrc: '/assets/aistudio/IMG_1206_644a398e.png',
    durationMs: INTRO_SLIDE_DURATION_MS,
    accentClass: 'text-amber-200',
    borderAccentClass: 'border-amber-300/55',
    labels: {
      en: 'All 16 Players',
      fr: 'Les 16 Joueurs',
      es: 'Los 16 Jugadores',
      de: 'Alle 16 Spieler',
      it: 'Tutti i 16 Giocatori',
    },
    alt: 'All 16 Canasta players group portrait',
  },
];

export interface IntroStepState {
  phase: IntroPhase;
  slideIndex: number;
}

export function isFinalIntroSlide(slideIndex: number, totalSlides: number = INTRO_SLIDES.length): boolean {
  return slideIndex >= totalSlides - 1;
}

export function getNextIntroStep(
  state: IntroStepState,
  totalSlides: number = INTRO_SLIDES.length
): IntroStepState {
  if (state.phase === 'logo') {
    return totalSlides > 0 ? { phase: 'slides', slideIndex: 0 } : { phase: 'done', slideIndex: 0 };
  }
  if (state.phase === 'slides') {
    if (state.slideIndex < totalSlides - 1) {
      return { phase: 'slides', slideIndex: state.slideIndex + 1 };
    }
    // After the final slide's auto-continue window, proceed cleanly into the main app (never restart).
    return { phase: 'done', slideIndex: Math.max(0, totalSlides - 1) };
  }
  return { phase: 'done', slideIndex: state.slideIndex };
}

export function getIntroLabel(slide: IntroSlideConfig, lang: Language): string {
  return slide.labels[lang] ?? slide.labels.en;
}

export function getIntroContinueLabel(lang: Language): string {
  switch (lang) {
    case 'fr':
      return 'Continuer';
    case 'es':
      return 'Continuar';
    case 'de':
      return 'Weiter';
    case 'it':
      return 'Continua';
    default:
      return 'Continue';
  }
}

export function getIntroSkipLabel(lang: Language): string {
  switch (lang) {
    case 'fr':
      return 'Passer';
    case 'es':
      return 'Saltar';
    case 'de':
      return 'Überspringen';
    case 'it':
      return 'Salta';
    default:
      return 'Skip';
  }
}

export function getIntroAutoContinueLabel(lang: Language, secondsRemaining: number): string {
  const secs = Math.max(1, Math.ceil(secondsRemaining));
  switch (lang) {
    case 'fr':
      return `Entrée automatique dans ${secs} s...`;
    case 'es':
      return `Entrando automáticamente en ${secs} s...`;
    case 'de':
      return `Automatischer Start in ${secs} s...`;
    case 'it':
      return `Avvio automatico tra ${secs} s...`;
    default:
      return `Entering app automatically in ${secs}s...`;
  }
}

export function shouldSkipIntroFromSearch(search: string): boolean {
  if (!search) return false;
  try {
    const params = new URLSearchParams(search);
    return params.get('autostart') === '1' || params.get('skipIntro') === '1';
  } catch {
    return false;
  }
}
