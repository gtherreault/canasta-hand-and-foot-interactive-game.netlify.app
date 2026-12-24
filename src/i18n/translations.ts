import { Language } from '../types/canasta';

export interface LanguageOption {
  code: Language;
  shortLabel: string;
  nativeName: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'en', shortLabel: 'EN', nativeName: 'English' },
  { code: 'fr', shortLabel: 'FR', nativeName: 'Français' },
  { code: 'es', shortLabel: 'ES', nativeName: 'Español' },
  { code: 'de', shortLabel: 'DE', nativeName: 'Deutsch' },
  { code: 'it', shortLabel: 'IT', nativeName: 'Italiano' },
] as const;

export function isSupportedLanguage(val: unknown): val is Language {
  return val === 'en' || val === 'fr' || val === 'es' || val === 'de' || val === 'it';
}

export interface CopyStrings {
  title: string;
  subtitle: string;
  startGame: string;
  resumeGame: string;
  rulesBtn: string;
  roundLabel: string;
  roundsWord: string;
  targetLabel: string;
  youTeam: string;
  oppTeam: string;
  usShort: string;
  themShort: string;
  yourTurnDraw: string;
  yourTurnPlay: string;
  waitingFor: string;
  pausedTag: string;
  drawTwo: string;
  takePile: string;
  meldBtn: string;
  discardBtn: string;
  undoBtn: string;
  saveBtn: string;
  savedBtn: string;
  quitBtn: string;
  hintBtn: string;
  tableBtn: string;
  pauseBtn: string;
  resumeBtn: string;
  clearSel: string;
  sortRankAsc: string;
  sortRankDesc: string;
  handLabel: string;
  footLabel: string;
  stock: string;
  discard: string;
  blocked: string;
  notInPlay: string;
  lastDiscardedBy: string;
  nowPlaying: string;
  opened: string;
  threshold: string;
  yourMelds: string;
  oppMelds: string;
  bothMelds: string;
  noMeldsYet: string;
  completedLabel: string;
  inProgressLabel: string;
  needCanastas: string;
  readyToGoOut: string;
  roundSummaryTitle: string;
  matchOverTitle: string;
  nextRound: string;
  playAgain: string;
  winnerLabel: string;
  drawMatchLabel: string;
  statsLabel: string;
  gamesWon: string;
  bestScore: string;
  chooseYourPlayer: string;
  yourName: string;
  enterYourName: string;
  tapSavedOrDefault: string;
  chooseThreePlayers: string;
  randomBtn: string;
  yourPartner: string;
  opponent1: string;
  opponent2: string;
  male: string;
  female: string;
  skillBeginner: string;
  skillIntermediate: string;
  skillExpert: string;
  skillGuru: string;
  roleBeginner: string;
  roleIntermediate: string;
  roleExpert: string;
  roleGuru: string;
  myPhoto: string;
  changeMyPhoto: string;
  defaultBtn: string;
  customPlayersPhotos: string;
  builtInRules: string;
  heroDescription: string;
  iphoneTip: string;
  meldedCardsPlus: string;
  negativePointsLine: string;
  detailedNegativesTitle: string;
  cut22Label: string;
  roundTotalLabel: string;
  cumulativeLabel: string;
  itemCol: string;
  unpickedFoot: string;
  emptyZeroPts: string;
  cardsWord: string;
  closeLabel: string;
  doneLabel: string;
  savePlayerBtn: string;
  createCustomPlayer: string;
  quitModalTitle: string;
  quitModalDesc: string;
  quitWithoutSaving: string;
  saveAndExit: string;
  keepPlaying: string;
}

export const COPY: Record<Language, CopyStrings> = {
  en: {
    title: 'Canasta • Hand & Foot',
    subtitle: 'Classic 2v2 · Rimouski Rules · 4 Rounds or 10,000 pts',
    startGame: 'Start Game',
    resumeGame: 'Resume Match',
    rulesBtn: 'Rules',
    roundLabel: 'Round',
    roundsWord: 'Rounds',
    targetLabel: 'Goal 10,000',
    youTeam: 'Your Team',
    oppTeam: 'Opponents',
    usShort: 'Us',
    themShort: 'Them',
    yourTurnDraw: 'Your turn — Draw 2 from your deck',
    yourTurnPlay: 'Your turn — Meld cards or Discard 1',
    waitingFor: 'is playing...',
    pausedTag: '(paused)',
    drawTwo: 'Draw 2',
    takePile: 'Take Pile',
    meldBtn: 'Meld',
    discardBtn: 'Discard 1',
    undoBtn: 'Undo',
    saveBtn: 'Save',
    savedBtn: 'Saved',
    quitBtn: 'Quit',
    hintBtn: 'Hint',
    tableBtn: 'Table',
    pauseBtn: 'Pause',
    resumeBtn: 'Resume',
    clearSel: 'Clear',
    sortRankAsc: 'Rank ↑',
    sortRankDesc: 'Rank ↓',
    handLabel: 'Hand',
    footLabel: 'Foot',
    stock: 'Your Deck',
    discard: 'Discard',
    blocked: 'Blocked (3)',
    notInPlay: 'Not in play',
    lastDiscardedBy: 'Last card discarded by',
    nowPlaying: 'Now Playing',
    opened: 'Opened',
    threshold: 'Open',
    yourMelds: 'Our Melds',
    oppMelds: 'Opp. Melds',
    bothMelds: 'Both',
    noMeldsYet: 'No melds on the table yet',
    completedLabel: 'Completed',
    inProgressLabel: 'In Progress',
    needCanastas: 'Need 3 Pure + 3 Impure',
    readyToGoOut: 'Ready to Go Out!',
    roundSummaryTitle: 'Round Complete',
    matchOverTitle: 'Match Complete',
    nextRound: 'Start Next Round',
    playAgain: 'Play New Match',
    winnerLabel: 'Winner',
    drawMatchLabel: 'Match Tied!',
    statsLabel: 'Career',
    gamesWon: 'Won',
    bestScore: 'Best',
    chooseYourPlayer: 'Choose Your Player',
    yourName: 'Your Name:',
    enterYourName: 'Enter your name...',
    tapSavedOrDefault: 'Select your player avatar:',
    chooseThreePlayers: 'Team Setup (2 vs 2)',
    randomBtn: 'Random',
    yourPartner: 'Your Partner',
    opponent1: 'Opponent 1',
    opponent2: 'Opponent 2',
    male: 'Male',
    female: 'Female',
    skillBeginner: 'Beginner',
    skillIntermediate: 'Intermediate',
    skillExpert: 'Expert',
    skillGuru: 'Guru',
    roleBeginner: 'Casual',
    roleIntermediate: 'Teacher',
    roleExpert: 'Expert',
    roleGuru: 'Grandmaster',
    myPhoto: 'My Photo',
    changeMyPhoto: 'Change My Photo',
    defaultBtn: 'Default',
    customPlayersPhotos: 'Custom Players & Photos',
    builtInRules: 'Built-In Rimouski Rules',
    heroDescription:
      'Play a complete 2v2 Hand & Foot Canasta match built for iPhone thumb control, powered by every rule from your scoring sheet: 50–190 opening thresholds, Pure & Impure Canastas, Classique, and per-player Foot bonuses.',
    iphoneTip:
      'iPhone tip: Tap Share → Add to Home Screen in Safari for full-screen native-style play.',
    meldedCardsPlus: 'Melded Cards (+)',
    negativePointsLine: 'Negative Points (Hand/Foot)',
    detailedNegativesTitle: 'Detailed Negative Points (Cards Left in Hand & Foot)',
    cut22Label: 'Cut 22 (+100 / p)',
    roundTotalLabel: 'Round Total',
    cumulativeLabel: 'Cumulative',
    itemCol: 'Item',
    unpickedFoot: 'Unpicked Foot',
    emptyZeroPts: 'Empty (0 pts)',
    cardsWord: 'cards',
    closeLabel: 'Close',
    doneLabel: 'Done',
    savePlayerBtn: 'Save Player',
    createCustomPlayer: 'Create Custom Player',
    quitModalTitle: 'Quit Current Game?',
    quitModalDesc:
      'Exit without saving your current progress, or save so you can resume this match later?',
    quitWithoutSaving: 'Quit Without Saving',
    saveAndExit: 'Save & Exit to Menu',
    keepPlaying: 'Keep Playing',
  },
  fr: {
    title: 'Canasta • Hand & Foot',
    subtitle: 'Classique 2c2 · Règles Rimouski · 4 Manches ou 10 000 pts',
    startGame: 'Démarrer Match',
    resumeGame: 'Reprendre la Partie',
    rulesBtn: 'Règles',
    roundLabel: 'Manche',
    roundsWord: 'Manches',
    targetLabel: 'But 10 000',
    youTeam: 'Votre Équipe',
    oppTeam: 'Adversaires',
    usShort: 'Nous',
    themShort: 'Eux',
    yourTurnDraw: 'Votre tour — Pigez 2 de votre paquet',
    yourTurnPlay: 'Votre tour — Étalez ou Défaussez 1',
    waitingFor: 'joue...',
    pausedTag: '(en pause)',
    drawTwo: 'Piger 2',
    takePile: 'Prendre Pile',
    meldBtn: 'Étaler',
    discardBtn: 'Défausser 1',
    undoBtn: 'Annuler',
    saveBtn: 'Sauver',
    savedBtn: 'Sauvé',
    quitBtn: 'Quitter',
    hintBtn: 'Conseil',
    tableBtn: 'Table',
    pauseBtn: 'Pause',
    resumeBtn: 'Reprendre',
    clearSel: 'Effacer',
    sortRankAsc: 'Rang ↑',
    sortRankDesc: 'Rang ↓',
    handLabel: 'Main',
    footLabel: 'Pied',
    stock: 'Votre Paquet',
    discard: 'Défausse',
    blocked: 'Bloquée (3)',
    notInPlay: 'Hors jeu',
    lastDiscardedBy: 'Dernière défausse par',
    nowPlaying: 'En train de jouer',
    opened: 'Descendu',
    threshold: 'Seuil',
    yourMelds: 'Nos Jeux',
    oppMelds: 'Jeux Adv.',
    bothMelds: 'Les deux',
    noMeldsYet: 'Aucun étalement sur la table',
    completedLabel: 'Complétées',
    inProgressLabel: 'En cours',
    needCanastas: 'Requis : 3 Pure + 3 Impure',
    readyToGoOut: 'Prêt pour Sortie !',
    roundSummaryTitle: 'Fin de Manche',
    matchOverTitle: 'Partie Terminée',
    nextRound: 'Manche Suivante',
    playAgain: 'Nouvelle Partie',
    winnerLabel: 'Gagnant',
    drawMatchLabel: 'Égalité !',
    statsLabel: 'Bilan',
    gamesWon: 'Gagnées',
    bestScore: 'Record',
    chooseYourPlayer: 'Votre profil de joueur',
    yourName: 'Votre nom :',
    enterYourName: 'Entrez votre nom...',
    tapSavedOrDefault: 'Sélectionnez votre avatar joueur :',
    chooseThreePlayers: 'Équipes (2 contre 2)',
    randomBtn: 'Aléatoire',
    yourPartner: 'Partenaire',
    opponent1: 'Adversaire 1',
    opponent2: 'Adversaire 2',
    male: 'Homme',
    female: 'Femme',
    skillBeginner: 'Débutant',
    skillIntermediate: 'Intermédiaire',
    skillExpert: 'Expert',
    skillGuru: 'Guru',
    roleBeginner: 'Détente',
    roleIntermediate: 'Professeur',
    roleExpert: 'Expert',
    roleGuru: 'Grand Maître',
    myPhoto: 'Ma photo',
    changeMyPhoto: 'Changer ma photo',
    defaultBtn: 'Défaut',
    customPlayersPhotos: 'Joueurs & Photos',
    builtInRules: 'Barème Officiel Intégré',
    heroDescription:
      'Jouez une vraie partie de Canasta Hand & Foot optimisée pour iPhone, fidèle au barème de votre feuille de pointage : seuils dynamiques (50 à 190 pts), Canastas Pures/Impures, Classique et bonus Pied.',
    iphoneTip:
      'Astuce iPhone : Dans Safari, touchez Partager → Sur l’écran d’accueil pour jouer en plein écran.',
    meldedCardsPlus: 'Cartes étalées (+)',
    negativePointsLine: 'Points négatifs (Main/Pied)',
    detailedNegativesTitle: 'Détail des points négatifs (Main & Pied)',
    cut22Label: 'Coupe 22 (+100 / j)',
    roundTotalLabel: 'Total Manche',
    cumulativeLabel: 'Cumulatif',
    itemCol: 'Critère',
    unpickedFoot: 'Pied non pris',
    emptyZeroPts: '0 carte (0 pt)',
    cardsWord: 'cartes',
    closeLabel: 'Fermer',
    doneLabel: 'Terminé',
    savePlayerBtn: 'Enregistrer',
    createCustomPlayer: 'Ajouter un joueur personnalisé',
    quitModalTitle: 'Quitter la partie ?',
    quitModalDesc:
      'Voulez-vous quitter sans sauvegarder votre progression actuelle, ou sauvegarder pour continuer plus tard ?',
    quitWithoutSaving: 'Quitter sans sauvegarder',
    saveAndExit: 'Sauvegarder et quitter',
    keepPlaying: 'Continuer la partie',
  },
  es: {
    title: 'Canasta • Hand & Foot',
    subtitle: 'Clásico 2v2 · Reglas Rimouski · 4 Rondas o 10,000 pts',
    startGame: 'Iniciar Partida',
    resumeGame: 'Reanudar Partida',
    rulesBtn: 'Reglas',
    roundLabel: 'Ronda',
    roundsWord: 'Rondas',
    targetLabel: 'Meta 10,000',
    youTeam: 'Tu Equipo',
    oppTeam: 'Rivales',
    usShort: 'Nosotros',
    themShort: 'Ellos',
    yourTurnDraw: 'Tu turno — Roba 2 de tu mazo',
    yourTurnPlay: 'Tu turno — Baja cartas o Descarta 1',
    waitingFor: 'está jugando...',
    pausedTag: '(en pausa)',
    drawTwo: 'Robar 2',
    takePile: 'Tomar Pila',
    meldBtn: 'Bajar',
    discardBtn: 'Descartar 1',
    undoBtn: 'Deshacer',
    saveBtn: 'Guardar',
    savedBtn: 'Guardado',
    quitBtn: 'Salir',
    hintBtn: 'Consejo',
    tableBtn: 'Mesa',
    pauseBtn: 'Pausa',
    resumeBtn: 'Reanudar',
    clearSel: 'Limpiar',
    sortRankAsc: 'Rango ↑',
    sortRankDesc: 'Rango ↓',
    handLabel: 'Mano',
    footLabel: 'Pie',
    stock: 'Tu Mazo',
    discard: 'Descarte',
    blocked: 'Bloqueada (3)',
    notInPlay: 'Fuera de juego',
    lastDiscardedBy: 'Última carta descartada por',
    nowPlaying: 'Jugando ahora',
    opened: 'Abierto',
    threshold: 'Abrir',
    yourMelds: 'Nuestros Juegos',
    oppMelds: 'Juegos Riv.',
    bothMelds: 'Ambos',
    noMeldsYet: 'Aún no hay juegos en la mesa',
    completedLabel: 'Completadas',
    inProgressLabel: 'En progreso',
    needCanastas: 'Faltan: 3 Puras + 3 Impuras',
    readyToGoOut: '¡Listo para cerrar!',
    roundSummaryTitle: 'Ronda Completada',
    matchOverTitle: 'Partida Terminada',
    nextRound: 'Siguiente Ronda',
    playAgain: 'Jugar de Nuevo',
    winnerLabel: 'Ganador',
    drawMatchLabel: '¡Empate!',
    statsLabel: 'Historial',
    gamesWon: 'Ganadas',
    bestScore: 'Mejor',
    chooseYourPlayer: 'Elige tu jugador',
    yourName: 'Tu nombre:',
    enterYourName: 'Escribe tu nombre...',
    tapSavedOrDefault: 'Selecciona tu avatar de jugador:',
    chooseThreePlayers: 'Equipos (2 vs 2)',
    randomBtn: 'Aleatorio',
    yourPartner: 'Tu Pareja',
    opponent1: 'Rival 1',
    opponent2: 'Rival 2',
    male: 'Hombre',
    female: 'Mujer',
    skillBeginner: 'Principiante',
    skillIntermediate: 'Intermedio',
    skillExpert: 'Experto',
    skillGuru: 'Guru',
    roleBeginner: 'Casual',
    roleIntermediate: 'Profesor',
    roleExpert: 'Experto',
    roleGuru: 'Gran Maestro',
    myPhoto: 'Mi foto',
    changeMyPhoto: 'Cambiar foto',
    defaultBtn: 'Defecto',
    customPlayersPhotos: 'Jugadores y Fotos',
    builtInRules: 'Reglas Oficiales Rimouski',
    heroDescription:
      'Juega una partida completa de Canasta Hand & Foot 2v2 diseñada para móvil, con umbrales de apertura de 50 a 190 pts, Canastas Puras e Impuras, Classique y bonos por cortar 22.',
    iphoneTip:
      'Consejo iPhone: En Safari, toca Compartir → Añadir a pantalla de inicio para jugar a pantalla completa.',
    meldedCardsPlus: 'Cartas bajadas (+)',
    negativePointsLine: 'Puntos negativos (Mano/Pie)',
    detailedNegativesTitle: 'Detalle de puntos negativos (Mano y Pie)',
    cut22Label: 'Corte 22 (+100 / j)',
    roundTotalLabel: 'Total Ronda',
    cumulativeLabel: 'Acumulado',
    itemCol: 'Concepto',
    unpickedFoot: 'Pie sin tomar',
    emptyZeroPts: 'Vacío (0 pts)',
    cardsWord: 'cartas',
    closeLabel: 'Cerrar',
    doneLabel: 'Listo',
    savePlayerBtn: 'Guardar jugador',
    createCustomPlayer: 'Crear jugador personalizado',
    quitModalTitle: '¿Salir de la partida?',
    quitModalDesc:
      '¿Quieres salir sin guardar tu progreso actual, o guardar para continuar más tarde?',
    quitWithoutSaving: 'Salir sin guardar',
    saveAndExit: 'Guardar y salir al menú',
    keepPlaying: 'Seguir jugando',
  },
  de: {
    title: 'Canasta • Hand & Foot',
    subtitle: 'Klassik 2v2 · Rimouski-Regeln · 4 Runden oder 10.000 Pkt.',
    startGame: 'Match starten',
    resumeGame: 'Spiel Fortsetzen',
    rulesBtn: 'Regeln',
    roundLabel: 'Runde',
    roundsWord: 'Runden',
    targetLabel: 'Ziel 10.000',
    youTeam: 'Dein Team',
    oppTeam: 'Gegner',
    usShort: 'Wir',
    themShort: 'Gegner',
    yourTurnDraw: 'Dein Zug — Ziehe 2 von deinem Stapel',
    yourTurnPlay: 'Dein Zug — Auslegen oder 1 Abwerfen',
    waitingFor: 'spielt...',
    pausedTag: '(pausiert)',
    drawTwo: '2 Ziehen',
    takePile: 'Stapel nehmen',
    meldBtn: 'Auslegen',
    discardBtn: '1 Abwerfen',
    undoBtn: 'Rückgängig',
    saveBtn: 'Speichern',
    savedBtn: 'Gespeichert',
    quitBtn: 'Beenden',
    hintBtn: 'Tipp',
    tableBtn: 'Tisch',
    pauseBtn: 'Pause',
    resumeBtn: 'Weiter',
    clearSel: 'Leeren',
    sortRankAsc: 'Wert ↑',
    sortRankDesc: 'Wert ↓',
    handLabel: 'Hand',
    footLabel: 'Fuß',
    stock: 'Dein Stapel',
    discard: 'Ablage',
    blocked: 'Blockiert (3)',
    notInPlay: 'Nicht im Spiel',
    lastDiscardedBy: 'Zuletzt abgeworfen von',
    nowPlaying: 'Am Zug',
    opened: 'Eröffnet',
    threshold: 'Grenze',
    yourMelds: 'Unsere Meld.',
    oppMelds: 'Gegner Meld.',
    bothMelds: 'Beide',
    noMeldsYet: 'Noch keine Meldungen auf dem Tisch',
    completedLabel: 'Fertig',
    inProgressLabel: 'In Arbeit',
    needCanastas: 'Nötig: 3 Rein + 3 Gemischt',
    readyToGoOut: 'Bereit zum Beenden!',
    roundSummaryTitle: 'Runde Beendet',
    matchOverTitle: 'Spiel Beendet',
    nextRound: 'Nächste Runde',
    playAgain: 'Neues Spiel',
    winnerLabel: 'Gewinner',
    drawMatchLabel: 'Unentschieden!',
    statsLabel: 'Bilanz',
    gamesWon: 'Siege',
    bestScore: 'Bestwert',
    chooseYourPlayer: 'Wähle deinen Spieler',
    yourName: 'Dein Name:',
    enterYourName: 'Namen eingeben...',
    tapSavedOrDefault: 'Wähle deinen Spieler-Avatar:',
    chooseThreePlayers: 'Team-Aufstellung (2 vs 2)',
    randomBtn: 'Zufall',
    yourPartner: 'Dein Partner',
    opponent1: 'Gegner 1',
    opponent2: 'Gegner 2',
    male: 'Mann',
    female: 'Frau',
    skillBeginner: 'Anfänger',
    skillIntermediate: 'Fortgeschritten',
    skillExpert: 'Experte',
    skillGuru: 'Guru',
    roleBeginner: 'Freizeit',
    roleIntermediate: 'Lehrer',
    roleExpert: 'Experte',
    roleGuru: 'Großmeister',
    myPhoto: 'Mein Foto',
    changeMyPhoto: 'Foto ändern',
    defaultBtn: 'Standard',
    customPlayersPhotos: 'Spieler & Fotos',
    builtInRules: 'Integrierte Rimouski-Regeln',
    heroDescription:
      'Spiele eine komplette 2v2 Hand & Foot Canasta-Partie optimiert fürs Smartphone — mit 50–190 Eröffnungsgrenzen, Reinen & Gemischten Canastas, Classique und 22-Karten-Schnittbonus.',
    iphoneTip:
      'iPhone-Tipp: Tippe in Safari auf Teilen → Zum Home-Bildschirm für Vollbild-Modus.',
    meldedCardsPlus: 'Ausgelegte Karten (+)',
    negativePointsLine: 'Minuspunkte (Hand/Fuß)',
    detailedNegativesTitle: 'Details zu Minuspunkten (Hand & Fuß)',
    cut22Label: 'Schnitt 22 (+100 / Sp.)',
    roundTotalLabel: 'Rundensumme',
    cumulativeLabel: 'Gesamt',
    itemCol: 'Posten',
    unpickedFoot: 'Fuß nicht aufgenommen',
    emptyZeroPts: 'Leer (0 Pkt.)',
    cardsWord: 'Karten',
    closeLabel: 'Schließen',
    doneLabel: 'Fertig',
    savePlayerBtn: 'Spieler speichern',
    createCustomPlayer: 'Eigenen Spieler erstellen',
    quitModalTitle: 'Spiel beenden?',
    quitModalDesc:
      'Möchtest du ohne Speichern beenden oder speichern, um später weiterzuspielen?',
    quitWithoutSaving: 'Ohne Speichern beenden',
    saveAndExit: 'Speichern & zum Menü',
    keepPlaying: 'Weiterspielen',
  },
  it: {
    title: 'Canasta • Hand & Foot',
    subtitle: 'Classico 2v2 · Regole Rimouski · 4 Round o 10.000 pt',
    startGame: 'Inizia Partita',
    resumeGame: 'Riprendi Partita',
    rulesBtn: 'Regole',
    roundLabel: 'Round',
    roundsWord: 'Round',
    targetLabel: 'Meta 10.000',
    youTeam: 'La Tua Squadra',
    oppTeam: 'Avversari',
    usShort: 'Noi',
    themShort: 'Loro',
    yourTurnDraw: 'Tocca a te — Pesca 2 dal tuo mazzo',
    yourTurnPlay: 'Tocca a te — Cala carte o Scarta 1',
    waitingFor: 'sta giocando...',
    pausedTag: '(in pausa)',
    drawTwo: 'Pesca 2',
    takePile: 'Prendi Pozzo',
    meldBtn: 'Cala',
    discardBtn: 'Scarta 1',
    undoBtn: 'Annulla',
    saveBtn: 'Salva',
    savedBtn: 'Salvato',
    quitBtn: 'Esci',
    hintBtn: 'Aiuto',
    tableBtn: 'Tavolo',
    pauseBtn: 'Pausa',
    resumeBtn: 'Riprendi',
    clearSel: 'Pulisci',
    sortRankAsc: 'Valore ↑',
    sortRankDesc: 'Valore ↓',
    handLabel: 'Mano',
    footLabel: 'Piede',
    stock: 'Tuo Mazzo',
    discard: 'Scarti',
    blocked: 'Bloccato (3)',
    notInPlay: 'Fuori gioco',
    lastDiscardedBy: 'Ultima carta scartata da',
    nowPlaying: 'Sta giocando',
    opened: 'Aperto',
    threshold: 'Soglia',
    yourMelds: 'Nostre Calate',
    oppMelds: 'Calate Avv.',
    bothMelds: 'Entrambe',
    noMeldsYet: 'Nessuna calata sul tavolo',
    completedLabel: 'Completate',
    inProgressLabel: 'In corso',
    needCanastas: 'Servono: 3 Pure + 3 Impure',
    readyToGoOut: 'Pronto a chiudere!',
    roundSummaryTitle: 'Round Completato',
    matchOverTitle: 'Partita Terminata',
    nextRound: 'Prossimo Round',
    playAgain: 'Nuova Partita',
    winnerLabel: 'Vincitore',
    drawMatchLabel: 'Pareggio!',
    statsLabel: 'Statistiche',
    gamesWon: 'Vinte',
    bestScore: 'Record',
    chooseYourPlayer: 'Scegli il tuo giocatore',
    yourName: 'Il tuo nome:',
    enterYourName: 'Inserisci il nome...',
    tapSavedOrDefault: 'Seleziona il tuo avatar giocatore:',
    chooseThreePlayers: 'Squadre (2 vs 2)',
    randomBtn: 'Casuale',
    yourPartner: 'Tuo Partner',
    opponent1: 'Avversario 1',
    opponent2: 'Avversario 2',
    male: 'Uomo',
    female: 'Donna',
    skillBeginner: 'Principiante',
    skillIntermediate: 'Intermedio',
    skillExpert: 'Esperto',
    skillGuru: 'Guru',
    roleBeginner: 'Casuale',
    roleIntermediate: 'Insegnante',
    roleExpert: 'Esperto',
    roleGuru: 'Gran Maestro',
    myPhoto: 'La mia foto',
    changeMyPhoto: 'Cambia foto',
    defaultBtn: 'Predefinito',
    customPlayersPhotos: 'Giocatori e Foto',
    builtInRules: 'Regole Rimouski Integrate',
    heroDescription:
      'Gioca una partita completa di Canasta Hand & Foot 2v2 pensata per smartphone, con soglie di apertura 50–190 pt, Canaste Pure e Impure, Classique e bonus taglio 22.',
    iphoneTip:
      'Consiglio iPhone: In Safari tocca Condividi → Aggiungi alla schermata Home per giocare a schermo intero.',
    meldedCardsPlus: 'Carte calate (+)',
    negativePointsLine: 'Punti negativi (Mano/Piede)',
    detailedNegativesTitle: 'Dettaglio punti negativi (Mano e Piede)',
    cut22Label: 'Taglio 22 (+100 / g)',
    roundTotalLabel: 'Totale Round',
    cumulativeLabel: 'Cumulativo',
    itemCol: 'Voce',
    unpickedFoot: 'Piede non preso',
    emptyZeroPts: 'Vuoto (0 pt)',
    cardsWord: 'carte',
    closeLabel: 'Chiudi',
    doneLabel: 'Fatto',
    savePlayerBtn: 'Salva giocatore',
    createCustomPlayer: 'Crea giocatore personalizzato',
    quitModalTitle: 'Uscire dalla partita?',
    quitModalDesc:
      'Vuoi uscire senza salvare i progressi attuali, oppure salvare per riprendere più tardi?',
    quitWithoutSaving: 'Esci senza salvare',
    saveAndExit: 'Salva ed esci al menu',
    keepPlaying: 'Continua a giocare',
  },
};
