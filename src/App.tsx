import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Layers,
  Volume2,
  VolumeX,
  ArrowUpDown,
  Sparkles,
  LogOut,
  Play,
  Bell,
  X,
  Eye,
  AlertTriangle,
  Pause,
  MessageCircleQuestion,
  Lightbulb,
  Save,
  Check,
  Camera,
  Users,
  RotateCcw,
  Shuffle,
  Undo2,
  UserPlus,
  Lock,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Trophy,
  BarChart3,
  Bot,
  FileSpreadsheet,
  Shield,
  SlidersHorizontal,
  Cloud,
  Plus,
  Wifi,
  MessageSquare,
  Palette,
  GraduationCap,
  Heart,
  Smartphone,
  RefreshCw,
  Compass,
  Share,
  PlusSquare,
  Zap,
} from 'lucide-react';
import { buildQuickGameSetup } from './utils/quickGame';
import { useLayoutMode } from './hooks/useLayoutMode';
import {
  getDefaultFallbackHumanName,
  getDefaultFallbackHumanProfile,
  isPlaceholderHumanName,
  resolveEffectiveHumanName,
  restoreInitialHumanSetup,
} from './utils/humanSetup';
import {
  HandCardSize,
  HandLayoutMode,
  LastCardTapState,
  computeCardDealArc,
  computeCardDealDelayMs,
  computeDealAnimationTotalMs,
  cycleHandCardSize,
  getHandCardOverlapClass,
  getHandCardSizeBadge,
  loadHandCardSize,
  loadHandLayoutMode,
  resolveCardTapSelection,
  saveHandCardSize,
  saveHandLayoutMode,
  shouldTriggerRoundDealAnimation,
  splitHandIntoTwoRows,
} from './utils/handDisplay';
import {
  buildRoundBannerScores,
  computeBannerItemDelayMs,
  formatSignedRoundPoints,
} from './utils/roundBanner';
import {
  User as FirebaseUser,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider, isSameOriginAuthDomain } from './firebase';
import {
  BUILTIN_BOT_TEAM_PRESETS,
  SavedTeamCategory,
  SavedTeamName,
  buildCombinedPairTeamName,
  findAnyBotComboTeamByName,
  findBuiltinBotTeamByMembers,
  findBuiltinBotTeamByName,
  findSavedTeamByName,
  getAllBotTeamNameOptions,
  getSavedBotTeamNames,
  getSavedHumanTeamNames,
  isLegacyNoveltyBotTeamName,
  loadSavedTeamNames,
  removePlayerFromSavedTeams,
  removeSavedTeamName,
  renamePlayerInSavedTeams,
  resolveBotPairTeamName,
  resolveSavedTeamLineupSelection,
  resolveTeamDisplayName,
  sanitizeTeamMemberNames,
  saveSavedTeamNames,
  updateSavedTeamById,
  upsertSavedTeamWithMembers,
  validateTableLineupNoDuplicates,
} from './data/savedTeams';
import {
  clearAllCloudFreshStartData,
  clearAllCloudMatchLogs,
  deleteCloudBotOverride,
  deleteCloudCupLeague,
  deleteCloudHumanPlayer,
  deleteCloudMatchLog,
  deleteCloudSavedTeam,
  loadAndMergeCloudCupLeagues,
  loadAndMergeCloudMatchLogs,
  loadAndMergeCloudRoster,
  purgeLegacyCloudDataBeforeFreshStart,
  upsertCloudBotOverride,
  upsertCloudCupLeague,
  upsertCloudHumanPlayer,
  upsertCloudMatchLog,
  upsertCloudSavedTeam,
} from './data/cloudSync';
import {
  executeLocalFreshStart,
  hasCompletedCloudFreshStartForUid,
  markCloudFreshStartCompletedForUid,
} from './data/freshStart';
import { QuickGameDifficultyModal } from './components/QuickGameDifficultyModal';
import {
  ActiveCupMatchContext,
  CupLeagueSeason,
  completeCupLeagueMatchAndAdvance,
  createDefaultQuickGameLeague,
  ensureDefaultQuickGameLeague,
  ensureQuickGameLeagueForDifficulty,
  findQuickLeagueForDifficulty,
  getNextHumanCupMatchContext,
  getQuickDifficultyLabel,
  isQuickGameLeague,
  loadCupLeagues,
  loadLastQuickDifficulty,
  readQuickLeagueOptOut,
  saveCupLeagues,
  saveLastQuickDifficulty,
  setQuickLeagueOptOut,
  syncUnplayedQuickLeagueHumanName,
} from './data/cupLeague';
import {
  buildMatchLogEntryFromGame,
  clearMatchLogsLocal,
  formatTeamLabelWithRoster,
  loadMatchLogs,
  loadSyncedMatchIds,
  markMatchIdRecordedInStandings,
  recordMatchLogIntoStandings,
  saveMatchLogs,
  saveSyncedMatchIds,
  upsertMatchLogEntry,
} from './data/matchLog';
import { loadHumanStandingsStore, saveHumanStandingsStore } from './data/botLeague';
import {
  BotSkillLevel,
  Card,
  DeckReshuffleEvent,
  GameState,
  HandSortOrder,
  HumanPlayerSetup,
  Language,
  MatchStats,
  Meld,
  Player,
  PlayerGender,
  PlayerHint,
  Rank,
  SavedCustomPlayer,
  TableActionEvent,
  TeamId,
} from './types/canasta';
import {
  appendTableAction,
  applyBonifieIfTriggered,
  assessPartnerGoOutWithThrees,
  canAddCardsToMeld,
  canLastFootCardLegallyFinish,
  canPickUpDiscardPile,
  canReshuffleDiscardPile,
  canTeamGoOut,
  computeStrategicHint,
  createInitialRoundState,
  drawCardsForPlayerDetailed,
  evaluateBotPartnerGoOutAnswer,
  executeBotTurn,
  finalizeRound,
  formatCardShort,
  getActivePile,
  getCardPoints,
  getExtendMeldBlockReason,
  getOpeningThreshold,
  getTeamCanastaCounts,
  getUnmeldedCardPenalty,
  groupSelectionIntoMelds,
  hasPlayerOpened,
  isPureCanasta,
  isThreeCard,
  isWildCard,
  placeOpeningMeldsOnTeamTable,
  reshuffleDiscardPileIntoPersonalDecks,
  resolveCutPhase,
  shufflePersonalDeck,
  sortCards,
  sortMeldsAscending,
  totalPersonalDeckCount,
} from './engine/canastaRules';
import { getStarterIndexForRound } from './engine/firstPlayerCut';
import { COPY, SUPPORTED_LANGUAGES, isSupportedLanguage } from './i18n/translations';
import { soundFx } from './utils/sound';
import {
  BOT_HIGHLIGHT_DURATION_MS,
  BOT_SPEED_DELAY_MS,
  BOT_SPEED_MODES,
  BotSpeedMode,
  BotTurnVisualHighlight,
  cycleBotSpeed,
  diffBotTurnHighlights,
  getBotSpeedLabel,
  getBotSpeedShortLabel,
  loadSavedBotSpeed,
  saveBotSpeed,
} from './utils/botTableFeedback';
import { PlayingCard } from './components/PlayingCard';
import { TeamBoardCard } from './components/TeamBoardCard';
import { RulesModal } from './components/RulesModal';
import { RoundSummaryModal } from './components/RoundSummaryModal';
import { CutDeckModal } from './components/CutDeckModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineBadge } from './components/OfflineBadge';
import { TableOverviewModal } from './components/TableOverviewModal';
import { ImpureMeldBuilderModal } from './components/ImpureMeldBuilderModal';
import { PlayerAvatar } from './components/PlayerAvatar';
import { AvatarPhotosModal } from './components/AvatarPhotosModal';
import { StandingsModal, recordCompletedMatch } from './components/StandingsModal';
import { AdminModal } from './components/AdminModal';
import { IntroSequenceOverlay } from './components/IntroSequenceOverlay';
import { MultiplayerLobbyModal } from './components/MultiplayerLobbyModal';
import {
  PassAndPlayPresetMatch,
  PassAndPlaySetupModal,
} from './components/PassAndPlaySetupModal';
import {
  PassAndPlayHandoffState,
  PassAndPlayShield,
} from './components/PassAndPlayShield';
import { TeamsManagerModal } from './components/TeamsManagerModal';
import { FeedbackModal } from './components/FeedbackModal';
import { ThemePickerModal } from './components/ThemePickerModal';
import { SupportDevelopmentModal } from './components/SupportDevelopmentModal';
import { AppRatingBar } from './components/AppRatingBar';
import {
  TableReactionKey,
  TableReactionRecipient,
  TableReactionToast,
  TableReactionsTrigger,
} from './components/TableReactionsBar';
import {
  CardBackThemeId,
  TableFeltThemeId,
  getCardBackTheme,
  loadSavedCardBackTheme,
  loadSavedCoachMode,
  loadSavedFeltTheme,
  saveCardBackTheme,
  saveCoachMode,
  saveFeltTheme,
} from './data/tableThemes';
import { isAdminFeedbackEmail } from './data/feedback';
import { ReleaseInfo, formatBuildCode, loadReleaseInfo } from './data/releaseInfo';
import { forceRefreshInstalledApp } from './utils/pwaUpdate';
import {
  IosShortcutMode,
  applyIosShortcutMode,
  getActiveIosShortcutMode,
} from './utils/iosShortcutMode';
import { computeHumanStarRank } from './data/humanRanking';
import { HumanStarRankBadge } from './components/HumanStarRankBadge';
import {
  ActiveMultiplayerSession,
  MultiplayerRoomDoc,
  PendingGoOutRequest as MpPendingGoOutRequest,
  applyMultiplayerCut22Submission,
  applyMultiplayerFirstPlayerCutSubmission,
  buildMultiplayerRoundState,
  cancelMultiplayerRoom,
  clearActiveMultiplayerSession,
  getSeatPerspective,
  isValidRoomCodeClient,
  leaveMultiplayerRoom,
  loadActiveMultiplayerSession,
  normalizeRoomCode,
  pauseMultiplayerRoom,
  previewMultiplayerRoom,
  pushRoomGameState,
  recordMatchToSharedTournament,
  rejoinOrResumeMultiplayerRoom,
  saveActiveMultiplayerSession,
  sendRoomReaction,
  shuffleMultiplayerPersonalDeck,
  startMultiplayerRoundAfterCut,
  submitMultiplayerCut22,
  submitMultiplayerFirstPlayerCut,
  subscribeToRoom,
} from './data/multiplayer';
import {
  resolveStartupLocalGame,
  shouldPersistLocalGame,
} from './data/multiplayerReconnect';
import {
  PassAndPlayMatchConfig,
  buildNextPassAndPlayRoundState,
  buildPassAndPlayRoundState,
  getFirstHumanSeatIndex,
  getNextPendingCut22HumanSeat,
  getNextPendingFirstCutHumanSeat,
  isPassAndPlayGame,
} from './data/passAndPlay';
import { shouldSkipIntroFromSearch } from './data/introSequence';
import { renamePlayerInStandingsStore } from './data/botLeague';
import jgLogo from './assets/images/jg_logo.webp';
import splashLogoImg from './assets/images/splash_logo.png';
import {
  getCombinedPlayerRoster,
  getDefaultAvatarIdForPlayer,
  getDefaultProfileByName,
  getDefaultProfilesForLanguage,
  getPlayerNameColorClass,
  getPlayerNameColorOnLightClass,
  getPronouns,
  getSavedPhotoForName,
  getSkillBadgeOnLightClasses,
  loadBotNameOverrides,
  loadSavedCustomPlayers,
  loadSavedPlayerPhotos,
  mapBuiltinNameToLanguage,
  normalizePlayerPhotoKey,
  normalizeSkillAvatarId,
  removeCustomPlayerFromList,
  renameBotInOverrides,
  resolvePlayerGender,
  resolvePlayerSkill,
  saveBotNameOverrides,
  saveCustomPlayers,
  savePlayerPhotos,
  setActiveBotNameOverrides,
  updateCustomPlayerInList,
} from './data/players';

const STORAGE_GAME_KEY = 'canasta_iphone_active_game_v1';
const STORAGE_STATS_KEY = 'canasta_iphone_stats_v1';
const STORAGE_LANG_KEY = 'canasta_iphone_lang_v1';
const STORAGE_PLAYER_KEY = 'canasta_iphone_player_v1';
const STORAGE_LINEUP_KEY = 'canasta_iphone_lineup_v1';
const STORAGE_TEAM_NAMES_KEY = 'canasta_iphone_team_names_v1';

function resolveDefaultBotTeamName(opp1: string, opp2: string): string {
  return resolveBotPairTeamName(opp1, opp2);
}

function reconcileBotLineup(
  humanName: string,
  lang: Language,
  customPlayers: readonly SavedCustomPlayer[],
  candidate?: [string, string, string] | null
): [string, string, string] {
  const humanNorm = humanName.trim().toLowerCase();
  const rosterNames = getCombinedPlayerRoster(lang, customPlayers).map((p) => p.name);
  const pool = rosterNames.filter((n) => n.toLowerCase() !== humanNorm);
  const picked: string[] = [];
  if (candidate) {
    for (const name of candidate) {
      const match = pool.find((p) => p.toLowerCase() === name.trim().toLowerCase());
      if (match && !picked.includes(match)) {
        picked.push(match);
      }
    }
  }
  for (const fallback of pool) {
    if (picked.length >= 3) break;
    if (!picked.includes(fallback)) picked.push(fallback);
  }
  return [picked[0], picked[1], picked[2]];
}

export default function App() {
  const initialInviteFromUrl = useMemo<{
    roomCode: string | null;
    seatIndex?: 0 | 1 | 2 | 3;
    playerName?: string;
  }>(() => {
    if (typeof window === 'undefined') return { roomCode: null };
    try {
      const sp = new URLSearchParams(window.location.search);
      const rawCode = sp.get('join') || sp.get('room');
      if (!rawCode) return { roomCode: null };
      const normalized = normalizeRoomCode(rawCode);
      if (!isValidRoomCodeClient(normalized)) return { roomCode: null };
      const rawSeat = sp.get('seat');
      const parsedSeat = rawSeat !== null ? Number(rawSeat) : NaN;
      const seatIndex =
        parsedSeat === 0 || parsedSeat === 1 || parsedSeat === 2 || parsedSeat === 3
          ? (parsedSeat as 0 | 1 | 2 | 3)
          : undefined;
      const rawPlayer = (sp.get('player') || '').trim().slice(0, 18);
      return {
        roomCode: normalized,
        seatIndex,
        playerName: rawPlayer || undefined,
      };
    } catch {
      return { roomCode: null };
    }
  }, []);
  const initialRoomCodeFromUrl = initialInviteFromUrl.roomCode;

  const [showIntroSequence, setShowIntroSequence] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? !initialRoomCodeFromUrl && !shouldSkipIntroFromSearch(window.location.search)
      : true
  );

  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LANG_KEY);
      return isSupportedLanguage(saved) ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  const [stats, setStats] = useState<MatchStats>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_STATS_KEY);
      if (raw) return JSON.parse(raw) as MatchStats;
    } catch {
      // ignore
    }
    return { gamesPlayed: 0, gamesWon: 0, bestScore: 0 };
  });

  const [savedGame, setSavedGame] = useState<GameState | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_GAME_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GameState;
        if (parsed && parsed.status && parsed.status !== 'TITLE_MENU') {
          const resolved = resolveStartupLocalGame(parsed, loadActiveMultiplayerSession());
          if (resolved.discardedPoisonedMultiplayerCopy) {
            localStorage.removeItem(STORAGE_GAME_KEY);
          }
          return resolved.localGame;
        }
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [savedPlayerPhotos, setSavedPlayerPhotos] = useState<Record<string, string>>(() =>
    loadSavedPlayerPhotos()
  );

  const [customPlayers, setCustomPlayers] = useState<SavedCustomPlayer[]>(() =>
    loadSavedCustomPlayers()
  );

  const [botNameOverrides, setBotNameOverrides] = useState<Record<string, string>>(() =>
    loadBotNameOverrides()
  );

  const [savedTeamNames, setSavedTeamNames] = useState<SavedTeamName[]>(() =>
    loadSavedTeamNames()
  );
  const [newBotTeamDraft, setNewBotTeamDraft] = useState('');
  const [teamNameFeedback, setTeamNameFeedback] = useState<string | null>(null);
  const [cloudUser, setCloudUser] = useState<FirebaseUser | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);

  const customPlayersRef = useRef<SavedCustomPlayer[]>(customPlayers);
  customPlayersRef.current = customPlayers;
  const savedTeamNamesRef = useRef<SavedTeamName[]>(savedTeamNames);
  savedTeamNamesRef.current = savedTeamNames;
  const botOverridesRef = useRef<Record<string, string>>(botNameOverrides);
  botOverridesRef.current = botNameOverrides;
  const lastSyncedUidRef = useRef<string | null>(null);

  const initialHumanRestore = useMemo(() => {
    const photos = loadSavedPlayerPhotos();
    const savedCustom = loadSavedCustomPlayers();
    let rawStoredPlayer: string | null = null;
    try {
      rawStoredPlayer = localStorage.getItem(STORAGE_PLAYER_KEY);
    } catch {
      rawStoredPlayer = null;
    }
    return restoreInitialHumanSetup({
      rawStoredPlayer,
      savedCustomPlayers: savedCustom,
      savedPhotos: photos,
    });
  }, []);
  const userExplicitlyPickedPlayerRef = useRef<boolean>(initialHumanRestore.explicitlySaved);
  const [humanSetup, setHumanSetup] = useState<HumanPlayerSetup>(() => initialHumanRestore.setup);

  // [West Opponent (Left), Partner (Your Team), East Opponent (Right)]
  const [selectedBots, setSelectedBots] = useState<[string, string, string]>(() => {
    const savedCustom = loadSavedCustomPlayers();
    const langDefs = getDefaultProfilesForLanguage(lang);
    try {
      const raw = localStorage.getItem(STORAGE_LINEUP_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.length === 3 && parsed.every((x) => typeof x === 'string')) {
          return reconcileBotLineup(
            humanSetup.name,
            lang,
            savedCustom,
            parsed as [string, string, string]
          );
        }
      }
    } catch {
      // ignore
    }
    return reconcileBotLineup(humanSetup.name, lang, savedCustom, [
      langDefs[1].name,
      langDefs[3].name,
      langDefs[2].name,
    ]);
  });

  const [teamNamesSetup, setTeamNamesSetup] = useState<{ team1: string; team2: string }>(() => {
    const defaultBotTeam = resolveBotPairTeamName(selectedBots[0], selectedBots[2]);
    try {
      const raw = localStorage.getItem(STORAGE_TEAM_NAMES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{ team1: string; team2: string }>;
        if (parsed && typeof parsed === 'object') {
          return {
            team1: typeof parsed.team1 === 'string' ? parsed.team1.slice(0, 24) : '',
            team2: defaultBotTeam,
          };
        }
      }
    } catch {
      // ignore
    }
    return { team1: '', team2: defaultBotTeam };
  });

  const [game, setGame] = useState<GameState | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_GAME_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GameState;
        if (
          parsed &&
          parsed.status &&
          (parsed.status === 'PLAYING' || parsed.status === 'ROUND_SUMMARY' || parsed.status === 'GAME_OVER')
        ) {
          const resolved = resolveStartupLocalGame(parsed, loadActiveMultiplayerSession());
          if (resolved.discardedPoisonedMultiplayerCopy) {
            localStorage.removeItem(STORAGE_GAME_KEY);
          }
          return resolved.localGame;
        }
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [mpLobbyOpen, setMpLobbyOpen] = useState<boolean>(() => Boolean(initialRoomCodeFromUrl));
  const [mpInitialJoinCode, setMpInitialJoinCode] = useState<string | null>(initialRoomCodeFromUrl);
  const [mpInitialJoinSeat, setMpInitialJoinSeat] = useState<0 | 1 | 2 | 3 | undefined>(
    initialInviteFromUrl.seatIndex
  );
  const [mpInitialJoinPlayerName, setMpInitialJoinPlayerName] = useState<string | undefined>(
    initialInviteFromUrl.playerName
  );
  const [mpDirectPresetMatch, setMpDirectPresetMatch] = useState<{
    team1Name: string;
    team2Name: string;
    tournamentName: string;
    team1Players?: readonly string[];
    team2Players?: readonly string[];
    bannerLabel?: string;
  } | null>(null);
  const [mpSession, setMpSession] = useState<ActiveMultiplayerSession | null>(null);
  const [mpRoom, setMpRoom] = useState<MultiplayerRoomDoc | null>(null);
  const [pendingMpSession, setPendingMpSession] = useState<ActiveMultiplayerSession | null>(() =>
    loadActiveMultiplayerSession()
  );
  const [pendingMpRoom, setPendingMpRoom] = useState<MultiplayerRoomDoc | null>(null);
  const [mpRejoining, setMpRejoining] = useState(false);
  const [mpSyncError, setMpSyncError] = useState<string | null>(null);
  const [mpSyncModalOpen, setMpSyncModalOpen] = useState(false);
  const [standingsTournamentSlug, setStandingsTournamentSlug] = useState<string | null>(null);
  const mpRecordedMatchKeyRef = useRef<string | null>(null);
  const mpHandledGoOutNonceRef = useRef<number>(0);
  const mpPendingFinishActionRef = useRef<
    { kind: 'meld'; mode: 'new' | 'extend' } | { kind: 'extend'; meldId: string } | null
  >(null);

  const [passAndPlaySetupOpen, setPassAndPlaySetupOpen] = useState(false);
  const [passAndPlayPreset, setPassAndPlayPreset] = useState<PassAndPlayPresetMatch | null>(null);
  const [passAndPlaySeatIndex, setPassAndPlaySeatIndex] = useState<0 | 1 | 2 | 3>(0);
  const [passAndPlayHandoff, setPassAndPlayHandoff] = useState<PassAndPlayHandoffState | null>(null);
  const latestGameRef = useRef<GameState | null>(null);
  latestGameRef.current = game;

  const isMultiplayer = Boolean(mpSession);
  const isPassAndPlay = isPassAndPlayGame(game, isMultiplayer);
  const localSeatIndex: 0 | 1 | 2 | 3 = mpSession
    ? mpSession.seatIndex
    : isPassAndPlay
      ? passAndPlaySeatIndex
      : 0;
  const seatPerspective = useMemo(() => getSeatPerspective(localSeatIndex), [localSeatIndex]);
  const myTeamId: TeamId = seatPerspective.myTeamId;
  const oppTeamId: TeamId = seatPerspective.oppTeamId;
  const partnerSeatIndex = seatPerspective.partnerSeatIndex;
  const isMpHost = Boolean(mpSession && mpRoom && mpRoom.hostUid === mpSession.uid);

  const commitGameState = useCallback(
    (nextState: GameState, pendingReq: MpPendingGoOutRequest | null = null) => {
      const prev = latestGameRef.current;
      if (!mpSession && isPassAndPlayGame(nextState, false) && nextState.status === 'PLAYING') {
        const nextIdx = nextState.currentPlayerIndex as 0 | 1 | 2 | 3;
        const nextPlayer = nextState.players[nextIdx];
        const turnHandedToHuman =
          Boolean(nextPlayer?.isHuman) &&
          (prev?.status !== 'PLAYING' || prev?.currentPlayerIndex !== nextIdx);
        if (turnHandedToHuman) {
          setPassAndPlaySeatIndex(nextIdx);
          setSelectedIds([]);
          setWildPairings({});
          setActiveHint(null);
          setImpureBuilderOpen(false);
          setPassAndPlayHandoff({
            reason: 'TURN',
            targetSeatIndex: nextIdx,
            lastActionText: lang === 'fr' ? nextState.lastActionTextFr : nextState.lastActionText,
          });
        }
      }
      setGame(nextState);
      if (mpSession) {
        void pushRoomGameState(mpSession.roomCode, nextState, pendingReq)
          .then(() => {
            setMpSyncError(null);
          })
          .catch((err) => {
            console.error('Multiplayer state sync failed:', err);
            const code = err instanceof Error ? err.message : '';
            if (code === 'ROOM_PAUSED') {
              setMpSyncError(
                lang === 'fr'
                  ? `Table ${mpSession.roomCode} mise en pause — appuyez sur le code pour vérifier.`
                  : `Table ${mpSession.roomCode} is paused — tap the table code to verify & rejoin.`
              );
            } else {
              setMpSyncError(
                lang === 'fr'
                  ? `Synchronisation interrompue (table ${mpSession.roomCode}) — appuyez sur le code pour forcer la reconnexion.`
                  : `Sync interrupted (table ${mpSession.roomCode}) — tap the table code to force resync.`
              );
            }
          });
      }
    },
    [mpSession, lang]
  );

  useEffect(() => {
    if (mpSession) {
      // Never allow a stale local solo snapshot to coexist with an active online table
      try {
        localStorage.removeItem(STORAGE_GAME_KEY);
      } catch {
        // ignore
      }
      setSavedGame(null);
      return;
    }
    try {
      if (shouldPersistLocalGame(game, false)) {
        localStorage.setItem(STORAGE_GAME_KEY, JSON.stringify(game));
      } else if (!game || game.status === 'GAME_OVER') {
        localStorage.removeItem(STORAGE_GAME_KEY);
      }
    } catch {
      // ignore
    }
  }, [game, mpSession]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<HandSortOrder>('asc');
  const [handCardSize, setHandCardSize] = useState<HandCardSize>(() => loadHandCardSize());
  const [handLayoutMode, setHandLayoutMode] = useState<HandLayoutMode>(() => loadHandLayoutMode());
  const [doubleTapFeedback, setDoubleTapFeedback] = useState<string | null>(null);
  const [roundDealWave, setRoundDealWave] = useState<{ key: number; cardCount: number } | null>(null);
  const [meldTab, setMeldTab] = useState<'both' | 'team1' | 'team2'>('both');
  const [statusStripCollapsed, setStatusStripCollapsed] = useState(false);
  const [roundStatsModalOpen, setRoundStatsModalOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [showStandingsModal, setShowStandingsModal] = useState(false);
  const [standingsInitialTab, setStandingsInitialTab] = useState<
    'standings' | 'cupLeague' | 'log'
  >('cupLeague');
  const [cupLeagues, setCupLeagues] = useState<CupLeagueSeason[]>(() => {
    const loaded = loadCupLeagues();
    const initialRoster = getCombinedPlayerRoster(lang, customPlayers);
    const ensured = ensureDefaultQuickGameLeague(loaded, {
      lang,
      savedTeams: savedTeamNames,
      availableRoster: initialRoster,
      currentHumanName: humanSetup.name,
      optedOut: readQuickLeagueOptOut(),
    });
    if (ensured.created) {
      saveCupLeagues(ensured.leagues);
    }
    return ensured.leagues;
  });
  const [activeCupMatch, setActiveCupMatch] = useState<ActiveCupMatchContext | null>(null);
  const [quickDifficultyModalOpen, setQuickDifficultyModalOpen] = useState(false);
  const [lastQuickDifficulty, setLastQuickDifficulty] = useState<BotSkillLevel>(() =>
    loadLastQuickDifficulty()
  );
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [localAdminUnlocked, setLocalAdminUnlocked] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('canasta_local_admin_unlocked_v1') === '1';
    } catch {
      return false;
    }
  });
  const versionTapRef = useRef<{ count: number; lastTapMs: number }>({ count: 0, lastTapMs: 0 });
  const [releaseInfo, setReleaseInfo] = useState<ReleaseInfo>(() => loadReleaseInfo());
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const isAppAdmin = isAdminFeedbackEmail(cloudUser?.email, cloudUser?.emailVerified);
  const canAccessAdmin = isAppAdmin || localAdminUnlocked;

  const handleVersionBuildTap = () => {
    const now = Date.now();
    if (now - versionTapRef.current.lastTapMs > 2500) {
      versionTapRef.current = { count: 1, lastTapMs: now };
    } else {
      versionTapRef.current = { count: versionTapRef.current.count + 1, lastTapMs: now };
    }
    if (versionTapRef.current.count >= 5) {
      versionTapRef.current = { count: 0, lastTapMs: 0 };
      soundFx.playTap();
      setLocalAdminUnlocked(true);
      try {
        window.localStorage.setItem('canasta_local_admin_unlocked_v1', '1');
      } catch {
        // ignore storage errors
      }
      setShowAdminModal(true);
    }
  };

  const handleLockLocalAdmin = () => {
    setLocalAdminUnlocked(false);
    setShowAdminModal(false);
    try {
      window.localStorage.removeItem('canasta_local_admin_unlocked_v1');
    } catch {
      // ignore storage errors
    }
  };

  const [muted, setMuted] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [iosStandaloneAuthNoticeOpen, setIosStandaloneAuthNoticeOpen] = useState(false);
  const [footPopup, setFootPopup] = useState<{
    player: Player;
    playerName: string;
    teamId: TeamId;
    canContinue: boolean;
  } | null>(null);
  const [reshufflePopup, setReshufflePopup] = useState<DeckReshuffleEvent | null>(null);
  const lastSeenReshuffleIdRef = useRef<string | null>(null);
  const [actionLogOpen, setActionLogOpen] = useState(false);
  const [seenActionIds, setSeenActionIds] = useState<string[]>([]);
  const [notificationExpanded, setNotificationExpanded] = useState(false);

  // Ensure solo/Pass&Play game state persists on iOS app switches, while NEVER writing online
  // multiplayer games into localStorage (preventing split-brain offline games on relaunch).
  // When returning to an active online table after phone sleep/hotspot switch, re-verify Firestore live.
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (shouldPersistLocalGame(game, Boolean(mpSession))) {
          try {
            localStorage.setItem(STORAGE_GAME_KEY, JSON.stringify(game));
          } catch {
            // ignore
          }
        }
        return;
      }

      if (document.visibilityState === 'visible' && mpSession) {
        void previewMultiplayerRoom(mpSession.roomCode)
          .then((freshRoom) => {
            setMpSyncError(null);
            setMpRoom(freshRoom);
            if (freshRoom.status === 'PAUSED') {
              setPendingMpSession(mpSession);
              setPendingMpRoom(freshRoom);
              setMpSession(null);
              setMpRoom(null);
              setGame(null);
              setMpSyncModalOpen(false);
              return;
            }
            if ((freshRoom.status === 'PLAYING' || freshRoom.status === 'FINISHED') && freshRoom.state) {
              setGame(freshRoom.state);
            }
          })
          .catch(() => {
            setMpSyncError(
              lang === 'fr'
                ? `Connexion à la table ${mpSession.roomCode} interrompue — appuyez sur ${mpSession.roomCode} pour resynchroniser.`
                : `Connection to table ${mpSession.roomCode} paused — tap ${mpSession.roomCode} to force resync.`
            );
          });
      }
    };

    const handleBeforeUnload = () => {
      if (shouldPersistLocalGame(game, Boolean(mpSession))) {
        try {
          localStorage.setItem(STORAGE_GAME_KEY, JSON.stringify(game));
        } catch {
          // ignore
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [game, mpSession, lang]);
  const layout = useLayoutMode();
  const isLandscapeTablet = layout.isLandscapeTablet;
  const [pendingMeldChoice, setPendingMeldChoice] = useState<{
    ranks: Rank[];
    preferredMeldId?: string;
    isPureCompleted: boolean;
    cardCount: number;
  } | null>(null);
  const [justDrawnIds, setJustDrawnIds] = useState<string[]>([]);
  const [tableViewOpen, setTableViewOpen] = useState(false);
  const [botPaused, setBotPaused] = useState(false);
  const [botSpeed, setBotSpeed] = useState<BotSpeedMode>(() => loadSavedBotSpeed());
  const [botTurnHighlight, setBotTurnHighlight] = useState<BotTurnVisualHighlight | null>(null);
  const botHighlightTimerRef = useRef<number | null>(null);
  const [ruleAlert, setRuleAlert] = useState<{ title: string; message: string } | null>(null);
  const [humanGoOutApproved, setHumanGoOutApproved] = useState<boolean | null>(null);
  const [activeHint, setActiveHint] = useState<PlayerHint | null>(null);
  const [wildPairings, setWildPairings] = useState<Record<string, Rank>>({});
  const [handWildDrag, setHandWildDrag] = useState<{
    card: Card;
    x: number;
    y: number;
    overRank: Rank | null;
  } | null>(null);
  const [impureBuilderOpen, setImpureBuilderOpen] = useState(false);
  const [quitConfirmOpen, setQuitConfirmOpen] = useState(false);
  const [avatarPhotosModalOpen, setAvatarPhotosModalOpen] = useState(false);
  const [justSavedFlash, setJustSavedFlash] = useState(false);
  const [partnerHighlightFlash, setPartnerHighlightFlash] = useState(false);
  const [teamSetupModalOpen, setTeamSetupModalOpen] = useState(false);
  const [gameSetupModalOpen, setGameSetupModalOpen] = useState(false);
  const [feltTheme, setFeltTheme] = useState<TableFeltThemeId>(() => loadSavedFeltTheme());
  const [cardBackTheme, setCardBackTheme] = useState<CardBackThemeId>(() => loadSavedCardBackTheme());
  const [coachMode, setCoachMode] = useState<boolean>(() => loadSavedCoachMode());
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [iphoneTipModalOpen, setIphoneTipModalOpen] = useState(false);
  const [iosShortcutMode, setIosShortcutMode] = useState<IosShortcutMode>(() =>
    getActiveIosShortcutMode()
  );
  const [standingsRevision, setStandingsRevision] = useState(0);
  const humanStandingsStore = useMemo(
    () => loadHumanStandingsStore(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [standingsRevision]
  );
  const [reactionsPickerOpen, setReactionsPickerOpen] = useState(false);
  const [reactionCooldown, setReactionCooldown] = useState(false);
  const [activeReactionToast, setActiveReactionToast] = useState<{
    id: string;
    senderName: string;
    targetName?: string | null;
    reactionKey: TableReactionKey;
    cardRank?: Rank | null;
    detailEn?: string | null;
    detailFr?: string | null;
  } | null>(null);
  const [turnMeldHistory, setTurnMeldHistory] = useState<GameState[]>([]);
  const [partnerAskModal, setPartnerAskModal] = useState<{
    approved: boolean;
    message: string;
    pendingFinish?: { kind: 'meld'; mode: 'new' | 'extend' } | { kind: 'extend'; meldId: string };
  } | null>(null);

  const feedbackTimerRef = useRef<number | null>(null);
  const ruleAlertTimerRef = useRef<number | null>(null);
  const actionBannerTimerRef = useRef<number | null>(null);
  const lastNotifiedActionIdRef = useRef<string | null>(null);
  const justDrawnTimerRef = useRef<number | null>(null);
  const footPopupTimerRef = useRef<number | null>(null);
  const savedFlashTimerRef = useRef<number | null>(null);
  const partnerFlashTimerRef = useRef<number | null>(null);
  const reactionToastTimerRef = useRef<number | null>(null);
  const reactionCooldownTimerRef = useRef<number | null>(null);
  const lastHandledReactionIdRef = useRef<string | null>(null);
  const lastSeenBonifieIdRef = useRef<string | null>(null);
  const teamSetupRef = useRef<HTMLDivElement | null>(null);
  const suppressClickCardIdRef = useRef<string | null>(null);
  const lastCardTapRef = useRef<LastCardTapState | null>(null);
  const doubleTapFeedbackTimerRef = useRef<number | null>(null);
  const prevRoundStatusRef = useRef<{ status: string | null; roundNumber: number } | null>(null);
  const roundDealTimerRef = useRef<number | null>(null);
  const prevInFootRef = useRef<boolean[]>([false, false, false, false]);
  const recordedGameOverRef = useRef(false);

  const t = COPY[lang];
  const fr = lang === 'fr';
  const activeCardBack = getCardBackTheme(cardBackTheme);

  const coachHint = useMemo<PlayerHint | null>(() => {
    if (!coachMode || !game || game.status !== 'PLAYING') return null;
    if (game.currentPlayerIndex !== localSeatIndex) return null;
    return computeStrategicHint(game, localSeatIndex);
  }, [coachMode, game, localSeatIndex]);

  const handleChangeFeltTheme = (nextTheme: TableFeltThemeId) => {
    soundFx.playTap();
    setFeltTheme(nextTheme);
    saveFeltTheme(nextTheme);
  };

  const handleChangeCardBackTheme = (nextCardBack: CardBackThemeId) => {
    soundFx.playTap();
    setCardBackTheme(nextCardBack);
    saveCardBackTheme(nextCardBack);
  };

  const handleToggleCoachMode = (enabled: boolean) => {
    soundFx.playTap();
    setCoachMode(enabled);
    saveCoachMode(enabled);
  };

  const showReactionToast = useCallback(
    (
      id: string,
      senderName: string,
      reactionKey: TableReactionKey,
      targetName?: string | null,
      cardRank?: Rank | null,
      detailEn?: string | null,
      detailFr?: string | null,
      durationMs = 3800
    ) => {
      lastHandledReactionIdRef.current = id;
      setActiveReactionToast({
        id,
        senderName,
        targetName,
        reactionKey,
        cardRank,
        detailEn,
        detailFr,
      });
      soundFx.playReaction();
      if (reactionToastTimerRef.current) {
        window.clearTimeout(reactionToastTimerRef.current);
      }
      reactionToastTimerRef.current = window.setTimeout(() => {
        setActiveReactionToast(null);
      }, durationMs);
    },
    []
  );

  const handleSendTableReaction = (
    reactionKey: TableReactionKey,
    targetName?: string | null,
    cardRank?: Rank | null,
    bypassCooldown = false
  ) => {
    if (reactionCooldown && !bypassCooldown) return;
    setReactionsPickerOpen(false);
    setReactionCooldown(true);
    if (reactionCooldownTimerRef.current) {
      window.clearTimeout(reactionCooldownTimerRef.current);
    }
    reactionCooldownTimerRef.current = window.setTimeout(() => {
      setReactionCooldown(false);
    }, 2500);

    const senderName =
      game?.players[localSeatIndex]?.name ||
      mpSession?.playerName ||
      humanSetup.name ||
      'Player';

    if (mpSession) {
      void sendRoomReaction({
        roomCode: mpSession.roomCode,
        reactionKey,
        seatIndex: localSeatIndex,
        senderName,
        targetName: targetName ?? null,
        cardRank: cardRank ?? null,
      })
        .then((sent) => {
          if (sent) {
            showReactionToast(
              sent.id,
              sent.senderName,
              sent.reactionKey,
              sent.targetName,
              (sent.cardRank as Rank | undefined) ?? null
            );
          }
        })
        .catch((err) => {
          console.error('Could not send table reaction:', err);
        });
    } else {
      showReactionToast(`local_${Date.now()}`, senderName, reactionKey, targetName, cardRank);
    }
  };

  const clearJustDrawn = () => {
    if (justDrawnTimerRef.current) {
      window.clearTimeout(justDrawnTimerRef.current);
      justDrawnTimerRef.current = null;
    }
    setJustDrawnIds([]);
  };

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setFeedbackMsg(null), 3200);
  };

  const showRuleAlert = (title: string, message: string) => {
    setRuleAlert({ title, message });
    showFeedback(message);
    if (ruleAlertTimerRef.current) window.clearTimeout(ruleAlertTimerRef.current);
    ruleAlertTimerRef.current = window.setTimeout(() => setRuleAlert(null), 4200);
  };

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      if (ruleAlertTimerRef.current) window.clearTimeout(ruleAlertTimerRef.current);
      if (justDrawnTimerRef.current) window.clearTimeout(justDrawnTimerRef.current);
      if (footPopupTimerRef.current) window.clearTimeout(footPopupTimerRef.current);
      if (savedFlashTimerRef.current) window.clearTimeout(savedFlashTimerRef.current);
      if (partnerFlashTimerRef.current) window.clearTimeout(partnerFlashTimerRef.current);
      if (reactionToastTimerRef.current) window.clearTimeout(reactionToastTimerRef.current);
      if (reactionCooldownTimerRef.current) window.clearTimeout(reactionCooldownTimerRef.current);
    };
  }, []);

  // Tap anywhere on screen to lower raised drawn cards immediately (bypassing the 5-second timer)
  useEffect(() => {
    if (justDrawnIds.length === 0) return;
    let armed = false;
    const armTimer = window.setTimeout(() => {
      armed = true;
    }, 150);
    const onPointerDown = () => {
      if (!armed) return;
      clearJustDrawn();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.clearTimeout(armTimer);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [justDrawnIds.length]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LANG_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    if (!userExplicitlyPickedPlayerRef.current) return;
    try {
      localStorage.setItem(STORAGE_PLAYER_KEY, JSON.stringify(humanSetup));
    } catch {
      // ignore
    }
  }, [humanSetup]);

  useEffect(() => {
    savePlayerPhotos(savedPlayerPhotos);
  }, [savedPlayerPhotos]);

  useEffect(() => {
    saveCustomPlayers(customPlayers);
  }, [customPlayers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LINEUP_KEY, JSON.stringify(selectedBots));
    } catch {
      // ignore
    }
  }, [selectedBots]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TEAM_NAMES_KEY, JSON.stringify(teamNamesSetup));
    } catch {
      // ignore
    }
  }, [teamNamesSetup]);

  useEffect(() => {
    saveSavedTeamNames(savedTeamNames);
  }, [savedTeamNames]);

  useEffect(() => {
    void getRedirectResult(auth).catch((err) => {
      const code = typeof err?.code === 'string' ? err.code : '';
      console.error('Google redirect sign-in failed:', err);
      if (code === 'auth/unauthorized-domain' && typeof window !== 'undefined') {
        const host = window.location.hostname;
        showFeedback(
          fr
            ? `Domaine non autorisé (${host}). Ajoutez-le dans Firebase Console → Authentication → Authorized domains.`
            : `Unauthorized domain (${host}). Add it in Firebase Console → Authentication → Authorized domains.`
        );
      }
      setCloudSyncing(false);
    });

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      const googleUser = user && !user.isAnonymous ? user : null;
      setCloudUser(googleUser);
      if (!googleUser) {
        lastSyncedUidRef.current = null;
        return;
      }
      if (!googleUser.emailVerified || lastSyncedUidRef.current === googleUser.uid) {
        return;
      }
      lastSyncedUidRef.current = googleUser.uid;
      setCloudSyncing(true);
      const ensureCloudFreshStart = hasCompletedCloudFreshStartForUid(googleUser.uid)
        ? Promise.resolve()
        : purgeLegacyCloudDataBeforeFreshStart(googleUser.uid)
            .catch((err) => {
              console.error('Failed to purge legacy cloud data:', err);
            })
            .then(() => {
              markCloudFreshStartCompletedForUid(googleUser.uid);
            });

      void ensureCloudFreshStart
        .then(() =>
          loadAndMergeCloudRoster(
            googleUser.uid,
            customPlayersRef.current,
            savedTeamNamesRef.current,
            botOverridesRef.current
          )
        )
        .then((merged) => {
          setCustomPlayers(merged.humanPlayers);
          saveCustomPlayers(merged.humanPlayers);

          setSavedTeamNames(merged.savedTeams);
          saveSavedTeamNames(merged.savedTeams);

          setBotNameOverrides(merged.botOverrides);
          saveBotNameOverrides(merged.botOverrides);

          const firstHuman = merged.humanPlayers.find((cp) => cp.isHumanProfile);
          if (firstHuman) {
            setHumanSetup((prev) => {
              if (userExplicitlyPickedPlayerRef.current && !isPlaceholderHumanName(prev.name)) {
                return prev;
              }
              userExplicitlyPickedPlayerRef.current = true;
              return {
                name: firstHuman.name,
                gender: firstHuman.gender,
                avatarId: firstHuman.defaultAvatarId,
                customAvatarDataUrl: undefined,
              };
            });
          }

          return loadAndMergeCloudMatchLogs(googleUser.uid, loadMatchLogs()).then(
            ({ mergedLogs, cloudOnlyLogs }) => {
              saveMatchLogs(mergedLogs);
              if (cloudOnlyLogs.length > 0) {
                const syncedIds = loadSyncedMatchIds();
                let standings = loadHumanStandingsStore();
                let standingsChanged = false;
                let extraPlayed = 0;
                let extraWon = 0;
                let bestCloudScore = 0;

                for (const entry of cloudOnlyLogs) {
                  if (syncedIds.has(entry.id)) continue;
                  standings = recordMatchLogIntoStandings(standings, entry, merged.humanPlayers);
                  syncedIds.add(entry.id);
                  standingsChanged = true;
                  extraPlayed += 1;
                  if (entry.myWon) extraWon += 1;
                  const myScore = entry.myTeamId === 'team2' ? entry.team2Score : entry.team1Score;
                  if (myScore > bestCloudScore) bestCloudScore = myScore;
                }

                if (standingsChanged) {
                  saveHumanStandingsStore(standings);
                  setStandingsRevision((v) => v + 1);
                  saveSyncedMatchIds(syncedIds);
                  setStats((prev) => {
                    const next: MatchStats = {
                      gamesPlayed: prev.gamesPlayed + extraPlayed,
                      gamesWon: prev.gamesWon + extraWon,
                      bestScore: Math.max(prev.bestScore, bestCloudScore),
                    };
                    try {
                      localStorage.setItem(STORAGE_STATS_KEY, JSON.stringify(next));
                    } catch {
                      // ignore
                    }
                    return next;
                  });
                }
              }
              return loadAndMergeCloudCupLeagues(googleUser.uid, loadCupLeagues()).then(
                (mergedCupLeagues) => {
                  const ensured = ensureDefaultQuickGameLeague(mergedCupLeagues, {
                    lang,
                    savedTeams: savedTeamNamesRef.current,
                    availableRoster: getCombinedPlayerRoster(lang, customPlayersRef.current),
                    currentHumanName: humanSetup.name,
                    optedOut: readQuickLeagueOptOut(),
                  });
                  setCupLeagues(ensured.leagues);
                  saveCupLeagues(ensured.leagues);
                }
              );
            }
          );
        })
        .catch((err) => {
          console.error('Cloud roster sync failed:', err);
        })
        .finally(() => {
          setCloudSyncing(false);
        });
    });
    return unsubscribe;
  }, []);

  // Subscribe to live Firestore multiplayer room when a room session is active
  useEffect(() => {
    if (!mpSession) {
      setMpRoom(null);
      return;
    }

    const unsub = subscribeToRoom(
      mpSession.roomCode,
      (room) => {
        setMpRoom(room);
        if (!room) return;

        // Keep local seat synced if the user switched seats in the lobby
        const mySeat = room.seats.find((s) => !s.isBot && s.uid === mpSession.uid);
        if (mySeat && mySeat.seatIndex !== mpSession.seatIndex) {
          const updatedSession: ActiveMultiplayerSession = {
            ...mpSession,
            seatIndex: mySeat.seatIndex,
            tournamentId: room.tournamentId,
            tournamentName: room.tournamentName,
          };
          setMpSession(updatedSession);
          saveActiveMultiplayerSession(updatedSession);
        }

        if (room.status === 'PAUSED') {
          setPendingMpSession(mpSession);
          setPendingMpRoom(room);
          setMpSession(null);
          setMpRoom(null);
          setGame(null);
          setMpSyncModalOpen(false);
          setMpSyncError(null);
          showFeedback(
            fr
              ? `Partie ${room.roomCode} mise en pause par l’hôte. Touchez Rejoindre sur l’accueil dès qu’elle reprend.`
              : `Match ${room.roomCode} paused by the host. Tap Rejoin on the Home screen once resumed.`
          );
          return;
        }

        if (room.status === 'CANCELLED') {
          clearActiveMultiplayerSession();
          setPendingMpSession(null);
          setPendingMpRoom(null);
          setMpSession(null);
          setMpRoom(null);
          setGame(null);
          setMpSyncModalOpen(false);
          setMpSyncError(null);
          showFeedback(
            fr
              ? `Partie ${room.roomCode} annulée par l’hôte.`
              : `Match ${room.roomCode} was cancelled by the host.`
          );
          return;
        }

        if ((room.status === 'PLAYING' || room.status === 'FINISHED') && room.state) {
          setMpSyncError(null);
          setGame(room.state);
          setMpLobbyOpen(false);

          // Deliver live table reactions from other players (ignoring stale reactions older than 25s)
          const rx = room.lastReaction;
          if (
            rx &&
            rx.id &&
            rx.id !== lastHandledReactionIdRef.current &&
            Date.now() - rx.sentAtMs < 25000
          ) {
            showReactionToast(
              rx.id,
              rx.senderName,
              rx.reactionKey,
              rx.targetName,
              (rx.cardRank as Rank | undefined) ?? null
            );
          }

          // Deliver cross-phone partner go-out reply to the requesting player
          const reply = room.state.humanGoOutReply;
          const activeSeat = mySeat ? mySeat.seatIndex : mpSession.seatIndex;
          if (
            reply &&
            reply.requesterIndex === activeSeat &&
            reply.nonce > mpHandledGoOutNonceRef.current
          ) {
            mpHandledGoOutNonceRef.current = reply.nonce;
            setHumanGoOutApproved(reply.approved);
            const pendingAction = mpPendingFinishActionRef.current;
            mpPendingFinishActionRef.current = null;
            setPartnerAskModal({
              approved: reply.approved,
              message: reply.approved
                ? fr
                  ? `${reply.partnerName} a dit OUI — vous pouvez terminer la manche !`
                  : `${reply.partnerName} said YES — you may finish the round!`
                : fr
                  ? `${reply.partnerName} a dit NON — gardez au moins une carte et continuez à jouer.`
                  : `${reply.partnerName} said NO — keep at least 1 card and continue playing.`,
              pendingFinish: reply.approved ? pendingAction ?? undefined : undefined,
            });
          }
        }
      },
      (err) => {
        console.error('Multiplayer room sync error:', err);
        setMpSyncError(
          fr
            ? `Connexion temps réel interrompue (${mpSession.roomCode}). Appuyez sur le code pour vérifier.`
            : `Live table sync interrupted (${mpSession.roomCode}). Tap the table code to verify & rejoin.`
        );
      }
    );

    return unsub;
  }, [mpSession?.roomCode, mpSession?.uid, fr]);

  // Monitor any remembered online table on the Home Screen so both Host and Guest can
  // verify live status and force-rejoin together by table code after quitting or switching apps.
  useEffect(() => {
    if (mpSession || game || !pendingMpSession) {
      return;
    }
    const unsub = subscribeToRoom(
      pendingMpSession.roomCode,
      (room) => {
        if (!room || room.status === 'FINISHED' || room.status === 'CANCELLED') {
          clearActiveMultiplayerSession();
          setPendingMpSession(null);
          setPendingMpRoom(null);
          return;
        }
        setPendingMpRoom(room);
      },
      (err) => {
        console.warn('Pending multiplayer room check error:', err);
      }
    );
    return unsub;
  }, [mpSession, game, pendingMpSession?.roomCode]);

  const handleForceVerifyMpSync = async () => {
    if (!mpSession || mpRejoining) return;
    setMpRejoining(true);
    try {
      const { room, session } = await rejoinOrResumeMultiplayerRoom({
        roomCode: mpSession.roomCode,
        playerName: mpSession.playerName || humanSetup.name,
        gender: humanSetup.gender,
        avatarId: humanSetup.avatarId,
        preferredSeatIndex: mpSession.seatIndex,
        lang,
      });
      setMpSession(session);
      setMpRoom(room);
      setPendingMpSession(session);
      setMpSyncError(null);
      if ((room.status === 'PLAYING' || room.status === 'FINISHED') && room.state) {
        setGame(room.state);
      }
      setMpSyncModalOpen(false);
      showFeedback(
        fr
          ? `Table ${room.roomCode} vérifiée et synchronisée (v${room.gameVersion}) !`
          : `Table ${room.roomCode} verified & synced (v${room.gameVersion})!`
      );
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'WAITING_FOR_HOST_RESUME') {
        setPendingMpSession(mpSession);
        setMpSession(null);
        setMpRoom(null);
        setGame(null);
        setMpSyncModalOpen(false);
        showFeedback(
          fr
            ? `Table ${mpSession.roomCode} en pause — demandez à l’hôte de la reprendre.`
            : `Table ${mpSession.roomCode} is paused — ask the host to resume it.`
        );
      } else {
        setMpSyncError(
          fr
            ? `Échec de reconnexion à ${mpSession.roomCode}. Vérifiez votre Wi-Fi / partage de connexion.`
            : `Could not reconnect to ${mpSession.roomCode}. Check Wi-Fi / hotspot and try again.`
        );
      }
    } finally {
      setMpRejoining(false);
    }
  };

  // Keep the 3 chosen table players distinct from the human player's name and synced with roster
  useEffect(() => {
    setSelectedBots((prev) => {
      const next = reconcileBotLineup(
        humanSetup.name.trim(),
        lang,
        customPlayers,
        prev
      );
      if (next[0] === prev[0] && next[1] === prev[1] && next[2] === prev[2]) return prev;
      return next;
    });
  }, [humanSetup.name, lang, customPlayers]);

  // Clear saved match automatically once a match finishes (explicit Save button handles saving during play)
  useEffect(() => {
    if (!game || game.status !== 'GAME_OVER') return;
    try {
      localStorage.removeItem(STORAGE_GAME_KEY);
      setSavedGame(null);
    } catch {
      // ignore
    }
  }, [game]);

  // Record career stats once when match reaches GAME_OVER
  useEffect(() => {
    if (!game || game.status !== 'GAME_OVER') {
      recordedGameOverRef.current = false;
      return;
    }
    if (recordedGameOverRef.current) return;
    recordedGameOverRef.current = true;

    const myScore = game.teamScores[myTeamId];
    const oppScore = game.teamScores[oppTeamId];
    const won = myScore > oppScore;

    setStats((prev) => {
      const next: MatchStats = {
        gamesPlayed: prev.gamesPlayed + 1,
        gamesWon: prev.gamesWon + (won ? 1 : 0),
        bestScore: Math.max(prev.bestScore, myScore),
      };
      try {
        localStorage.setItem(STORAGE_STATS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    const multiHumanMode = isMultiplayer || isPassAndPlay;
    recordCompletedMatch(game, customPlayers, { isMultiplayer: multiHumanMode });
    setStandingsRevision((v) => v + 1);

    const matchLogEntry = buildMatchLogEntryFromGame({
      game,
      customPlayers,
      myTeamId,
      isMultiplayer: multiHumanMode,
      roomCode: mpRoom?.roomCode ?? null,
      tournamentId: mpRoom?.tournamentId ?? null,
      tournamentName: mpRoom?.tournamentName ?? null,
    });
    if (matchLogEntry) {
      upsertMatchLogEntry(matchLogEntry);
      markMatchIdRecordedInStandings(matchLogEntry.id);
      if (cloudUser?.emailVerified) {
        void upsertCloudMatchLog(cloudUser.uid, matchLogEntry).catch((err) => {
          console.error('Failed to sync match log to cloud:', err);
        });
      }
    }

    if (mpSession && mpRoom?.tournamentId) {
      const matchKey = `${mpRoom.tournamentId}:${mpRoom.roomCode}`;
      if (mpRecordedMatchKeyRef.current !== matchKey) {
        mpRecordedMatchKeyRef.current = matchKey;
        void recordMatchToSharedTournament({
          tournamentId: mpRoom.tournamentId,
          tournamentName: mpRoom.tournamentName || mpRoom.tournamentId,
          matchId: mpRoom.roomCode,
          game,
          customPlayers,
        }).catch((err) => {
          console.error('Failed to record shared tournament match:', err);
        });
      }
    }

    if (activeCupMatch) {
      const currentLeagues = cupLeagues.length > 0 ? cupLeagues : loadCupLeagues();
      const targetLeague = currentLeagues.find((l) => l.id === activeCupMatch.leagueId);
      if (targetLeague) {
        const homeScore = multiHumanMode
          ? game.teamScores.team1
          : activeCupMatch.localUserOnHome
            ? game.teamScores.team1
            : game.teamScores.team2;
        const awayScore = multiHumanMode
          ? game.teamScores.team2
          : activeCupMatch.localUserOnHome
            ? game.teamScores.team2
            : game.teamScores.team1;
        const rosterForBotSim = getCombinedPlayerRoster(lang, customPlayers);
        const liveRoundsPlayed = Math.max(1, game.roundHistory.length);
        const completion = completeCupLeagueMatchAndAdvance({
          league: targetLeague,
          stage: activeCupMatch.stage,
          fixtureOrSeriesId: activeCupMatch.fixtureOrSeriesId,
          homeScore,
          awayScore,
          overtime: liveRoundsPlayed > 4,
          roundsPlayed: liveRoundsPlayed,
          roster: rosterForBotSim,
          autoStartPlayoffs: isQuickGameLeague(targetLeague),
        });
        const updatedLeague = completion.league;
        const nextLeagues = [
          updatedLeague,
          ...currentLeagues.filter((l) => l.id !== updatedLeague.id),
        ].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setCupLeagues(nextLeagues);
        saveCupLeagues(nextLeagues);
        if (cloudUser?.emailVerified) {
          void upsertCloudCupLeague(cloudUser.uid, updatedLeague).catch((err) => {
            console.error('Failed to sync cup league match result to cloud:', err);
          });
        }
        setStandingsInitialTab('cupLeague');
        showFeedback(
          completion.playoffsStarted
            ? fr
              ? 'Saison régulière terminée ! Les Séries 3 de 5 (Top 4) commencent dans le Classement !'
              : 'Regular season complete! Top 4 Best-of-5 Playoffs have started in Standings!'
            : completion.simulatedCount > 0
              ? fr
                ? `Résultat enregistré ! ${completion.simulatedCount} ${completion.simulatedCount === 1 ? 'match Bot vs Bot de la journée joué' : 'matchs Bot vs Bot de la journée joués'} en séquence.`
                : `League result saved! ${completion.simulatedCount} Matchday Bot vs Bot ${completion.simulatedCount === 1 ? 'game' : 'games'} played automatically.`
              : fr
                ? 'Résultat enregistré dans le classement de la ligue !'
                : 'League result saved to standings!'
        );
      }
      setActiveCupMatch(null);
    }
  }, [
    game,
    customPlayers,
    lang,
    isMultiplayer,
    isPassAndPlay,
    myTeamId,
    oppTeamId,
    mpSession,
    mpRoom,
    cloudUser,
    activeCupMatch,
    cupLeagues,
    fr,
  ]);

  const handleSaveCupLeague = useCallback(
    (league: CupLeagueSeason) => {
      if (isQuickGameLeague(league)) {
        setQuickLeagueOptOut(false);
      }
      setCupLeagues((prev) => {
        const next = [league, ...prev.filter((item) => item.id !== league.id)].sort(
          (a, b) => b.updatedAtMs - a.updatedAtMs
        );
        saveCupLeagues(next);
        return next;
      });
      if (cloudUser?.emailVerified) {
        void upsertCloudCupLeague(cloudUser.uid, league).catch((err) => {
          console.error('Failed to sync cup league to cloud:', err);
        });
      }
    },
    [cloudUser]
  );

  const handleDeleteCupLeague = useCallback(
    (leagueId: string) => {
      setCupLeagues((prev) => {
        const target = prev.find((item) => item.id === leagueId);
        if (target && isQuickGameLeague(target)) {
          setQuickLeagueOptOut(true);
        }
        const next = prev.filter((item) => item.id !== leagueId);
        saveCupLeagues(next);
        return next;
      });
      if (activeCupMatch?.leagueId === leagueId) {
        setActiveCupMatch(null);
      }
      if (cloudUser?.emailVerified) {
        void deleteCloudCupLeague(cloudUser.uid, leagueId).catch((err) => {
          console.error('Failed to delete cloud cup league:', err);
        });
      }
    },
    [cloudUser, activeCupMatch]
  );

  const handleClearHumanCareerStats = useCallback(() => {
    const empty: MatchStats = { gamesPlayed: 0, gamesWon: 0, bestScore: 0 };
    setStats(empty);
    clearMatchLogsLocal();
    setStandingsRevision((v) => v + 1);
    try {
      localStorage.setItem(STORAGE_STATS_KEY, JSON.stringify(empty));
    } catch {
      // ignore
    }
    if (cloudUser?.emailVerified) {
      void clearAllCloudMatchLogs(cloudUser.uid).catch((err) => {
        console.error('Failed to clear cloud match logs:', err);
      });
    }
  }, [cloudUser]);

  const handleFullFreshStart = useCallback(
    async (options?: { includeHumanProfiles?: boolean }) => {
      const includeHumanProfiles = Boolean(options?.includeHumanProfiles);
      executeLocalFreshStart(undefined, { includeHumanProfiles });

      setActiveBotNameOverrides({});
      setBotNameOverrides({});
      setGame(null);
      setStats({ gamesPlayed: 0, gamesWon: 0, bestScore: 0 });
      setActiveCupMatch(null);
      setMpSession(null);
      setMpRoom(null);
      setQuitConfirmOpen(false);
      setRoundStatsModalOpen(false);

      const langDefs = getDefaultProfilesForLanguage(lang);
      const freshBots: [string, string, string] = [
        langDefs[1].name,
        langDefs[3].name,
        langDefs[2].name,
      ];
      setSelectedBots(freshBots);
      setTeamNamesSetup({
        team1: '',
        team2: resolveDefaultBotTeamName(freshBots[0], freshBots[2]),
      });

      const nextCustomPlayers = includeHumanProfiles ? [] : customPlayersRef.current;
      const nextSavedTeams = includeHumanProfiles
        ? []
        : savedTeamNamesRef.current.filter((item) => item.category === 'human');
      const nextHumanName = includeHumanProfiles
        ? getDefaultFallbackHumanProfile().name
        : humanSetup.name;

      if (includeHumanProfiles) {
        setCustomPlayers([]);
        setSavedTeamNames([]);
        setSavedPlayerPhotos({});
        userExplicitlyPickedPlayerRef.current = false;
        setHumanSetup(getDefaultFallbackHumanProfile());
      } else {
        setSavedTeamNames(nextSavedTeams);
      }

      setQuickLeagueOptOut(false);
      const freshQuickLeague = createDefaultQuickGameLeague({
        lang,
        savedTeams: nextSavedTeams,
        availableRoster: getCombinedPlayerRoster(lang, nextCustomPlayers),
        currentHumanName: nextHumanName,
      });
      setCupLeagues([freshQuickLeague]);
      saveCupLeagues([freshQuickLeague]);

      setStandingsRevision((v) => v + 1);

      if (cloudUser?.emailVerified) {
        try {
          await clearAllCloudFreshStartData(cloudUser.uid, { includeHumanProfiles });
          markCloudFreshStartCompletedForUid(cloudUser.uid);
        } catch (err) {
          console.error('Failed to clear cloud fresh start data:', err);
        }
      }
    },
    [cloudUser, lang, humanSetup.name]
  );

  const handleDeleteCloudMatchLog = useCallback(
    (matchId: string) => {
      if (cloudUser?.emailVerified) {
        void deleteCloudMatchLog(cloudUser.uid, matchId).catch((err) => {
          console.error('Failed to delete cloud match log:', err);
        });
      }
    },
    [cloudUser]
  );

  const handleCompleteIntro = useCallback(() => {
    setShowIntroSequence(false);
  }, []);

  const handleChangeBotSpeed = useCallback((mode: BotSpeedMode) => {
    setBotSpeed(mode);
    saveBotSpeed(mode);
    soundFx.playTap();
  }, []);

  const triggerBotTurnHighlight = useCallback(
    (prevState: GameState, nextState: GameState) => {
      const diff = diffBotTurnHighlights(prevState, nextState);
      if (botHighlightTimerRef.current) {
        window.clearTimeout(botHighlightTimerRef.current);
        botHighlightTimerRef.current = null;
      }
      if (!diff) {
        setBotTurnHighlight(null);
        return;
      }
      setBotTurnHighlight(diff);
      botHighlightTimerRef.current = window.setTimeout(() => {
        setBotTurnHighlight(null);
        botHighlightTimerRef.current = null;
      }, BOT_HIGHLIGHT_DURATION_MS[botSpeed]);
    },
    [botSpeed]
  );

  useEffect(() => {
    if (!game || game.status !== 'PLAYING') {
      if (botHighlightTimerRef.current) {
        window.clearTimeout(botHighlightTimerRef.current);
        botHighlightTimerRef.current = null;
      }
      setBotTurnHighlight(null);
    }
  }, [game?.status, game?.roundNumber]);

  useEffect(() => {
    return () => {
      if (botHighlightTimerRef.current) {
        window.clearTimeout(botHighlightTimerRef.current);
      }
    };
  }, []);

  // Automated Bot Turn Loop (solo: runs locally; multiplayer: host runs AI seats and syncs to Firestore)
  useEffect(() => {
    if (!game || game.status !== 'PLAYING') return;
    if (showIntroSequence || botPaused || quitConfirmOpen || game.pendingGoOutRequest || passAndPlayHandoff) return;
    if (mpSession && (!isMpHost || mpRoom?.pendingGoOutRequest)) return;
    const current = game.players[game.currentPlayerIndex];
    if (!current || current.isHuman) return;

    const timer = window.setTimeout(() => {
      const updated = executeBotTurn(game);
      soundFx.playTap();
      triggerBotTurnHighlight(game, updated);
      commitGameState(updated);
    }, BOT_SPEED_DELAY_MS[botSpeed]);

    return () => window.clearTimeout(timer);
  }, [
    game,
    showIntroSequence,
    botPaused,
    botSpeed,
    quitConfirmOpen,
    passAndPlayHandoff,
    mpSession,
    isMpHost,
    mpRoom?.pendingGoOutRequest,
    triggerBotTurnHighlight,
    commitGameState,
  ]);

  // Reset per-turn teammate go-out approval, meld undo stack, and active hint on new draw/turn
  useEffect(() => {
    if (!game || game.currentPlayerIndex !== localSeatIndex || game.turnPhase === 'DRAW') {
      setHumanGoOutApproved(null);
      setActiveHint(null);
      setTurnMeldHistory([]);
    }
  }, [game?.currentPlayerIndex, game?.turnPhase, game?.roundNumber, localSeatIndex]);

  // Trigger smooth staggered CSS slide-in card deal animation at the start of every round
  useEffect(() => {
    const nextSnapshot = game
      ? { status: game.status, roundNumber: game.roundNumber }
      : null;
    const prevSnapshot = prevRoundStatusRef.current;
    prevRoundStatusRef.current = nextSnapshot;

    if (!nextSnapshot) {
      setRoundDealWave(null);
      if (roundDealTimerRef.current) {
        window.clearTimeout(roundDealTimerRef.current);
        roundDealTimerRef.current = null;
      }
      return;
    }

    if (shouldTriggerRoundDealAnimation(prevSnapshot, nextSnapshot)) {
      const dealtCount = game ? getActivePile(game.players[localSeatIndex] ?? game.players[0]).length : 11;
      const totalMs = computeDealAnimationTotalMs(dealtCount);
      setRoundDealWave({ key: Date.now(), cardCount: dealtCount });
      soundFx.playRoundDealSequence(dealtCount);
      if (roundDealTimerRef.current) {
        window.clearTimeout(roundDealTimerRef.current);
      }
      roundDealTimerRef.current = window.setTimeout(() => {
        setRoundDealWave(null);
        roundDealTimerRef.current = null;
      }, totalMs);
    }
  }, [game?.status, game?.roundNumber, localSeatIndex]);

  // When a round finishes, show BOTH teams' table melds first with a clear summary banner before opening stats modal
  useEffect(() => {
    if (game?.status === 'ROUND_SUMMARY' || game?.status === 'GAME_OVER') {
      setRoundStatsModalOpen(false);
      setStatusStripCollapsed(true);
      setSelectedIds([]);
      setActiveHint(null);
      setImpureBuilderOpen(false);
      soundFx.playCanasta();
    } else {
      setRoundStatsModalOpen(false);
    }
  }, [game?.status, game?.roundHistory.length]);

  // Detect Foot pickup for ANY player (human or bot) and display prominent popup alert
  useEffect(() => {
    if (!game || game.status === 'TITLE_MENU' || game.status === 'CUT_DECK') {
      prevInFootRef.current = [false, false, false, false];
      return;
    }

    const prevFlags = prevInFootRef.current;
    for (let i = 0; i < game.players.length; i += 1) {
      const pl = game.players[i];
      if (!prevFlags[i] && pl.inFoot && game.status === 'PLAYING') {
        const recentFootAction = [...(game.actionLog ?? [])]
          .reverse()
          .find((ev) => ev.type === 'foot' && ev.teamId === pl.teamId);
        const canContinue =
          recentFootAction?.directContinuation === true
            ? true
            : pl.isHuman
              ? game.currentPlayerIndex === i
              : game.lastActionText.includes('kept playing');
        const isOpponentDirectPlay = canContinue && pl.teamId !== myTeamId;
        setFootPopup({
          player: pl,
          playerName: pl.name,
          teamId: pl.teamId,
          canContinue,
        });
        soundFx.playCanasta();
        if (footPopupTimerRef.current) window.clearTimeout(footPopupTimerRef.current);
        footPopupTimerRef.current = window.setTimeout(
          () => setFootPopup(null),
          isOpponentDirectPlay ? 8500 : 4500
        );
        break;
      }
    }
    prevInFootRef.current = game.players.map((p) => p.inFoot);
  }, [game, fr, myTeamId]);

  // Show a prominent announcement whenever the discard pile is reshuffled & equally dealt across all 4 personal decks
  useEffect(() => {
    if (!game) {
      lastSeenReshuffleIdRef.current = null;
      setReshufflePopup(null);
      return;
    }
    if (game.status !== 'PLAYING') {
      setReshufflePopup(null);
      return;
    }
    const ev = game.deckReshuffleEvent;
    if (ev && ev.id !== lastSeenReshuffleIdRef.current) {
      lastSeenReshuffleIdRef.current = ev.id;
      setReshufflePopup(ev);
      soundFx.playCanasta();
    }
  }, [game?.deckReshuffleEvent?.id, game?.status]);

  // Announce "J’investis sur les <rank>" to teammate whenever a player places a wild on a 4-natural + 1-wild impure meld
  useEffect(() => {
    if (!game) {
      lastSeenBonifieIdRef.current = null;
      return;
    }
    if (game.status !== 'PLAYING') return;
    const ev = game.bonifieEvent;
    if (ev && ev.id !== lastSeenBonifieIdRef.current) {
      lastSeenBonifieIdRef.current = ev.id;
      showReactionToast(
        ev.id,
        ev.playerName,
        'je_bonifie',
        ev.partnerName,
        ev.rank,
        null,
        null,
        4600
      );
    }
  }, [game?.bonifieEvent?.id, game?.status, showReactionToast]);

  const availableRoster = useMemo(
    () => getCombinedPlayerRoster(lang, customPlayers),
    [lang, customPlayers, botNameOverrides]
  );

  const handleChangeLanguage = (nextLang: Language) => {
    if (nextLang === lang) return;
    soundFx.playTap();
    setLang(nextLang);
    // Translate built-in default player names to match the selected language while keeping custom names untouched
    const customNorms = new Set(customPlayers.map((c) => c.name.trim().toLowerCase()));
    const curHumanNorm = humanSetup.name.trim().toLowerCase();
    const mappedHumanName = customNorms.has(curHumanNorm)
      ? humanSetup.name
      : mapBuiltinNameToLanguage(humanSetup.name, nextLang);

    if (mappedHumanName !== humanSetup.name) {
      const savedPhoto = getSavedPhotoForName(savedPlayerPhotos, mappedHumanName);
      const prof = getDefaultProfileByName(mappedHumanName, customPlayers);
      setHumanSetup((prev) => ({
        ...prev,
        name: mappedHumanName,
        gender: prof?.gender ?? prev.gender,
        avatarId: savedPhoto ? 'custom' : prof?.defaultAvatarId ?? prev.avatarId,
        customAvatarDataUrl: savedPhoto,
      }));
    }

    setSelectedBots((prev) => {
      const mapped = prev.map((n) =>
        customNorms.has(n.trim().toLowerCase()) ? n : mapBuiltinNameToLanguage(n, nextLang)
      ) as [string, string, string];
      return reconcileBotLineup(mappedHumanName, nextLang, customPlayers, mapped);
    });

    setTeamNamesSetup((prev) => ({
      ...prev,
      team2:
        !prev.team2.trim() || isLegacyNoveltyBotTeamName(prev.team2)
          ? resolveDefaultBotTeamName(selectedBots[0], selectedBots[2])
          : prev.team2,
    }));
  };

  const syncSavedTeamRosterIfSaved = (
    teamName: string,
    category: SavedTeamCategory,
    memberNames: readonly string[],
    currentList: readonly SavedTeamName[] = savedTeamNamesRef.current
  ): SavedTeamName[] => {
    const existing = findSavedTeamByName(currentList, teamName, category);
    if (!existing) return [...currentList];
    const cleanMembers = sanitizeTeamMemberNames(memberNames);
    const same =
      existing.memberNames.length === cleanMembers.length &&
      existing.memberNames.every(
        (m, idx) => m.trim().toLowerCase() === cleanMembers[idx]?.trim().toLowerCase()
      );
    if (same) return [...currentList];
    const updated: SavedTeamName = { ...existing, memberNames: cleanMembers };
    const nextList = currentList.map((t) => (t.id === existing.id ? updated : t));
    setSavedTeamNames(nextList);
    saveSavedTeamNames(nextList);
    if (cloudUser?.emailVerified) {
      void upsertCloudSavedTeam(cloudUser.uid, updated).catch((err) =>
        console.error('Failed to sync team roster update to cloud:', err)
      );
    }
    return nextList;
  };

  const handleSelectRosterProfile = (profileName: string) => {
    const prof = availableRoster.find(
      (p) => p.name.toLowerCase() === profileName.toLowerCase()
    );
    if (!prof) return;
    soundFx.playTap();
    setTeamNameFeedback(null);
    const prevHumanName = humanSetup.name.trim();
    const savedPhoto = getSavedPhotoForName(savedPlayerPhotos, prof.name);
    userExplicitlyPickedPlayerRef.current = true;
    setHumanSetup({
      name: prof.name,
      gender: prof.gender,
      avatarId: savedPhoto ? 'custom' : prof.defaultAvatarId,
      customAvatarDataUrl: savedPhoto,
    });

    // If the newly selected human was sitting in Partner/Opp1/Opp2, swap the previous human into that seat
    const seatIdx = selectedBots.findIndex(
      (n) => n.trim().toLowerCase() === prof.name.trim().toLowerCase()
    );
    let nextBots: [string, string, string] = [...selectedBots];
    if (seatIdx !== -1) {
      if (
        prevHumanName &&
        prevHumanName.toLowerCase() !== prof.name.toLowerCase() &&
        availableRoster.some((r) => r.name.toLowerCase() === prevHumanName.toLowerCase())
      ) {
        nextBots[seatIdx] = prevHumanName;
      }
      nextBots = reconcileBotLineup(prof.name, lang, customPlayers, nextBots);
      setSelectedBots(nextBots);
    }

    // Keep Team 1 saved roster synchronized and always match Team 2 bot name to its actual bots
    syncSavedTeamRosterIfSaved(
      teamNamesSetup.team1,
      'human',
      [prof.name, nextBots[1]],
      savedTeamNamesRef.current
    );
    if (seatIdx === 0 || seatIdx === 2) {
      setTeamNamesSetup((prev) => ({
        ...prev,
        team2: resolveBotPairTeamName(nextBots[0], nextBots[2]),
      }));
    }
  };

  const handleAddCustomPlayer = (
    rawName: string,
    gender: PlayerGender,
    defaultAvatarId: string,
    skillLevel: BotSkillLevel = 'intermediate',
    isHumanProfile = true
  ): boolean => {
    const clean = rawName.trim().slice(0, 18);
    if (!clean) return false;
    const norm = clean.toLowerCase();
    const existsInCustom = customPlayers.some((c) => c.name.trim().toLowerCase() === norm);
    const existsInDefaults = getDefaultProfilesForLanguage(lang).some(
      (d) => d.name.toLowerCase() === norm
    );
    if (existsInCustom || existsInDefaults) return false;

    const normalizedAvatar = normalizeSkillAvatarId(defaultAvatarId, gender, skillLevel);
    const entry: SavedCustomPlayer = {
      id: `cp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      gender,
      skillLevel,
      defaultAvatarId: normalizedAvatar,
      isHumanProfile,
    };
    const nextList = [entry, ...customPlayers];
    setCustomPlayers(nextList);
    saveCustomPlayers(nextList);
    if (cloudUser?.emailVerified) {
      void upsertCloudHumanPlayer(cloudUser.uid, entry).catch((err) =>
        console.error('Failed to sync new custom player to cloud:', err)
      );
    }
    const existingHumanCount = customPlayers.filter((c) => c.isHumanProfile).length;
    const isCurrentNameEmptyOrDefault =
      !userExplicitlyPickedPlayerRef.current || isPlaceholderHumanName(humanSetup.name);
    if (isHumanProfile && (isCurrentNameEmptyOrDefault || existingHumanCount === 0)) {
      userExplicitlyPickedPlayerRef.current = true;
      setHumanSetup({
        name: entry.name,
        gender: entry.gender,
        avatarId: normalizedAvatar,
        customAvatarDataUrl: undefined,
      });
    }
    soundFx.playTap();
    showFeedback(
      isHumanProfile
        ? fr
          ? `Joueur Humain « ${clean} » enregistré !`
          : `Human player "${clean}" saved!`
        : fr
          ? `Bot IA « ${clean} » enregistré !`
          : `AI Bot "${clean}" saved!`
    );
    return true;
  };

  const handleSignInCloud = async () => {
    soundFx.playTap();
    setCloudSyncing(true);
    const isIosDevice =
      typeof window !== 'undefined' &&
      (/iphone|ipad|ipod/i.test(window.navigator.userAgent) ||
        (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1));
    const isIosStandalone =
      isIosDevice &&
      'standalone' in window.navigator &&
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);

    if (isIosStandalone) {
      if (isSameOriginAuthDomain()) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (err) {
          console.error('Google redirect sign-in failed:', err);
        }
      }
      setCloudSyncing(false);
      setIosStandaloneAuthNoticeOpen(true);
      return;
    }

    try {
      await signInWithPopup(auth, googleProvider);
      showFeedback(
        fr
          ? 'Connecté à la sauvegarde Cloud !'
          : 'Signed in — players & team names synced to Cloud!'
      );
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
          ? (err as { code: string }).code
          : '';
      console.error('Google Sign-In failed:', err);

      if (code === 'auth/unauthorized-domain' && typeof window !== 'undefined') {
        const host = window.location.hostname;
        showFeedback(
          fr
            ? `Domaine non autorisé (${host}). Ajoutez-le dans Firebase Console → Authentication → Authorized domains.`
            : `Domain "${host}" is not authorized in Firebase Console → Authentication → Authorized domains.`
        );
      } else if (
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') &&
        isSameOriginAuthDomain()
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          console.error('Redirect fallback failed:', redirectErr);
        }
      } else if (isIosStandalone) {
        showFeedback(
          fr
            ? 'Sur iPhone (app écran d’accueil), ouvrez d’abord le site dans Safari ou configurez VITE_FIREBASE_AUTH_DOMAIN sur Netlify.'
            : 'In iPhone Home Screen mode, sign in via Safari or set VITE_FIREBASE_AUTH_DOMAIN on Netlify.'
        );
      } else {
        showFeedback(
          fr
            ? 'Connexion annulée ou bloquée.'
            : 'Sign-in cancelled or popup blocked.'
        );
      }
      setCloudSyncing(false);
    }
  };

  const handleSignOutCloud = async () => {
    soundFx.playTap();
    try {
      await signOut(auth);
      showFeedback(fr ? 'Déconnecté du Cloud.' : 'Signed out of Cloud Save.');
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  const handleSaveTeamWithMembers = (
    rawName: string,
    category: SavedTeamCategory,
    memberNames: readonly string[],
    silent = false
  ): SavedTeamName | null => {
    const res = upsertSavedTeamWithMembers(
      savedTeamNamesRef.current,
      rawName,
      category,
      memberNames
    );
    if (!res.ok || !res.entry) {
      if (!silent) {
        setTeamNameFeedback(
          category === 'human'
            ? fr
              ? 'Entrez un nom d’équipe à enregistrer.'
              : 'Enter a team name first.'
            : fr
              ? 'Entrez un nom d’équipe IA à enregistrer.'
              : 'Enter a bot team name first.'
        );
      }
      return null;
    }
    if (!silent) setTeamNameFeedback(null);
    setSavedTeamNames(res.nextList);
    saveSavedTeamNames(res.nextList);
    if (cloudUser?.emailVerified) {
      void upsertCloudSavedTeam(cloudUser.uid, res.entry).catch((err) =>
        console.error(`Failed to sync ${category} team to cloud:`, err)
      );
    }
    return res.entry;
  };

  const handleUpdateSavedTeamById = (
    teamId: string,
    newName: string,
    memberNames: readonly string[]
  ): boolean => {
    const res = updateSavedTeamById(savedTeamNamesRef.current, teamId, newName, memberNames);
    if (!res.ok || !res.entry) {
      setTeamNameFeedback(
        res.reason === 'duplicate_name'
          ? fr
            ? `Une équipe nommée « ${newName.trim()} » existe déjà.`
            : `A team named "${newName.trim()}" already exists.`
          : fr
            ? 'Entrez un nom d’équipe valide.'
            : 'Please enter a valid team name.'
      );
      return false;
    }
    setTeamNameFeedback(null);
    setSavedTeamNames(res.nextList);
    saveSavedTeamNames(res.nextList);
    if (cloudUser?.emailVerified) {
      void upsertCloudSavedTeam(cloudUser.uid, res.entry).catch((err) =>
        console.error('Failed to update saved team in cloud:', err)
      );
    }
    return true;
  };

  const handleHostMatchWithTeams = (team1: SavedTeamName, team2: SavedTeamName) => {
    setActiveCupMatch(null);
    setMpDirectPresetMatch({
      team1Name: team1.name,
      team2Name: team2.name,
      tournamentName: '',
      team1Players: team1.memberNames,
      team2Players: team2.memberNames,
      bannerLabel: `${team1.name} (${team1.memberNames.join(' & ') || 'Team 1'}) vs ${team2.name} (${team2.memberNames.join(' & ') || 'Team 2'})`,
    });
    setTeamSetupModalOpen(false);
    setMpInitialJoinCode(null);
    setMpInitialJoinSeat(undefined);
    setMpInitialJoinPlayerName(undefined);
    setMpLobbyOpen(true);
  };

  const handlePassAndPlayWithTeams = (team1: SavedTeamName, team2: SavedTeamName) => {
    setActiveCupMatch(null);
    setPassAndPlayPreset({
      team1Name: team1.name,
      team2Name: team2.name,
      team1Players: team1.memberNames,
      team2Players: team2.memberNames,
      team1IsHuman: team1.category === 'human',
      team2IsHuman: team2.category === 'human',
      bannerLabel: `${team1.name} (${team1.memberNames.join(' & ') || 'Team 1'}) vs ${team2.name} (${team2.memberNames.join(' & ') || 'Team 2'})`,
    });
    setTeamSetupModalOpen(false);
    setPassAndPlaySetupOpen(true);
  };

  const handleSaveHumanTeamName = (rawName: string) => {
    const members = sanitizeTeamMemberNames([humanSetup.name, selectedBots[1]]);
    const entry = handleSaveTeamWithMembers(rawName, 'human', members);
    if (!entry) return;
    setTeamNamesSetup((prev) => ({ ...prev, team1: entry.name }));
    soundFx.playTap();
    const rosterText = entry.memberNames.length > 0 ? ` (${entry.memberNames.join(' & ')})` : '';
    showFeedback(
      fr
        ? `Équipe « ${entry.name} » enregistrée${rosterText} !`
        : `Team "${entry.name}" saved${rosterText}!`
    );
  };

  const handleSaveBotTeamName = (rawName: string) => {
    const members = sanitizeTeamMemberNames([selectedBots[0], selectedBots[2]]);
    const entry = handleSaveTeamWithMembers(rawName, 'bot', members);
    if (!entry) return;
    setTeamNamesSetup((prev) => ({ ...prev, team2: entry.name }));
    setNewBotTeamDraft('');
    soundFx.playTap();
    const rosterText = entry.memberNames.length > 0 ? ` (${entry.memberNames.join(' & ')})` : '';
    showFeedback(
      fr
        ? `Équipe IA « ${entry.name} » enregistrée${rosterText} !`
        : `AI Bot team "${entry.name}" saved${rosterText}!`
    );
  };

  const handleSelectSavedTeam = (teamName: string, category: SavedTeamCategory) => {
    soundFx.playTap();
    setTeamNameFeedback(null);
    setTeamNamesSetup((prev) =>
      category === 'human' ? { ...prev, team1: teamName } : { ...prev, team2: teamName }
    );

    const saved = findSavedTeamByName(savedTeamNamesRef.current, teamName, category);
    const builtinBot = category === 'bot' ? findBuiltinBotTeamByName(teamName) : undefined;
    const anyBotCombo =
      category === 'bot' && !builtinBot ? findAnyBotComboTeamByName(teamName) : undefined;
    const targetMembers =
      saved && saved.memberNames.length > 0
        ? saved.memberNames
        : builtinBot?.memberNames ?? anyBotCombo?.memberNames ?? [];
    if (targetMembers.length === 0) return;

    const resolved = resolveSavedTeamLineupSelection({
      targetTeam: category === 'human' ? 'team1' : 'team2',
      savedMembers: targetMembers,
      currentHumanName: humanSetup.name,
      currentBots: selectedBots,
      availableRosterNames: availableRoster.map((p) => p.name),
      humanProfileNames: customPlayers.filter((cp) => cp.isHumanProfile).map((cp) => cp.name),
    });

    if (
      resolved.nextHumanName &&
      resolved.nextHumanName.toLowerCase() !== humanSetup.name.trim().toLowerCase()
    ) {
      const prof = availableRoster.find(
        (p) => p.name.toLowerCase() === resolved.nextHumanName.toLowerCase()
      );
      if (prof) {
        const savedPhoto = getSavedPhotoForName(savedPlayerPhotos, prof.name);
        setHumanSetup({
          name: prof.name,
          gender: prof.gender,
          avatarId: savedPhoto ? 'custom' : prof.defaultAvatarId,
          customAvatarDataUrl: savedPhoto,
        });
      }
    }

    const reconciledBots = reconcileBotLineup(
      resolved.nextHumanName,
      lang,
      customPlayers,
      resolved.nextBots
    );
    setSelectedBots(reconciledBots);
    setTeamNamesSetup((prev) => ({
      ...prev,
      team1: category === 'human' ? teamName : prev.team1,
      team2: resolveBotPairTeamName(reconciledBots[0], reconciledBots[2]),
    }));

    if (resolved.conflictNotices.length > 0) {
      const notice = resolved.conflictNotices
        .map((c) => {
          if (c.action === 'moved_from_team2') {
            return fr
              ? `${c.playerName} déplacé vers Équipe 1 (${c.replacementName ?? 'autre joueur'} passe en Équipe 2 pour éviter un doublon).`
              : `${c.playerName} moved from Team 2 to Team 1 (${c.replacementName ?? 'another player'} filled Team 2 so no player is on both teams).`;
          }
          return fr
            ? `${c.playerName} joue déjà dans l’Équipe 1 — ${c.replacementName ?? 'un autre joueur'} a été assigné en Équipe 2.`
            : `${c.playerName} is already on Team 1 — ${c.replacementName ?? 'another player'} filled Team 2 so no player plays for both teams.`;
        })
        .join(' ');
      setTeamNameFeedback(notice);
    }
  };

  const handleDeleteSavedTeamName = (id: string) => {
    const { removed, nextList } = removeSavedTeamName(savedTeamNames, id);
    if (!removed) return;
    soundFx.playTap();
    setTeamNameFeedback(null);
    setSavedTeamNames(nextList);
    saveSavedTeamNames(nextList);
    if (
      removed.category === 'bot' &&
      teamNamesSetup.team2.trim().toLowerCase() === removed.name.trim().toLowerCase()
    ) {
      setTeamNamesSetup((prev) => ({
        ...prev,
        team2: resolveDefaultBotTeamName(selectedBots[0], selectedBots[2]),
      }));
    }
    if (cloudUser?.emailVerified) {
      void deleteCloudSavedTeam(cloudUser.uid, removed.id, removed.category).catch((err) =>
        console.error('Failed to delete saved team name from cloud:', err)
      );
    }
    showFeedback(
      fr
        ? `Équipe « ${removed.name} » supprimée.`
        : `Team "${removed.name}" deleted.`
    );
  };

  const handleRenameBotAvatar = (
    botId: string,
    newName: string
  ): { ok: boolean; reason?: string } => {
    const res = renameBotInOverrides(botNameOverrides, botId, newName, customPlayers);
    if (!res.ok) {
      return { ok: false, reason: res.reason };
    }
    saveBotNameOverrides(res.nextOverrides);
    setBotNameOverrides(res.nextOverrides);
    if (cloudUser?.emailVerified) {
      const nextOverride = res.nextOverrides[botId];
      if (nextOverride) {
        void upsertCloudBotOverride(cloudUser.uid, botId, nextOverride).catch((err) =>
          console.error('Failed to sync bot rename to cloud:', err)
        );
      } else {
        void deleteCloudBotOverride(cloudUser.uid, botId).catch((err) =>
          console.error('Failed to delete bot rename override from cloud:', err)
        );
      }
    }

    if (res.previousName && res.updatedName && res.previousName !== res.updatedName) {
      const prevNorm = res.previousName.trim().toLowerCase();
      const updatedName = res.updatedName;

      // Sync selected bot seats if this bot is currently in the lineup
      const nextBotsAfterRename = selectedBots.map((seatName) =>
        seatName.trim().toLowerCase() === prevNorm ? updatedName : seatName
      ) as [string, string, string];
      setSelectedBots(nextBotsAfterRename);

      // Always keep Team 2 bot team name synced if one of its bots was renamed
      if (
        selectedBots[0].trim().toLowerCase() === prevNorm ||
        selectedBots[2].trim().toLowerCase() === prevNorm
      ) {
        setTeamNamesSetup((prev) => ({
          ...prev,
          team2: resolveBotPairTeamName(nextBotsAfterRename[0], nextBotsAfterRename[2]),
        }));
      }

      // Sync humanSetup if user happened to select this profile name
      if (humanSetup.name.trim().toLowerCase() === prevNorm) {
        setHumanSetup((prev) => ({ ...prev, name: updatedName }));
      }

      // Migrate saved photo key if any
      const oldPhotoKey = normalizePlayerPhotoKey(res.previousName);
      const newPhotoKey = normalizePlayerPhotoKey(updatedName);
      if (oldPhotoKey !== newPhotoKey && savedPlayerPhotos[oldPhotoKey]) {
        const nextPhotos = { ...savedPlayerPhotos };
        nextPhotos[newPhotoKey] = nextPhotos[oldPhotoKey];
        delete nextPhotos[oldPhotoKey];
        setSavedPlayerPhotos(nextPhotos);
        savePlayerPhotos(nextPhotos);
      }

      // Sync active & saved game players
      const updateGamePlayers = (g: GameState | null): GameState | null => {
        if (!g) return g;
        let changed = false;
        const players = g.players.map((p) => {
          if (p.name.trim().toLowerCase() === prevNorm) {
            changed = true;
            return { ...p, name: updatedName };
          }
          return p;
        });
        return changed ? { ...g, players } : g;
      };
      setGame((prev) => updateGamePlayers(prev));
      setSavedGame((prev) => updateGamePlayers(prev));

      // Sync standings, bot league records & saved team rosters with the updated bot name
      renamePlayerInStandingsStore(res.previousName, updatedName);
      const teamSync = renamePlayerInSavedTeams(
        savedTeamNamesRef.current,
        res.previousName,
        updatedName
      );
      if (teamSync.changedTeams.length > 0) {
        setSavedTeamNames(teamSync.nextList);
        saveSavedTeamNames(teamSync.nextList);
        if (cloudUser?.emailVerified) {
          teamSync.changedTeams.forEach((tm) => {
            void upsertCloudSavedTeam(cloudUser.uid, tm).catch((err) =>
              console.error('Failed to sync renamed player in saved team:', err)
            );
          });
        }
      }
    }

    soundFx.playTap();
    if (res.updatedName) {
      showFeedback(
        fr
          ? `Avatar renommé en « ${res.updatedName} » !`
          : `Avatar renamed to "${res.updatedName}"!`
      );
    }
    return { ok: true };
  };

  const handleUpdateCustomPlayer = (
    id: string,
    rawName: string,
    gender: PlayerGender,
    defaultAvatarId: string,
    skillLevel: BotSkillLevel = 'intermediate',
    clearPersonalPhoto = false,
    isHumanProfile?: boolean
  ): boolean => {
    const result = updateCustomPlayerInList(
      customPlayers,
      id,
      { name: rawName, gender, defaultAvatarId, skillLevel, isHumanProfile },
      lang
    );
    if (!result.ok || !result.updated || !result.previous) {
      return false;
    }

    const prev = result.previous;
    const updated = result.updated;
    setCustomPlayers(result.nextList);
    saveCustomPlayers(result.nextList);
    if (cloudUser?.emailVerified) {
      void upsertCloudHumanPlayer(cloudUser.uid, updated).catch((err) =>
        console.error('Failed to update custom player in cloud:', err)
      );
    }

    if (prev.name.trim().toLowerCase() !== updated.name.trim().toLowerCase()) {
      const teamSync = renamePlayerInSavedTeams(savedTeamNamesRef.current, prev.name, updated.name);
      if (teamSync.changedTeams.length > 0) {
        setSavedTeamNames(teamSync.nextList);
        saveSavedTeamNames(teamSync.nextList);
        if (cloudUser?.emailVerified) {
          teamSync.changedTeams.forEach((tm) => {
            void upsertCloudSavedTeam(cloudUser.uid, tm).catch((err) =>
              console.error('Failed to sync renamed player in saved team:', err)
            );
          });
        }
      }
      setSelectedBots((curr) =>
        curr.map((seatName) =>
          seatName.trim().toLowerCase() === prev.name.trim().toLowerCase() ? updated.name : seatName
        ) as [string, string, string]
      );
    }

    const oldKey = normalizePlayerPhotoKey(prev.name);
    const newKey = normalizePlayerPhotoKey(updated.name);
    let activePhoto: string | undefined = savedPlayerPhotos[oldKey];

    if (clearPersonalPhoto) {
      activePhoto = undefined;
      if (oldKey in savedPlayerPhotos || newKey in savedPlayerPhotos) {
        setSavedPlayerPhotos((curr) => {
          const next = { ...curr };
          delete next[oldKey];
          delete next[newKey];
          savePlayerPhotos(next);
          return next;
        });
      }
    } else if (oldKey !== newKey && oldKey in savedPlayerPhotos) {
      setSavedPlayerPhotos((curr) => {
        const next = { ...curr };
        const data = next[oldKey];
        delete next[oldKey];
        if (data) next[newKey] = data;
        savePlayerPhotos(next);
        return next;
      });
    }

    if (humanSetup.name.trim().toLowerCase() === prev.name.trim().toLowerCase()) {
      setHumanSetup({
        name: updated.name,
        gender: updated.gender,
        avatarId: activePhoto ? 'custom' : updated.defaultAvatarId,
        customAvatarDataUrl: activePhoto,
      });
    }

    soundFx.playTap();
    showFeedback(
      fr
        ? `Joueur « ${updated.name} » mis à jour !`
        : `Player "${updated.name}" updated!`
    );
    return true;
  };

  const handleToggleCustomPlayerHuman = (id: string) => {
    const target = customPlayers.find((c) => c.id === id);
    if (!target) return;
    soundFx.playTap();
    const nextHuman = !target.isHumanProfile;
    const updatedTarget: SavedCustomPlayer = { ...target, isHumanProfile: nextHuman };
    const nextList = customPlayers.map((c) => (c.id === id ? updatedTarget : c));
    setCustomPlayers(nextList);
    saveCustomPlayers(nextList);
    if (cloudUser?.emailVerified) {
      void upsertCloudHumanPlayer(cloudUser.uid, updatedTarget).catch((err) =>
        console.error('Failed to sync player type change to cloud:', err)
      );
    }
    showFeedback(
      nextHuman
        ? fr
          ? `« ${target.name} » étiqueté comme joueur Humain.`
          : `"${target.name}" tagged as Human player.`
        : fr
          ? `« ${target.name} » changé en Bot IA.`
          : `"${target.name}" switched to AI Bot.`
    );
  };

  const handleDeleteCustomPlayer = (id: string) => {
    const { removed, nextList } = removeCustomPlayerFromList(customPlayers, id);
    if (!removed) return;
    soundFx.playTap();
    setCustomPlayers(nextList);
    saveCustomPlayers(nextList);
    if (cloudUser?.emailVerified) {
      void deleteCloudHumanPlayer(cloudUser.uid, removed.id).catch((err) =>
        console.error('Failed to delete custom player from cloud:', err)
      );
    }

    const teamSync = removePlayerFromSavedTeams(savedTeamNamesRef.current, removed.name);
    if (teamSync.changedTeams.length > 0) {
      setSavedTeamNames(teamSync.nextList);
      saveSavedTeamNames(teamSync.nextList);
      if (cloudUser?.emailVerified) {
        teamSync.changedTeams.forEach((tm) => {
          void upsertCloudSavedTeam(cloudUser.uid, tm).catch((err) =>
            console.error('Failed to sync deleted player removal in saved team:', err)
          );
        });
      }
    }

    const photoKey = normalizePlayerPhotoKey(removed.name);
    if (photoKey in savedPlayerPhotos) {
      setSavedPlayerPhotos((prev) => {
        const next = { ...prev };
        delete next[photoKey];
        savePlayerPhotos(next);
        return next;
      });
    }

    if (humanSetup.name.trim().toLowerCase() === removed.name.trim().toLowerCase()) {
      const nextHuman = nextList.find((cp) => cp.isHumanProfile);
      if (nextHuman) {
        const nextPhoto = getSavedPhotoForName(savedPlayerPhotos, nextHuman.name);
        setHumanSetup({
          name: nextHuman.name,
          gender: nextHuman.gender,
          avatarId: nextPhoto ? 'custom' : nextHuman.defaultAvatarId,
          customAvatarDataUrl: nextPhoto,
        });
      } else {
        userExplicitlyPickedPlayerRef.current = false;
        setHumanSetup(getDefaultFallbackHumanProfile());
      }
    }

    showFeedback(
      fr ? `Joueur « ${removed.name} » supprimé.` : `Player "${removed.name}" deleted.`
    );
  };

  const handleUploadPhotoForPlayer = (
    playerName: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    const trimmedName = playerName.trim();
    if (!file || !trimmedName) return;

    const renderSquareDataUrl = (img: HTMLImageElement, size: number, quality: number): string | null => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      return canvas.toDataURL('image/jpeg', quality);
    };

    const reader = new FileReader();
    reader.onloadend = () => {
      inputEl.value = '';
    };
    reader.onerror = () => {
      showFeedback(
        fr ? 'Impossible de lire cette photo.' : 'Could not read that photo file.'
      );
    };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        showFeedback(
          fr ? 'Format photo non pris en charge.' : 'Unsupported image format.'
        );
      };
      img.onload = () => {
        const key = normalizePlayerPhotoKey(trimmedName);
        let dataUrl = renderSquareDataUrl(img, 160, 0.82);
        if (!dataUrl) return;

        setSavedPlayerPhotos((prev) => {
          let candidate = { ...prev, [key]: dataUrl as string };
          if (!savePlayerPhotos(candidate)) {
            const smaller = renderSquareDataUrl(img, 112, 0.72);
            if (smaller) {
              dataUrl = smaller;
              candidate = { ...prev, [key]: smaller };
              savePlayerPhotos(candidate);
            }
          }
          return candidate;
        });

        setHumanSetup((prev) => {
          if (normalizePlayerPhotoKey(prev.name) !== key) return prev;
          return {
            ...prev,
            avatarId: 'custom',
            customAvatarDataUrl: dataUrl ?? undefined,
          };
        });

        soundFx.playTap();
        showFeedback(
          fr
            ? `Photo enregistrée pour ${trimmedName}`
            : `Photo saved for ${trimmedName}`
        );
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleResetPlayerToDefaultAvatar = (playerName: string) => {
    const trimmedName = playerName.trim();
    if (!trimmedName) return;
    soundFx.playTap();
    const key = normalizePlayerPhotoKey(trimmedName);
    setSavedPlayerPhotos((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      savePlayerPhotos(next);
      return next;
    });
    setHumanSetup((prev) => {
      if (normalizePlayerPhotoKey(prev.name) !== key) return prev;
      return {
        ...prev,
        avatarId: getDefaultAvatarIdForPlayer(trimmedName, prev.gender, customPlayers),
        customAvatarDataUrl: undefined,
      };
    });
    showFeedback(
      fr
        ? `Avatar par défaut remis pour ${trimmedName}`
        : `Default avatar restored for ${trimmedName}`
    );
  };

  const handleSelectBotSeat = (seatIdx: 0 | 1 | 2, newName: string) => {
    soundFx.playTap();
    setTeamNameFeedback(null);
    const next: [string, string, string] = [...selectedBots];
    const existingIdx = next.findIndex((n) => n === newName);
    let swapped = false;
    if (existingIdx !== -1 && existingIdx !== seatIdx) {
      // Cleanly swap seats so no player (human or bot) plays on both teams at once
      next[existingIdx] = next[seatIdx];
      swapped = true;
    }
    next[seatIdx] = newName;
    const reconciled = reconcileBotLineup(
      humanSetup.name.trim(),
      lang,
      customPlayers,
      next
    );
    setSelectedBots(reconciled);

    if (swapped) {
      setTeamNameFeedback(
        fr
          ? `${newName} a changé d’équipe avec ${next[existingIdx]} — aucun joueur ne peut jouer pour les deux équipes.`
          : `${newName} swapped seats with ${next[existingIdx]} — a player cannot play for both teams at once.`
      );
    }

    // Keep saved team rosters associated with the newly assigned players
    let updatedList = savedTeamNamesRef.current;
    if (seatIdx === 1 || existingIdx === 1) {
      updatedList = syncSavedTeamRosterIfSaved(
        teamNamesSetup.team1,
        'human',
        [humanSetup.name, reconciled[1]],
        updatedList
      );
    }
    if (seatIdx === 0 || seatIdx === 2 || existingIdx === 0 || existingIdx === 2) {
      setTeamNamesSetup((prev) => ({
        ...prev,
        team2: resolveBotPairTeamName(reconciled[0], reconciled[2]),
      }));
    }

    // When selecting or changing your Teammate (seatIdx === 1), flash-highlight and scroll right up to the top of Team Setup
    if (seatIdx === 1) {
      setPartnerHighlightFlash(true);
      if (partnerFlashTimerRef.current) window.clearTimeout(partnerFlashTimerRef.current);
      partnerFlashTimerRef.current = window.setTimeout(() => setPartnerHighlightFlash(false), 950);
      window.requestAnimationFrame(() => {
        teamSetupRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  };

  /** Rotates the 3 table companions around You so friends can play with & against each other in 1 tap */
  const handleCyclePartners = () => {
    soundFx.playTap();
    setTeamNameFeedback(null);
    // [opp1, partner, opp2] -> [partner, opp2, opp1]
    const rotated: [string, string, string] = [selectedBots[1], selectedBots[2], selectedBots[0]];
    const reconciled = reconcileBotLineup(humanSetup.name.trim(), lang, customPlayers, rotated);
    setSelectedBots(reconciled);
    setTeamNamesSetup((prev) => ({
      ...prev,
      team2: resolveBotPairTeamName(reconciled[0], reconciled[2]),
    }));
    setPartnerHighlightFlash(true);
    if (partnerFlashTimerRef.current) window.clearTimeout(partnerFlashTimerRef.current);
    partnerFlashTimerRef.current = window.setTimeout(() => setPartnerHighlightFlash(false), 700);
  };

  const handleRandomizeBots = () => {
    soundFx.playTap();
    setTeamNameFeedback(null);
    const humanNorm = humanSetup.name.trim().toLowerCase();
    const pool = availableRoster
      .map((p) => p.name)
      .filter((n) => n.toLowerCase() !== humanNorm);
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const nextBots: [string, string, string] = [shuffled[0], shuffled[1], shuffled[2]];
    setSelectedBots(nextBots);
    setTeamNamesSetup((prev) => ({
      ...prev,
      team2: resolveBotPairTeamName(nextBots[0], nextBots[2]),
    }));
  };

  const launchSoloMatch = (
    finalBots: [string, string, string],
    cleanSetup: HumanPlayerSetup,
    resolvedTeamNames: Record<TeamId, string>
  ) => {
    setActiveCupMatch(null);
    setGameSetupModalOpen(false);
    soundFx.playMeld();
    setSelectedIds([]);
    clearJustDrawn();
    setTableViewOpen(false);
    setBotPaused(false);
    setRuleAlert(null);
    setHumanGoOutApproved(null);
    setActiveHint(null);
    setWildPairings({});
    setImpureBuilderOpen(false);
    setQuitConfirmOpen(false);
    setPartnerAskModal(null);
    setTurnMeldHistory([]);
    setMeldTab('both');
    setRoundStatsModalOpen(false);
    setStatusStripCollapsed(false);
    setFootPopup(null);
    setActionLogOpen(false);
    setSeenActionIds([]);
    setPendingMeldChoice(null);
    const fresh = createInitialRoundState(
      1,
      { team1: 0, team2: 0 },
      [],
      0,
      finalBots,
      cleanSetup,
      savedPlayerPhotos,
      customPlayers,
      resolvedTeamNames
    );
    setGame(fresh);
  };

  const startNewMatch = () => {
    const cleanName = resolveEffectiveHumanName(humanSetup.name);
    const finalBots = reconcileBotLineup(cleanName, lang, customPlayers, selectedBots);
    const dupCheck = validateTableLineupNoDuplicates(
      [cleanName, finalBots[1]],
      [finalBots[0], finalBots[2]]
    );
    if (!dupCheck.ok) {
      setTeamNameFeedback(
        fr
          ? `Conflit d’équipe : ${dupCheck.duplicateNames.join(', ')} ne peut pas jouer dans les deux équipes en même temps.`
          : `Team conflict: ${dupCheck.duplicateNames.join(', ')} cannot play on both teams at the same time.`
      );
      setTeamSetupModalOpen(true);
      return;
    }

    const savedPhoto = getSavedPhotoForName(savedPlayerPhotos, cleanName);
    const cleanSetup: HumanPlayerSetup = {
      ...humanSetup,
      name: cleanName,
      avatarId: savedPhoto ? 'custom' : humanSetup.avatarId,
      customAvatarDataUrl: savedPhoto,
    };
    const resolvedTeamNames: Record<TeamId, string> = {
      team1: teamNamesSetup.team1.trim() || `${cleanName} & ${finalBots[1]}`,
      team2: resolveBotPairTeamName(finalBots[0], finalBots[2]),
    };
    launchSoloMatch(finalBots, cleanSetup, resolvedTeamNames);
  };

  const startQuickGame = () => {
    soundFx.playTap();
    setQuickDifficultyModalOpen(true);
  };

  const handleSelectQuickGameDifficulty = (level: BotSkillLevel) => {
    setQuickDifficultyModalOpen(false);
    setLastQuickDifficulty(level);
    saveLastQuickDifficulty(level);
    setQuickLeagueOptOut(false);

    const ensured = ensureQuickGameLeagueForDifficulty(cupLeagues, level, {
      lang,
      savedTeams: savedTeamNames,
      availableRoster,
      currentHumanName: humanSetup.name,
    });
    const syncedLeague = syncUnplayedQuickLeagueHumanName(ensured.league, humanSetup.name);
    const leagueChanged = ensured.created || syncedLeague !== ensured.league;
    if (leagueChanged) {
      const nextLeagues = [
        syncedLeague,
        ...ensured.leagues.filter((item) => item.id !== syncedLeague.id),
      ].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      setCupLeagues(nextLeagues);
      saveCupLeagues(nextLeagues);
      if (cloudUser?.emailVerified) {
        void upsertCloudCupLeague(cloudUser.uid, syncedLeague).catch((err) => {
          console.error('Failed to sync quick game league to cloud:', err);
        });
      }
    }

    const nextQuickMatch = getNextHumanCupMatchContext(syncedLeague, lang);
    if (nextQuickMatch) {
      handlePlaySoloCupMatch({ ...nextQuickMatch, difficulty: level });
      return;
    }

    const quick = buildQuickGameSetup({
      humanName: humanSetup.name,
      roster: availableRoster,
      lang,
    });
    const savedPhoto = getSavedPhotoForName(savedPlayerPhotos, quick.humanName);
    const cleanSetup: HumanPlayerSetup = {
      ...humanSetup,
      name: quick.humanName,
      avatarId: savedPhoto ? 'custom' : humanSetup.avatarId,
      customAvatarDataUrl: savedPhoto,
    };
    launchSoloMatch(quick.bots, cleanSetup, quick.teamNames);
  };

  const handleOpenQuickStandingsForDifficulty = (level: BotSkillLevel) => {
    setQuickDifficultyModalOpen(false);
    setLastQuickDifficulty(level);
    saveLastQuickDifficulty(level);
    setQuickLeagueOptOut(false);

    const ensured = ensureQuickGameLeagueForDifficulty(cupLeagues, level, {
      lang,
      savedTeams: savedTeamNames,
      availableRoster,
      currentHumanName: humanSetup.name,
    });
    const syncedLeague = syncUnplayedQuickLeagueHumanName(ensured.league, humanSetup.name);
    if (ensured.created || syncedLeague !== ensured.league) {
      const nextLeagues = [
        syncedLeague,
        ...ensured.leagues.filter((item) => item.id !== syncedLeague.id),
      ].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      setCupLeagues(nextLeagues);
      saveCupLeagues(nextLeagues);
      if (cloudUser?.emailVerified) {
        void upsertCloudCupLeague(cloudUser.uid, syncedLeague).catch((err) => {
          console.error('Failed to sync quick game league to cloud:', err);
        });
      }
    }

    setStandingsInitialTab('cupLeague');
    setShowStandingsModal(true);
  };

  const handlePlaySoloCupMatch = (ctx: ActiveCupMatchContext) => {
    const myPlayers = ctx.localUserOnHome ? ctx.homePlayers : ctx.awayPlayers;
    const oppPlayers = ctx.localUserOnHome ? ctx.awayPlayers : ctx.homePlayers;
    const currentHumanNorm = humanSetup.name.trim().toLowerCase();
    const matchIdx = myPlayers.findIndex((p) => p.trim().toLowerCase() === currentHumanNorm);
    const seat0Name = matchIdx === 1 ? myPlayers[1] : myPlayers[0];
    const partnerName = matchIdx === 1 ? myPlayers[0] : myPlayers[1];
    const finalBots: [string, string, string] = [oppPlayers[0], partnerName, oppPlayers[1]];

    const rosterEntry = availableRoster.find(
      (r) => r.name.trim().toLowerCase() === seat0Name.trim().toLowerCase()
    );
    const savedPhoto = getSavedPhotoForName(savedPlayerPhotos, seat0Name);
    const cleanSetup: HumanPlayerSetup = {
      name: seat0Name,
      gender:
        seat0Name.trim().toLowerCase() === currentHumanNorm
          ? humanSetup.gender
          : rosterEntry?.gender ?? humanSetup.gender,
      avatarId: savedPhoto
        ? 'custom'
        : seat0Name.trim().toLowerCase() === currentHumanNorm
          ? humanSetup.avatarId
          : rosterEntry?.defaultAvatarId ?? humanSetup.avatarId,
      customAvatarDataUrl: savedPhoto,
    };

    const resolvedTeamNames: Record<TeamId, string> = {
      team1: ctx.localUserOnHome ? ctx.homeTeamName : ctx.awayTeamName,
      team2: ctx.localUserOnHome ? ctx.awayTeamName : ctx.homeTeamName,
    };

    setMpSession(null);
    setMpRoom(null);
    setActiveCupMatch(ctx);
    setShowStandingsModal(false);
    setStandingsTournamentSlug(null);

    soundFx.playMeld();
    setSelectedIds([]);
    clearJustDrawn();
    setTableViewOpen(false);
    setBotPaused(false);
    setRuleAlert(null);
    setHumanGoOutApproved(null);
    setActiveHint(null);
    setWildPairings({});
    setImpureBuilderOpen(false);
    setQuitConfirmOpen(false);
    setPartnerAskModal(null);
    setTurnMeldHistory([]);
    setMeldTab('both');
    setRoundStatsModalOpen(false);
    setStatusStripCollapsed(false);
    setFootPopup(null);
    setActionLogOpen(false);
    setSeenActionIds([]);
    setPendingMeldChoice(null);

    const fresh = createInitialRoundState(
      1,
      { team1: 0, team2: 0 },
      [],
      0,
      finalBots,
      cleanSetup,
      savedPlayerPhotos,
      customPlayers,
      resolvedTeamNames
    );
    if (ctx.difficulty) {
      setLastQuickDifficulty(ctx.difficulty);
      saveLastQuickDifficulty(ctx.difficulty);
      for (let i = 1; i < fresh.players.length; i++) {
        if (!fresh.players[i].isHuman) {
          fresh.players[i].skillLevel = ctx.difficulty;
        }
      }
    }
    setGame(fresh);
  };

  const handlePlayMultiplayerCupMatch = (ctx: ActiveCupMatchContext) => {
    setActiveCupMatch(ctx);
    setShowStandingsModal(false);
    setStandingsTournamentSlug(null);
    setMpSession(null);
    setMpRoom(null);
    setGame(null);
    setMpInitialJoinCode(null);
    setMpLobbyOpen(true);
  };

  const handlePlayPassAndPlayCupMatch = (ctx: ActiveCupMatchContext) => {
    setActiveCupMatch(ctx);
    setShowStandingsModal(false);
    setStandingsTournamentSlug(null);
    setMpSession(null);
    setMpRoom(null);
    setPassAndPlayHandoff(null);
    setPassAndPlayPreset({
      team1Name: ctx.homeTeamName,
      team2Name: ctx.awayTeamName,
      team1Players: ctx.homePlayers,
      team2Players: ctx.awayPlayers,
      team1IsHuman: ctx.homeTeamType === 'human',
      team2IsHuman: ctx.awayTeamType === 'human',
      bannerLabel: `${ctx.label} · ${ctx.homeTeamName} vs ${ctx.awayTeamName}`,
    });
    setPassAndPlaySetupOpen(true);
  };

  const handleStartPassAndPlayMatch = (config: PassAndPlayMatchConfig) => {
    soundFx.playMeld();
    setMpSession(null);
    setMpRoom(null);
    setPassAndPlaySetupOpen(false);
    setPassAndPlayPreset(null);
    setPassAndPlayHandoff(null);
    setSelectedIds([]);
    clearJustDrawn();
    setTableViewOpen(false);
    setBotPaused(false);
    setRuleAlert(null);
    setHumanGoOutApproved(null);
    setActiveHint(null);
    setWildPairings({});
    setImpureBuilderOpen(false);
    setQuitConfirmOpen(false);
    setPartnerAskModal(null);
    setTurnMeldHistory([]);
    setMeldTab('both');
    setRoundStatsModalOpen(false);
    setStatusStripCollapsed(false);
    setFootPopup(null);
    setActionLogOpen(false);
    setSeenActionIds([]);
    setPendingMeldChoice(null);

    const fresh = buildPassAndPlayRoundState({
      config,
      roundNumber: 1,
      teamScores: { team1: 0, team2: 0 },
      roundHistory: [],
      dealerOffset: 0,
      savedPhotos: savedPlayerPhotos,
      customPlayers,
    });
    setPassAndPlaySeatIndex(getFirstHumanSeatIndex(fresh));
    setGame(fresh);
  };

  const resumeSavedMatch = () => {
    if (!savedGame) return;
    soundFx.playTap();
    setSelectedIds([]);
    clearJustDrawn();
    setTableViewOpen(false);
    setBotPaused(false);
    setRuleAlert(null);
    setHumanGoOutApproved(null);
    setActiveHint(null);
    setWildPairings({});
    setImpureBuilderOpen(false);
    setQuitConfirmOpen(false);
    setPartnerAskModal(null);
    setFootPopup(null);
    setActionLogOpen(false);
    setPendingMeldChoice(null);
    // Sync any updated permanent personal photos onto the resumed match
    const syncedGame = structuredClone(savedGame) as GameState;
    for (const pl of syncedGame.players) {
      const savedPhoto = getSavedPhotoForName(savedPlayerPhotos, pl.name);
      if (savedPhoto) {
        pl.avatarId = 'custom';
        pl.customAvatarDataUrl = savedPhoto;
      } else if (pl.avatarId === 'custom') {
        pl.avatarId = getDefaultAvatarIdForPlayer(pl.name, pl.gender);
        pl.customAvatarDataUrl = undefined;
      }
    }
    prevInFootRef.current = syncedGame.players.map((p) => p.inFoot);
    if (isPassAndPlayGame(syncedGame, false)) {
      if (syncedGame.status === 'CUT_DECK') {
        setPassAndPlaySeatIndex(
          getNextPendingCut22HumanSeat(syncedGame) ??
            getNextPendingFirstCutHumanSeat(syncedGame) ??
            getFirstHumanSeatIndex(syncedGame)
        );
        setPassAndPlayHandoff(null);
      } else if (syncedGame.status === 'PLAYING') {
        const curIdx = syncedGame.currentPlayerIndex as 0 | 1 | 2 | 3;
        if (syncedGame.players[curIdx]?.isHuman) {
          setPassAndPlaySeatIndex(curIdx);
          setPassAndPlayHandoff({
            reason: 'TURN',
            targetSeatIndex: curIdx,
            lastActionText: fr ? syncedGame.lastActionTextFr : syncedGame.lastActionText,
          });
        } else {
          setPassAndPlaySeatIndex(getFirstHumanSeatIndex(syncedGame));
          setPassAndPlayHandoff(null);
        }
      } else {
        setPassAndPlayHandoff(null);
      }
    } else {
      setPassAndPlayHandoff(null);
    }
    setGame(syncedGame);
  };

  const handleSaveGame = (exitToMenu = false) => {
    if (!game) return;
    if (mpSession) {
      soundFx.playMeld();
      const code = mpSession.roomCode;
      const amHost = Boolean(mpRoom && mpRoom.hostUid === mpSession.uid);
      if (exitToMenu) {
        if (amHost && mpRoom?.status !== 'FINISHED' && mpRoom?.status !== 'CANCELLED') {
          void pauseMultiplayerRoom(code).catch((err) =>
            console.error('Failed to pause multiplayer room:', err)
          );
        }
        setQuitConfirmOpen(false);
        setSelectedIds([]);
        clearJustDrawn();
        setTableViewOpen(false);
        setBotPaused(false);
        setActiveHint(null);
        setWildPairings({});
        setImpureBuilderOpen(false);
        setPartnerAskModal(null);
        setPendingMpSession(mpSession);
        setPendingMpRoom(mpRoom ? { ...mpRoom, status: mpRoom.state ? 'PAUSED' : 'LOBBY', hostActive: false } : null);
        setMpSyncModalOpen(false);
        setMpSyncError(null);
        setMpSession(null);
        setMpRoom(null);
        setGame(null);
        showFeedback(
          amHost
            ? fr
              ? `Partie ${code} mise en pause ! Retrouvez-la dans Jouer entre Amis → En cours pour reconnecter tout le monde.`
              : `Match ${code} paused & saved! Open Play with Friends → In Progress to resume it with everyone.`
            : fr
              ? `Table ${code} quittée. Retrouvez-la dans Jouer entre Amis → En cours dès que l’hôte reprend.`
              : `Left table ${code}. Open Play with Friends → In Progress once the host resumes.`
        );
      } else {
        showFeedback(
          fr
            ? `Table ${code} sauvegardée en temps réel !`
            : `Table ${code} is saved live in real time!`
        );
      }
      return;
    }
    try {
      const snapshot = structuredClone(game) as GameState;
      localStorage.setItem(STORAGE_GAME_KEY, JSON.stringify(snapshot));
      setSavedGame(snapshot);
      soundFx.playMeld();
      setJustSavedFlash(true);
      if (savedFlashTimerRef.current) window.clearTimeout(savedFlashTimerRef.current);
      savedFlashTimerRef.current = window.setTimeout(() => setJustSavedFlash(false), 2200);
      if (exitToMenu) {
        setQuitConfirmOpen(false);
        setSelectedIds([]);
        clearJustDrawn();
        setTableViewOpen(false);
        setBotPaused(false);
        setActiveHint(null);
        setWildPairings({});
        setImpureBuilderOpen(false);
        setPartnerAskModal(null);
        setGame(null);
      } else {
        showFeedback(
          fr
            ? 'Partie sauvegardée ! Vous pourrez continuer plus tard.'
            : 'Game saved! You can continue later.'
        );
      }
    } catch {
      showFeedback(fr ? 'Impossible de sauvegarder la partie.' : 'Could not save game progress.');
    }
  };

  const handleQuitWithoutSaving = () => {
    soundFx.playTap();
    if (mpSession) {
      const code = mpSession.roomCode;
      const amHost = Boolean(mpRoom && mpRoom.hostUid === mpSession.uid);
      clearActiveMultiplayerSession();
      if (amHost && mpRoom?.status !== 'FINISHED') {
        void cancelMultiplayerRoom(code).catch((err) =>
          console.error('Failed to cancel multiplayer room:', err)
        );
      } else {
        void leaveMultiplayerRoom(code, lang);
      }
      setMpSession(null);
      setMpRoom(null);
      setPendingMpSession(null);
      setPendingMpRoom(null);
      setMpSyncModalOpen(false);
      setMpSyncError(null);
    }
    setQuitConfirmOpen(false);
    setSelectedIds([]);
    clearJustDrawn();
    setTableViewOpen(false);
    setBotPaused(false);
    setRuleAlert(null);
    setHumanGoOutApproved(null);
    setActiveHint(null);
    setWildPairings({});
    setImpureBuilderOpen(false);
    setPartnerAskModal(null);
    setFootPopup(null);
    setActionLogOpen(false);
    setPendingMeldChoice(null);
    setActiveCupMatch(null);
    setPassAndPlayHandoff(null);
    setGame(null);
  };

  const handleAnswerPartnerGoOut = (approved: boolean) => {
    if (!game) return;
    soundFx.playTap();
    // Case 1: Human partner in multiplayer asked us across devices
    if (mpRoom?.pendingGoOutRequest && mpRoom.pendingGoOutRequest.partnerSeatIndex === localSeatIndex) {
      const req = mpRoom.pendingGoOutRequest;
      const myName = game.players[localSeatIndex]?.name ?? 'Partner';
      const next = structuredClone(game) as GameState;
      next.humanGoOutReply = {
        requesterIndex: req.requesterSeatIndex,
        partnerName: myName,
        approved,
        nonce: Date.now(),
      };
      next.lastActionText = approved
        ? `${myName} approved ${req.requesterName} finishing the round!`
        : `${myName} asked ${req.requesterName} not to finish this turn.`;
      next.lastActionTextFr = approved
        ? `${myName} a accepté que ${req.requesterName} termine la manche !`
        : `${myName} a demandé à ${req.requesterName} de continuer à jouer.`;
      commitGameState(next, null);
      return;
    }
    // Case 2: Bot partner asked us
    if (!game.pendingGoOutRequest) return;
    const updated = executeBotTurn(game, approved);
    triggerBotTurnHighlight(game, updated);
    commitGameState(updated);
  };

  const handleAskPartnerToFinish = (
    pendingFinish?: { kind: 'meld'; mode: 'new' | 'extend' } | { kind: 'extend'; meldId: string }
  ) => {
    if (!game) return;
    soundFx.playTap();
    const partner = game.players[partnerSeatIndex];
    // Cross-device human partner approval in multiplayer
    if (mpSession && partner?.isHuman) {
      const partnerAssessment = assessPartnerGoOutWithThrees(game, partnerSeatIndex);
      const hp = game.players[localSeatIndex];
      mpPendingFinishActionRef.current = pendingFinish ?? null;
      const req: MpPendingGoOutRequest = {
        requesterSeatIndex: localSeatIndex,
        partnerSeatIndex,
        requesterName: hp?.name ?? 'Player',
        partnerHasThree: partnerAssessment.threesInHand > 0,
      };
      commitGameState(game, req);
      showFeedback(
        fr
          ? `Demande envoyée à ${partner.name}... en attente de sa réponse.`
          : `Asked ${partner.name} to finish... waiting for their answer.`
      );
      return;
    }

    // Offline Pass & Play human partner approval via Privacy Handoff Shield
    if (!mpSession && isPassAndPlay && partner?.isHuman) {
      const hp = game.players[localSeatIndex];
      setPassAndPlayHandoff({
        reason: 'GO_OUT_ASK',
        targetSeatIndex: partnerSeatIndex,
        requesterSeatIndex: localSeatIndex,
        requesterName: hp?.name ?? 'Player',
        pendingFinish,
      });
      return;
    }

    const reply = evaluateBotPartnerGoOutAnswer(game, partnerSeatIndex);
    setHumanGoOutApproved(reply.approved);
    let reasonText = fr ? reply.reasonFr : reply.reasonEn;
    // If partner says NO while human has already melded down to 1 card in Foot, bring back the last placed cards so they can discard validly
    const hp = game.players[localSeatIndex];
    if (!reply.approved && hp?.inFoot && hp.foot.length === 1 && turnMeldHistory.length > 0) {
      const restored = turnMeldHistory[turnMeldHistory.length - 1];
      setTurnMeldHistory((prev) => prev.slice(0, -1));
      setSelectedIds([]);
      commitGameState(restored);
      reasonText = fr
        ? `${reply.reasonFr} Vos dernières cartes placées ont été remises en main pour que vous puissiez défausser validement.`
        : `${reply.reasonEn} Your last placed cards were returned to your hand so you can end your turn with a valid discard.`;
    }
    setPartnerAskModal({
      approved: reply.approved,
      message: reasonText,
      pendingFinish: reply.approved ? pendingFinish : undefined,
    });
  };

  const handlePassAndPlayPartnerGoOutAnswer = (approved: boolean) => {
    if (!game || !passAndPlayHandoff || passAndPlayHandoff.reason !== 'GO_OUT_ASK') return;
    soundFx.playTap();
    const partnerName = game.players[passAndPlayHandoff.targetSeatIndex]?.name || 'Partner';
    setPassAndPlayHandoff({
      reason: 'GO_OUT_REPLY',
      targetSeatIndex: passAndPlayHandoff.requesterSeatIndex,
      partnerName,
      approved,
      pendingFinish: passAndPlayHandoff.pendingFinish,
    });
  };

  const handleConfirmPassAndPlayShield = () => {
    if (!passAndPlayHandoff) return;
    soundFx.playTap();
    const currentHandoff = passAndPlayHandoff;
    setPassAndPlayHandoff(null);

    if (currentHandoff.reason === 'GO_OUT_REPLY' && game) {
      setHumanGoOutApproved(currentHandoff.approved);
      let msg = currentHandoff.approved
        ? fr
          ? `${currentHandoff.partnerName} a dit OUI — vous pouvez terminer la manche !`
          : `${currentHandoff.partnerName} said YES — you may finish the round!`
        : fr
          ? `${currentHandoff.partnerName} a dit NON — gardez au moins une carte et continuez à jouer.`
          : `${currentHandoff.partnerName} said NO — keep at least 1 card and continue playing.`;

      const hp = game.players[currentHandoff.targetSeatIndex];
      if (!currentHandoff.approved && hp?.inFoot && hp.foot.length === 1 && turnMeldHistory.length > 0) {
        const restored = turnMeldHistory[turnMeldHistory.length - 1];
        setTurnMeldHistory((prev) => prev.slice(0, -1));
        setSelectedIds([]);
        setGame(restored);
        msg = fr
          ? `${currentHandoff.partnerName} a dit NON. Vos dernières cartes placées ont été remises en main pour défausser validement.`
          : `${currentHandoff.partnerName} said NO. Your last placed cards were returned to your hand so you can end your turn cleanly.`;
      }
      setPartnerAskModal({
        approved: currentHandoff.approved,
        message: msg,
        pendingFinish: currentHandoff.approved ? currentHandoff.pendingFinish : undefined,
      });
    }
  };

  const handleReturnLastTurnMelds = () => {
    if (turnMeldHistory.length === 0) return;
    soundFx.playTap();
    const restored = turnMeldHistory[turnMeldHistory.length - 1];
    setTurnMeldHistory((prev) => prev.slice(0, -1));
    setSelectedIds([]);
    setActiveHint(null);
    commitGameState(restored);
    showFeedback(
      fr
        ? 'Dernières cartes placées remises en main.'
        : 'Last placed cards returned to your hand.'
    );
  };

  const handleShufflePersonalDeck = () => {
    if (!game || game.status !== 'CUT_DECK') return;
    soundFx.playTap();
    if (isMultiplayer && mpSession) {
      void shuffleMultiplayerPersonalDeck(mpSession.roomCode, localSeatIndex).then((updated) => {
        if (updated) setGame(updated);
      });
      return;
    }
    const next = structuredClone(game) as GameState;
    next.players[localSeatIndex].personalDeck = shufflePersonalDeck(
      next.players[localSeatIndex].personalDeck
    );
    commitGameState(next);
  };

  const handlePerformCut = (cutCount: number) => {
    if (!game || game.status !== 'CUT_DECK') return;
    if (isMultiplayer && mpSession) {
      if (Math.round(cutCount) === 22) soundFx.playCanasta();
      else soundFx.playMeld();
      void submitMultiplayerCut22(mpSession.roomCode, localSeatIndex, cutCount).then((updated) => {
        if (updated) setGame(updated);
      });
      return;
    }
    if (isPassAndPlay) {
      if (Math.round(cutCount) === 22) soundFx.playCanasta();
      else soundFx.playMeld();
      const updated = applyMultiplayerCut22Submission(game, localSeatIndex, cutCount);
      const nextSeat =
        getNextPendingCut22HumanSeat(updated) ??
        getNextPendingFirstCutHumanSeat(updated) ??
        getFirstHumanSeatIndex(updated);
      setPassAndPlaySeatIndex(nextSeat);
      commitGameState(updated);
      return;
    }
    const resolved = resolveCutPhase(game, cutCount);
    const humanBonus = resolved.players[localSeatIndex]?.bonusEarned;
    if (humanBonus) soundFx.playCanasta();
    else soundFx.playMeld();
    commitGameState(resolved);
  };

  const handleSubmitMpFirstPlayerCut = (cutIndex: number) => {
    if (!game || game.status !== 'CUT_DECK') return;
    if (isPassAndPlay) {
      const updated = applyMultiplayerFirstPlayerCutSubmission(game, localSeatIndex, cutIndex);
      const nextSeat =
        getNextPendingFirstCutHumanSeat(updated) ?? getFirstHumanSeatIndex(updated);
      setPassAndPlaySeatIndex(nextSeat);
      commitGameState(updated);
      return;
    }
    if (!isMultiplayer || !mpSession) return;
    void submitMultiplayerFirstPlayerCut(mpSession.roomCode, localSeatIndex, cutIndex).then(
      (updated) => {
        if (updated) setGame(updated);
      }
    );
  };

  const handleFirstPlayerCutSound = (kind: 'cut' | 'tie' | 'win') => {
    if (kind === 'win') soundFx.playCanasta();
    else if (kind === 'tie') soundFx.playMeld();
    else soundFx.playTap();
  };

  const handleStartAfterCut = (winnerPlayerIndex?: number) => {
    if (!game || game.status !== 'CUT_DECK') return;
    soundFx.playTap();
    setSelectedIds([]);
    clearJustDrawn();
    if (isMultiplayer && mpSession) {
      void startMultiplayerRoundAfterCut(mpSession.roomCode, winnerPlayerIndex).then((updated) => {
        if (updated) setGame(updated);
      });
      return;
    }
    if (game.roundNumber === 1 && typeof winnerPlayerIndex === 'number') {
      const safeWinner = ((Math.trunc(winnerPlayerIndex) % 4) + 4) % 4;
      const starterName = game.players[safeWinner]?.name ?? game.players[0]?.name ?? 'You';
      commitGameState({
        ...game,
        status: 'PLAYING',
        currentPlayerIndex: safeWinner,
        dealerOffset: safeWinner,
        firstRoundStarterIndex: safeWinner,
        lastActionText: `Round 1 started! ${starterName} won the high-card cut and plays first.`,
        lastActionTextFr: `Manche 1 commencée ! ${starterName} a gagné la coupe et commence la partie.`,
      });
      return;
    }
    commitGameState({ ...game, status: 'PLAYING' });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFx.muted = next;
  };

  const humanPlayer: Player | undefined = game?.players[localSeatIndex];
  const isHumanTurn = Boolean(
    game && game.status === 'PLAYING' && game.currentPlayerIndex === localSeatIndex
  );
  const humanHasOpened = Boolean(game && humanPlayer && hasPlayerOpened(game, humanPlayer));

  // Order human hand by rank (asc/desc) while visually seating any dragged wild cards directly beside their chosen natural rank
  const humanActiveCards = useMemo(() => {
    if (!humanPlayer) return [];
    const baseSorted = sortCards(getActivePile(humanPlayer), sortMode);
    const activeNaturalRanks = new Set(
      baseSorted.filter((c) => !isWildCard(c) && !isThreeCard(c)).map((c) => c.rank)
    );

    const pairedWildsByRank = new Map<Rank, Card[]>();
    const pairedWildIds = new Set<string>();
    for (const c of baseSorted) {
      if (!isWildCard(c)) continue;
      const targetRank = wildPairings[c.id];
      if (targetRank && activeNaturalRanks.has(targetRank)) {
        const list = pairedWildsByRank.get(targetRank) || [];
        list.push(c);
        pairedWildsByRank.set(targetRank, list);
        pairedWildIds.add(c.id);
      }
    }

    if (pairedWildIds.size === 0) return baseSorted;

    const ordered: Card[] = [];
    for (let i = 0; i < baseSorted.length; i += 1) {
      const card = baseSorted[i];
      if (pairedWildIds.has(card.id)) continue;
      ordered.push(card);

      if (!isWildCard(card) && !isThreeCard(card) && pairedWildsByRank.has(card.rank)) {
        // Insert paired wild cards directly beside the last card of this rank
        let hasMoreOfRank = false;
        for (let k = i + 1; k < baseSorted.length; k += 1) {
          if (!pairedWildIds.has(baseSorted[k].id) && baseSorted[k].rank === card.rank) {
            hasMoreOfRank = true;
            break;
          }
        }
        if (!hasMoreOfRank) {
          ordered.push(...(pairedWildsByRank.get(card.rank) ?? []));
        }
      }
    }
    return ordered;
  }, [humanPlayer, sortMode, wildPairings]);

  const humanWildCardsInHand = useMemo(
    () => humanActiveCards.filter(isWildCard),
    [humanActiveCards]
  );

  const selectedCards = useMemo(() => {
    const set = new Set(selectedIds);
    return humanActiveCards.filter((c) => set.has(c.id));
  }, [humanActiveCards, selectedIds]);

  const selectedPoints = useMemo(
    () => selectedCards.reduce((sum, c) => sum + getCardPoints(c), 0),
    [selectedCards]
  );

  const handleToggleHandCardSize = () => {
    soundFx.playTap();
    setHandCardSize((prev) => {
      const next = cycleHandCardSize(prev);
      saveHandCardSize(next);
      return next;
    });
  };

  const handleToggleHandLayoutMode = () => {
    soundFx.playTap();
    setHandLayoutMode((prev) => {
      const next: HandLayoutMode = prev === 'twoRow' ? 'fan' : 'twoRow';
      saveHandLayoutMode(next);
      return next;
    });
  };

  const flashDoubleTapFeedback = (msg: string) => {
    setDoubleTapFeedback(msg);
    if (doubleTapFeedbackTimerRef.current) {
      window.clearTimeout(doubleTapFeedbackTimerRef.current);
    }
    doubleTapFeedbackTimerRef.current = window.setTimeout(() => {
      setDoubleTapFeedback(null);
    }, 1800);
  };

  const toggleCardSelect = (cardId: string) => {
    if (suppressClickCardIdRef.current === cardId) {
      suppressClickCardIdRef.current = null;
      return;
    }
    const tappedCard = humanActiveCards.find((c) => c.id === cardId);
    if (!tappedCard) {
      soundFx.playTap();
      setSelectedIds((prev) =>
        prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
      );
      return;
    }
    const res = resolveCardTapSelection({
      cards: humanActiveCards,
      tappedCard,
      currentSelectedIds: selectedIds,
      lastTap: lastCardTapRef.current,
      nowMs: Date.now(),
    });
    lastCardTapRef.current = res.nextLastTap;
    soundFx.playTap();
    setSelectedIds(res.nextSelectedIds);

    if (res.didDoubleTap) {
      const rankText = tappedCard.rank === 'JOKER' ? 'JKR' : tappedCard.rank;
      if (res.doubleTapAction === 'select_rank') {
        flashDoubleTapFeedback(
          fr ? `Tous les ${rankText} (${res.rankCount})` : `All ${res.rankCount}× ${rankText}`
        );
      } else if (res.doubleTapAction === 'deselect_rank') {
        flashDoubleTapFeedback(
          fr ? `${rankText} retirés` : `Cleared ${rankText}s`
        );
      }
    }
  };

  // Drag any wild card directly beside natural cards in your hand to build Impure melds like real life
  const handleHandWildPointerDown = (card: Card, e: React.PointerEvent) => {
    if (!isWildCard(card)) return;
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;

    const detectHandRank = (clientX: number, clientY: number): Rank | null => {
      const els = document.elementsFromPoint(clientX, clientY);
      for (const el of els) {
        const node = (el as HTMLElement).closest?.('[data-hand-drop-rank]') as HTMLElement | null;
        if (node) {
          const r = node.getAttribute('data-hand-drop-rank');
          if (r) return r as Rank;
        }
      }
      return null;
    };

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 10) return;
      moved = true;
      suppressClickCardIdRef.current = card.id;
      lastCardTapRef.current = null;
      const overRank = detectHandRank(ev.clientX, ev.clientY);
      setHandWildDrag({ card, x: ev.clientX, y: ev.clientY, overRank });
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      setHandWildDrag(null);
      if (!moved) return;

      const dropRank = detectHandRank(ev.clientX, ev.clientY);
      if (!dropRank) {
        // Dropped away from naturals -> return wild to default spot if it was paired
        if (wildPairings[card.id]) {
          soundFx.playTap();
          setWildPairings((prev) => {
            const next = { ...prev };
            delete next[card.id];
            return next;
          });
        }
        return;
      }

      if (dropRank === '3') {
        showRuleAlert(
          fr ? 'Action interdite' : 'Not Allowed',
          fr ? 'Impossible de placer un wild avec des 3.' : 'Cannot place a wild card beside 3s.'
        );
        return;
      }

      const naturalsOfRank = humanActiveCards.filter((c) => !isWildCard(c) && c.rank === dropRank);
      const currentWildsOnRank = Object.entries(wildPairings).filter(
        ([id, r]) => r === dropRank && id !== card.id && humanActiveCards.some((c) => c.id === id)
      ).length;

      if (naturalsOfRank.length < 2) {
        showFeedback(
          fr
            ? `Il faut au moins 2 ${dropRank} naturels pour y glisser un wild.`
            : `Need at least 2 natural ${dropRank}s to place a wild beside them.`
        );
        return;
      }
      if (currentWildsOnRank + 1 > 3 || currentWildsOnRank + 1 >= naturalsOfRank.length) {
        showFeedback(
          fr
            ? `Trop de wilds sur les ${dropRank} (max 3 wilds, toujours moins que les naturelles).`
            : `Too many wilds on ${dropRank}s (max 3 wilds, fewer than naturals).`
        );
        return;
      }

      soundFx.playMeld();
      setWildPairings((prev) => ({ ...prev, [card.id]: dropRank }));
      // If any cards of that rank are already selected, auto-select the placed wild too!
      const rankAlreadySelected = naturalsOfRank.some((c) => selectedIds.includes(c.id));
      if (rankAlreadySelected) {
        setSelectedIds((prev) => (prev.includes(card.id) ? prev : [...prev, card.id]));
      }
      showFeedback(
        fr
          ? `${formatCardShort(card)} placé à côté de vos ${dropRank} (Impur) !`
          : `Placed ${formatCardShort(card)} beside your ${dropRank}s (Impure)!`
      );
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const pickupCheck = useMemo(() => {
    if (!game || !humanPlayer || !isHumanTurn) {
      return { allowed: false, matchingNaturals: [] as Card[] };
    }
    return canPickUpDiscardPile(game, humanPlayer);
  }, [game, humanPlayer, isHumanTurn]);

  const meldAnalysis = useMemo(() => {
    if (!game || selectedCards.length === 0) return null;
    return groupSelectionIntoMelds(
      selectedCards,
      game.teamMelds[myTeamId],
      humanHasOpened,
      'new',
      wildPairings
    );
  }, [game, selectedCards, wildPairings, humanHasOpened, myTeamId]);

  // Human Draw 2 from Personal Deck
  const handleDrawTwo = () => {
    if (!game || !isHumanTurn || game.turnPhase !== 'DRAW') return;
    soundFx.playTap();

    const next = structuredClone(game) as GameState;
    const p = next.players[localSeatIndex];
    const { drawn, borrowedFromNames, reshuffleEvent } = drawCardsForPlayerDetailed(
      next,
      localSeatIndex,
      2
    );

    if (drawn.length === 0) {
      commitGameState(
        finalizeRound(
          next,
          null,
          `Round ${next.roundNumber} ended because all 4 personal decks ran out with no discard pickup.`,
          `Manche ${next.roundNumber} terminée : les 4 paquets personnels sont épuisés sans ramassage.`
        )
      );
      return;
    }

    if (p.inFoot) p.foot = sortCards([...p.foot, ...drawn], sortMode);
    else p.hand = sortCards([...p.hand, ...drawn], sortMode);

    // Raise the 2 drawn cards in hand, then automatically place them back down after 5 seconds
    const drawnIds = drawn.map((c) => c.id);
    setJustDrawnIds(drawnIds);
    if (justDrawnTimerRef.current) window.clearTimeout(justDrawnTimerRef.current);
    justDrawnTimerRef.current = window.setTimeout(() => {
      setJustDrawnIds([]);
      justDrawnTimerRef.current = null;
    }, 5000);

    next.turnPhase = 'PLAY';
    if (reshuffleEvent) {
      next.lastActionText = `Discard pile (${reshuffleEvent.cardsReshuffled} cards) reshuffled equally into all 4 decks · ${isMultiplayer ? p.name : 'You'} drew ${drawn.length}.`;
      next.lastActionTextFr = `Défausse (${reshuffleEvent.cardsReshuffled} cartes) remélangée également dans les 4 paquets · ${isMultiplayer ? `${p.name} a` : 'Vous avez'} pigé ${drawn.length}.`;
    } else if (borrowedFromNames.length > 0) {
      next.lastActionText = `${isMultiplayer ? `${p.name}'s` : 'Your'} deck ran empty — drew ${drawn.length} from ${borrowedFromNames.join(' & ')}'s deck.`;
      next.lastActionTextFr = `${isMultiplayer ? `Paquet de ${p.name}` : 'Votre paquet'} vide — pigé ${drawn.length} du paquet de ${borrowedFromNames.join(' & ')}.`;
    } else {
      next.lastActionText = isMultiplayer
        ? `${p.name} drew ${drawn.length} cards.`
        : `You drew ${drawn.length} cards from your deck.`;
      next.lastActionTextFr = isMultiplayer
        ? `${p.name} a pigé ${drawn.length} cartes.`
        : `Vous avez pigé ${drawn.length} cartes de votre paquet.`;
    }
    setActiveHint(null);
    commitGameState(next);
  };

  // Human Take Discard Pile (only permitted if all personal decks are depleted)
  const handleTakePile = () => {
    if (!game) return;
    if (totalPersonalDeckCount(game) > 0) {
      showRuleAlert(
        fr ? 'Défausse non jouable' : 'Discard Pile Locked',
        fr
          ? "La défausse n'est jamais jouée tant que les paquets personnels ont encore des cartes."
          : 'The discard pile is never played unless all personal decks have been depleted.'
      );
      return;
    }
    if (!isHumanTurn || game.turnPhase !== 'DRAW') return;
    const pCheck = canPickUpDiscardPile(game, game.players[localSeatIndex]);
    if (!pCheck.allowed) {
      if (pCheck.reason === 'blocked') showFeedback(fr ? 'Pile bloquée par un 3.' : 'Pile is blocked by a 3.');
      else if (pCheck.reason === 'need_pair') showFeedback(fr ? 'Il faut 2 cartes naturelles identiques.' : 'Need 2 matching natural cards in hand.');
      else if (pCheck.reason === 'threshold') {
        const req = getOpeningThreshold(game.teamScores[myTeamId]);
        showFeedback(
          fr
            ? `Pour ouvrir avec la pile, il faut ${req}+ pts et 1 Pur + 1 Impur.`
            : `To open with the pile, you need ${req}+ pts and 1 Pure + 1 Impure.`
        );
      } else showFeedback(fr ? 'Impossible de prendre cette carte.' : 'Cannot take this top card.');
      return;
    }

    soundFx.playMeld();
    const next = structuredClone(game) as GameState;
    const p = next.players[localSeatIndex];
    const pileCards = [...next.discardPile];
    const topCard = pileCards[pileCards.length - 1];
    next.discardPile = [];
    next.pileBlocked = false;

    const humanWasOpen = hasPlayerOpened(next, p);
    const matchingIds = new Set(pCheck.matchingNaturals.map((c) => c.id));
    const extraOpeningMelds = !humanWasOpen ? (pCheck.openingMelds ?? []) : [];
    const extraOpeningIds = new Set(extraOpeningMelds.flatMap((m) => m.cards.map((c) => c.id)));
    const active = p.inFoot ? p.foot : p.hand;
    const usedNaturals = active.filter((c) => matchingIds.has(c.id));
    const restActive = active.filter((c) => !matchingIds.has(c.id) && !extraOpeningIds.has(c.id));

    placeOpeningMeldsOnTeamTable(next.teamMelds[myTeamId], [
      { rank: topCard.rank, cards: [topCard, ...usedNaturals] },
      ...extraOpeningMelds,
    ]);

    const restPile = pileCards.slice(0, -1);
    const updatedActive = sortCards([...restActive, ...restPile], sortMode);
    if (p.inFoot) p.foot = updatedActive;
    else p.hand = updatedActive;

    if (!humanWasOpen) {
      p.hasOpened = true;
      next.teamOpened[myTeamId] = true;
      appendTableAction(next, {
        type: 'open',
        playerName: p.name,
        teamId: myTeamId,
        textEn: `${p.name} opened with the discard pile (${pileCards.length} cards)!`,
        textFr: `${p.name} a ouvert avec la défausse (${pileCards.length} cartes) !`,
      });
    } else {
      appendTableAction(next, {
        type: 'pile',
        playerName: p.name,
        teamId: myTeamId,
        textEn: `${p.name} picked up the discard pile (${pileCards.length} cards) with ${topCard.rank}s`,
        textFr: `${p.name} a ramassé la défausse (${pileCards.length} cartes) avec des ${topCard.rank}`,
      });
    }

    next.turnPhase = 'PLAY';
    if (!p.inFoot && p.hand.length === 0) {
      p.inFoot = true;
      appendTableAction(next, {
        type: 'foot',
        playerName: isMultiplayer ? p.name : 'You',
        teamId: myTeamId,
        directContinuation: true,
        textEn: isMultiplayer
          ? `${p.name} picked up their 11-card Foot and keeps playing!`
          : `You picked up your 11-card Foot and keep playing!`,
        textFr: isMultiplayer
          ? `${p.name} a ramassé son Pied de 11 cartes et continue à jouer !`
          : `Vous avez ramassé votre Pied de 11 cartes et continuez à jouer !`,
      });
      soundFx.playCanasta();
      showFeedback(
        fr
          ? 'Main vidée ! Vous prenez votre Pied et continuez votre tour !'
          : 'Hand empty! Picked up your Foot — continue playing!'
      );
      next.lastActionText = isMultiplayer
        ? `${p.name} took the pile, emptied their Hand, and picked up their Foot!`
        : `You took the pile, emptied your Hand, and picked up your Foot!`;
      next.lastActionTextFr = isMultiplayer
        ? `${p.name} a pris la pile et continue avec son Pied !`
        : `Pile prise et Main vidée — vous continuez avec votre Pied !`;
    } else {
      next.lastActionText = isMultiplayer
        ? `${p.name} picked up the discard pile (${pileCards.length} cards) and melded ${topCard.rank}s!`
        : `You picked up the discard pile (${pileCards.length} cards) and melded ${topCard.rank}s!`;
      next.lastActionTextFr = isMultiplayer
        ? `${p.name} a pris la pile (${pileCards.length} cartes) et étalé des ${topCard.rank} !`
        : `Vous avez pris la pile (${pileCards.length} cartes) et étalé des ${topCard.rank} !`;
    }
    setSelectedIds([]);
    commitGameState(next);
  };

  // Human Meld Selected Cards (supports choosing between New Meld vs Extending Completed Canasta + explicit dragged wild placements)
  const executeHumanMeld = (
    completedRankMode: 'ask' | 'new' | 'extend',
    overridePartnerApproved = false,
    overrideCardIds?: string[],
    overrideWildAssignments?: Record<string, Rank>,
    preferredExtendMeldId?: string
  ) => {
    if (!game || !isHumanTurn || game.turnPhase !== 'PLAY') return;
    const effectiveIds = overrideCardIds ?? selectedIds;
    const effectiveSet = new Set(effectiveIds);
    const effectiveCards = humanActiveCards.filter((c) => effectiveSet.has(c.id));
    if (effectiveCards.length === 0) return;

    const effectiveAssignments = overrideWildAssignments ?? wildPairings;

    const analysis = groupSelectionIntoMelds(
      effectiveCards,
      game.teamMelds[myTeamId],
      humanHasOpened,
      completedRankMode,
      effectiveAssignments,
      preferredExtendMeldId
    );
    if (!analysis.valid) {
      if (analysis.errorKey === 'choose_completed_rank_mode' && analysis.ambiguousRanks?.length) {
        const isPureCompleted = analysis.ambiguousRanks.some((r) =>
          game.teamMelds[myTeamId].some((m) => m.rank === r && isPureCanasta(m))
        );
        setPendingMeldChoice({
          ranks: analysis.ambiguousRanks,
          preferredMeldId: preferredExtendMeldId,
          isPureCompleted,
          cardCount: effectiveCards.length,
        });
        return;
      }
      if (analysis.errorKey === 'threes') {
        showRuleAlert(
          fr ? 'Action interdite' : 'Not Allowed',
          fr
            ? 'Les 3 ne peuvent pas être étalés (défaussez-les).'
            : '3s cannot be melded (discard them instead).'
        );
      } else if (analysis.errorKey === 'pure_no_wild') {
        showRuleAlert(
          fr ? 'Action interdite' : 'Not Allowed',
          fr
            ? "Un wild ne peut jamais être placé sur un jeu Pur ou une Canasta Pure (7 cartes naturelles seulement)."
            : 'A wild card can never be placed on a Pure meld or Pure Canasta (7 natural cards only).'
        );
      } else if (analysis.errorKey === 'impure_complete_no_wild') {
        showRuleAlert(
          fr ? 'Action interdite' : 'Not Allowed',
          fr
            ? 'Un wild ne peut jamais être placé sur une Canasta déjà complétée (7+).'
            : 'A wild card can never be placed on an already completed Canasta (7+).'
        );
      } else if (analysis.errorKey === 'need_pure_and_impure_open') {
        const req = getOpeningThreshold(game.teamScores[myTeamId]);
        showFeedback(
          fr
            ? `Pour descendre, incluez au moins 1 étalement Pur + 1 Impur (${req}+ pts), même si votre partenaire a ouvert.`
            : `To open, include at least 1 Pure meld + 1 Impure meld (${req}+ pts), even if your teammate already opened.`
        );
      } else if (analysis.errorKey === 'too_many_wilds') {
        showFeedback(fr ? "Trop de jokers/2 (max 3 wilds, moins que les naturelles)." : "Too many wilds (max 3 wilds, always fewer than naturals).");
      } else {
        showFeedback(fr ? "Sélectionnez au moins 3 cartes compatibles par rang." : "Select 3+ matching rank cards (with fewer wilds than naturals).");
      }
      return;
    }

    setPendingMeldChoice(null);

    const threshold = getOpeningThreshold(game.teamScores[myTeamId]);
    if (!humanHasOpened && analysis.totalPoints < threshold) {
      showFeedback(
        fr
          ? `Seuil requis pour ouvrir : ${threshold} pts (${analysis.totalPoints} pts sélectionnés).`
          : `Need ${threshold} pts to open (${analysis.totalPoints} pts selected). Select more cards.`
      );
      return;
    }

    const next = structuredClone(game) as GameState;
    const p = next.players[localSeatIndex];
    const active = p.inFoot ? p.foot : p.hand;
    const selectedSet = effectiveSet;
    const remainingCount = active.length - selectedSet.size;
    const beforeCounts = getTeamCanastaCounts(next.teamMelds[myTeamId]);
    const wasPlayerOpenedBefore = hasPlayerOpened(next, p);

    // Apply melds temporarily to check Canasta completion if emptying Foot
    if (!wasPlayerOpenedBefore) {
      placeOpeningMeldsOnTeamTable(next.teamMelds[myTeamId], analysis.newMelds);
    } else {
      for (const nm of analysis.newMelds) {
        next.teamMelds[myTeamId].push({
          id: `meld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          rank: nm.rank,
          cards: nm.cards,
        });
      }
    }
    const pendingBonifieChecks: Array<{
      target: Meld;
      preNaturals: number;
      preWilds: number;
      addedCards: Card[];
    }> = [];
    for (const ext of analysis.extensions) {
      const target = next.teamMelds[myTeamId].find((m) => m.id === ext.meldId);
      if (target) {
        const preNaturals = target.cards.filter((c) => !isWildCard(c)).length;
        const preWilds = target.cards.filter(isWildCard).length;
        target.cards.push(...ext.cards);
        if (target.cards.length >= 7) target.bonified = false;
        pendingBonifieChecks.push({ target, preNaturals, preWilds, addedCards: ext.cards });
      }
    }

    // Verify Foot last-card rule as cards are placed:
    // A player can NEVER discard their last card in Foot to end the round.
    // If placing these cards leaves 1 card that CANNOT legally be placed on a table meld to finish,
    // immediately keep/return those cards back in the player's hand so they can rethink & end their turn properly.
    if (p.inFoot && remainingCount === 1) {
      const lastCard = active.find((c) => !selectedSet.has(c.id));
      if (
        lastCard &&
        (humanGoOutApproved === false ||
          !canLastFootCardLegallyFinish(lastCard, next.teamMelds[myTeamId]))
      ) {
        const lastLabel = formatCardShort(lastCard);
        const returnedLabels = effectiveCards.map(formatCardShort).join(', ');
        setSelectedIds([]);
        setImpureBuilderOpen(false);
        setPendingMeldChoice(null);
        showRuleAlert(
          fr ? 'Impossible de finir — Cartes remises en main' : 'Cannot Finish — Cards Returned to Hand',
          humanGoOutApproved === false
            ? fr
              ? `Votre partenaire a demandé de ne pas terminer ce tour et vous ne pouvez jamais défausser votre dernière carte (${lastLabel}). ${returnedLabels} remis en main pour défausser validement.`
              : `Your teammate asked not to end the round this turn, and you can never discard your last card (${lastLabel}). ${returnedLabels} returned to your hand so you can end your turn properly.`
            : !canTeamGoOut(next.teamMelds[myTeamId])
              ? fr
                ? `Il vous faut 3 Pure + 3 Impure Canastas pour finir et vous ne pouvez jamais défausser votre dernière carte (${lastLabel}). ${returnedLabels} remis en main pour ajuster votre jeu et défausser validement.`
                : `You need 3 Pure + 3 Impure Canastas to finish, and you can never discard your last card (${lastLabel}). ${returnedLabels} returned to your hand so you can adjust your play and discard properly.`
              : fr
                ? `Votre dernière carte (${lastLabel}) ne peut être placée sur aucune Canasta et ne peut jamais être défaussée pour terminer la manche. ${returnedLabels} remis en main pour analyser votre erreur et bien finir votre tour.`
                : `Your last card (${lastLabel}) cannot be placed on any Canasta on the table, and you can never discard your last card to end a round. ${returnedLabels} returned to your hand so you can analyze your mistake and end your turn correctly.`
        );
        return;
      }
    }

    if (p.inFoot && remainingCount === 0) {
      if (!canTeamGoOut(next.teamMelds[myTeamId])) {
        showRuleAlert(
          fr ? 'Impossible de terminer' : 'Cannot Finish Yet',
          fr
            ? 'Il vous faut au moins 3 Pure + 3 Impure Canastas pour vider votre Pied et terminer la manche !'
            : 'You need at least 3 Pure + 3 Impure Canastas to finish the round!'
        );
        return;
      }

      const approved = overridePartnerApproved || humanGoOutApproved === true;
      if (!approved) {
        if (humanGoOutApproved === false) {
          showRuleAlert(
            fr ? 'Partenaire a dit Non' : 'Partner Said No',
            fr
              ? 'Votre partenaire a demandé de ne pas terminer la manche à ce tour. Gardez au moins une carte.'
              : 'Your teammate asked not to end the round this turn. Keep at least 1 card and continue playing.'
          );
          return;
        }
        handleAskPartnerToFinish({
          kind: 'meld',
          mode: completedRankMode === 'extend' ? 'extend' : 'new',
        });
        return;
      }
    }

    const willPickUpFootNow = !p.inFoot && remainingCount === 0;
    if (willPickUpFootNow) {
      // Picking up the hidden 11-card Foot commits prior Hand melds so you cannot peek & undo
      setTurnMeldHistory([]);
    } else {
      // Save pre-meld snapshot for sequential Turn Undo (available until player discards)
      setTurnMeldHistory((prev) => [...prev, structuredClone(game) as GameState]);
    }

    const updatedActive = active.filter((c) => !selectedSet.has(c.id));
    if (p.inFoot) p.foot = updatedActive;
    else p.hand = updatedActive;

    p.hasOpened = true;
    next.teamOpened[myTeamId] = true;

    const afterCounts = getTeamCanastaCounts(next.teamMelds[myTeamId]);
    if (!wasPlayerOpenedBefore) {
      appendTableAction(next, {
        type: 'open',
        playerName: p.name,
        teamId: myTeamId,
        textEn: `${p.name} opened (${analysis.totalPoints} pts)!`,
        textFr: `${p.name} a ouvert (${analysis.totalPoints} pts) !`,
      });
    }
    if (afterCounts.pure > beforeCounts.pure) {
      const diff = afterCounts.pure - beforeCounts.pure;
      appendTableAction(next, {
        type: 'pure',
        playerName: isMultiplayer ? p.name : 'You',
        teamId: myTeamId,
        textEn: `${isMultiplayer ? p.name : 'You'} completed ${diff > 1 ? `${diff} Pure Canastas` : 'a Pure Canasta (+500)'}!`,
        textFr: isMultiplayer
          ? `${p.name} a complété ${diff > 1 ? `${diff} Canastas Pures` : 'une Canasta Pure (+500)'} !`
          : `Vous avez complété ${diff > 1 ? `${diff} Canastas Pures` : 'une Canasta Pure (+500)'} !`,
      });
    }
    if (afterCounts.impure > beforeCounts.impure) {
      const diff = afterCounts.impure - beforeCounts.impure;
      appendTableAction(next, {
        type: 'impure',
        playerName: isMultiplayer ? p.name : 'You',
        teamId: myTeamId,
        textEn: `${isMultiplayer ? p.name : 'You'} completed ${diff > 1 ? `${diff} Impure Canastas` : 'an Impure Canasta (+300)'}!`,
        textFr: isMultiplayer
          ? `${p.name} a complété ${diff > 1 ? `${diff} Canastas Impures` : 'une Canasta Impure (+300)'} !`
          : `Vous avez complété ${diff > 1 ? `${diff} Canastas Impures` : 'une Canasta Impure (+300)'} !`,
      });
    }

    for (const chk of pendingBonifieChecks) {
      applyBonifieIfTriggered(next, chk.target, chk.preNaturals, chk.preWilds, chk.addedCards, p);
    }

    const madeCanasta =
      afterCounts.pure > beforeCounts.pure || afterCounts.impure > beforeCounts.impure;

    if (madeCanasta) soundFx.playCanasta();
    else soundFx.playMeld();

    // Check Hand -> Foot transition (melded all cards -> pick up Foot and continue playing)
    if (!p.inFoot && p.hand.length === 0) {
      p.inFoot = true;
      appendTableAction(next, {
        type: 'foot',
        playerName: isMultiplayer ? p.name : 'You',
        teamId: myTeamId,
        directContinuation: true,
        textEn: isMultiplayer
          ? `${p.name} picked up their 11-card Foot and keeps playing!`
          : `You picked up your 11-card Foot and keep playing!`,
        textFr: isMultiplayer
          ? `${p.name} a ramassé son Pied de 11 cartes et continue à jouer !`
          : `Vous avez ramassé votre Pied de 11 cartes et continuez à jouer !`,
      });
      soundFx.playCanasta();
      next.lastActionText = isMultiplayer
        ? `${p.name} melded ${effectiveCards.length} cards and picked up their Foot!`
        : `You melded ${selectedCards.length} cards and picked up your Foot — continue playing!`;
      next.lastActionTextFr = isMultiplayer
        ? `${p.name} a étalé et ramassé son Pied — continue à jouer !`
        : `Étalement réussi ! Vous ramassez votre Pied et continuez à jouer !`;
      showFeedback(
        fr
          ? 'Main vidée ! Vous prenez votre Pied et continuez votre tour !'
          : 'Hand empty! Picked up your Foot — continue playing!'
      );
      setSelectedIds([]);
      clearJustDrawn();
      commitGameState(next);
      return;
    }

    // Check Sortie (Foot emptied legally to 0 cards after teammate said Yes)
    if (p.inFoot && p.foot.length === 0) {
      const cardList = effectiveCards.map(formatCardShort).join(' ');
      setSelectedIds([]);
      clearJustDrawn();
      setPartnerAskModal(null);
      commitGameState(
        finalizeRound(
          next,
          p,
          `${p.name} finished Round ${next.roundNumber} by melding ${cardList} (0 cards left in Foot)!`,
          `${p.name} a terminé la manche ${next.roundNumber} en étalant ${cardList} (0 carte dans le Pied) !`
        )
      );
      return;
    }

    // Remove melded cards from any in-hand wild pairings
    setWildPairings((prev) => {
      const cleaned = { ...prev };
      for (const id of selectedSet) delete cleaned[id];
      return cleaned;
    });

    next.lastActionText = isMultiplayer
      ? `${p.name} melded ${effectiveCards.length} cards (${analysis.totalPoints} pts).`
      : `You melded ${effectiveCards.length} cards (${analysis.totalPoints} pts).`;
    next.lastActionTextFr = isMultiplayer
      ? `${p.name} a étalé ${effectiveCards.length} cartes (${analysis.totalPoints} pts).`
      : `Vous avez étalé ${effectiveCards.length} cartes (${analysis.totalPoints} pts).`;
    setSelectedIds([]);
    clearJustDrawn();
    setActiveHint(null);
    setImpureBuilderOpen(false);
    commitGameState(next);
  };

  const handleMeldSelected = () => {
    if (!game || !isHumanTurn || game.turnPhase !== 'PLAY') return;
    if (selectedCards.length === 0) return;

    const selectedNaturals = selectedCards.filter((c) => !isWildCard(c) && !isThreeCard(c));
    const selectedWilds = selectedCards.filter(isWildCard);
    const naturalRanksSet = new Set(selectedNaturals.map((c) => c.rank));

    // Check if any selected wild card has NOT yet been dragged beside one of the selected natural ranks
    const hasUnplacedWild = selectedWilds.some((w) => {
      const pairedRank = wildPairings[w.id];
      return !pairedRank || !naturalRanksSet.has(pairedRank);
    });

    // Also allow opening the drag-beside builder if THIS player hasn't opened yet, selected natural groups (2+ ranks), and holds wilds in hand
    const openingNeedsWildPlacement =
      !humanHasOpened &&
      naturalRanksSet.size >= 2 &&
      humanWildCardsInHand.length > 0 &&
      (selectedWilds.length === 0 || hasUnplacedWild);

    // Or if player selected 2+ natural cards of a rank (e.g. a pair) with a wild in hand to build a new Impure meld (2+ naturals + wild)
    const pairNeedsWildDrag =
      humanHasOpened &&
      selectedNaturals.length >= 2 &&
      selectedWilds.length === 0 &&
      humanWildCardsInHand.length > 0 &&
      !selectedCards.some(isThreeCard) &&
      Array.from(naturalRanksSet).some(
        (r) => selectedNaturals.filter((c) => c.rank === r).length === 2
      );

    // Or if player is creating a new Impure meld (selected wilds not yet dragged beside a natural rank)
    const creatingImpureNeedsDrag =
      selectedNaturals.length >= 2 &&
      selectedWilds.length > 0 &&
      hasUnplacedWild &&
      !selectedCards.some(isThreeCard);

    if (openingNeedsWildPlacement || pairNeedsWildDrag || creatingImpureNeedsDrag) {
      soundFx.playTap();
      setImpureBuilderOpen(true);
      return;
    }

    executeHumanMeld('ask');
  };

  const handleConfirmImpureBuilder = (
    finalCardIds: string[],
    builderWildAssignments: Record<string, Rank>
  ) => {
    setSelectedIds(finalCardIds);
    setWildPairings((prev) => ({ ...prev, ...builderWildAssignments }));
    setImpureBuilderOpen(false);
    executeHumanMeld('ask', false, finalCardIds, builderWildAssignments);
  };

  // Human Extend Existing Meld by Tapping the Meld Card
  const handleExtendMeld = (
    meldId: string,
    overridePartnerApproved = false,
    skipCompletedPrompt = false
  ) => {
    if (!game || !isHumanTurn || game.turnPhase !== 'PLAY') return;
    if (selectedCards.length === 0) return;
    if (!humanHasOpened) {
      const req = getOpeningThreshold(game.teamScores[myTeamId]);
      showRuleAlert(
        fr ? 'Ouverture personnelle requise' : 'Personal Opening Required',
        fr
          ? `Même si votre partenaire a déjà ouvert, vous devez d'abord ouvrir avec ${req}+ pts (min. 1 Pur + 1 Impur) avant d'ajouter des cartes sur la table.`
          : `Even though your teammate already opened, you must open individually with ${req}+ pts (at least 1 Pure + 1 Impure) before adding cards to table melds.`
      );
      return;
    }

    const targetMeld = game.teamMelds[myTeamId].find((m) => m.id === meldId);
    if (!targetMeld) return;

    const blockReason = getExtendMeldBlockReason(selectedCards, targetMeld);
    if (blockReason) {
      if (blockReason === 'threes') {
        showRuleAlert(
          fr ? 'Action interdite' : 'Not Allowed',
          fr ? 'Les 3 ne peuvent pas être ajoutés à un étalement.' : '3s cannot be added to a meld.'
        );
      } else if (blockReason === 'pure_no_wild') {
        showRuleAlert(
          fr ? 'Action interdite' : 'Not Allowed',
          fr
            ? "Un wild ne peut jamais être placé sur un jeu Pur ou une Canasta Pure (7 cartes naturelles seulement)."
            : 'A wild card can never be placed on a Pure meld or Pure Canasta (7 natural cards only).'
        );
      } else if (blockReason === 'impure_complete_no_wild') {
        showRuleAlert(
          fr ? 'Action interdite' : 'Not Allowed',
          fr
            ? 'Un wild ne peut jamais être placé sur une Canasta déjà complétée (7+).'
            : 'A wild card can never be placed on an already completed Canasta (7+).'
        );
      } else if (blockReason === 'max_wilds') {
        showRuleAlert(
          fr ? 'Action interdite' : 'Not Allowed',
          fr ? 'Maximum 3 wilds par étalement impur.' : 'Maximum 3 wild cards per impure meld.'
        );
      } else if (blockReason === 'need_more_naturals') {
        showRuleAlert(
          fr ? 'Action interdite' : 'Not Allowed',
          fr
            ? `Placez un autre ${targetMeld.rank} naturel avant d'ajouter un wild (max 4 ${targetMeld.rank} + 3 wilds).`
            : `Place another natural ${targetMeld.rank} before adding another wild (wilds < naturals, up to 4 + 3).`
        );
      } else {
        showFeedback(
          fr
            ? `Seuls des ${targetMeld.rank} ou des wilds compatibles peuvent aller ici.`
            : `Only ${targetMeld.rank}s or compatible wilds can be added to this meld.`
        );
      }
      return;
    }

    // If tapping a completed Canasta (especially Pure) with 3+ matching natural cards and no open Pure track
    // for that rank, always prompt the player to choose Start New Pure Meld vs Merge into Completed Canasta.
    const teamMeldsForRank = game.teamMelds[myTeamId].filter((m) => m.rank === targetMeld.rank);
    const hasIncompletePureForRank = teamMeldsForRank.some(
      (m) => m.cards.length < 7 && !m.cards.some(isWildCard)
    );
    const canStartSecondPureMeld =
      !skipCompletedPrompt &&
      targetMeld.cards.length >= 7 &&
      selectedCards.length >= 3 &&
      !selectedCards.some(isWildCard) &&
      selectedCards.every((c) => c.rank === targetMeld.rank) &&
      !hasIncompletePureForRank;

    if (canStartSecondPureMeld) {
      setPendingMeldChoice({
        ranks: [targetMeld.rank],
        preferredMeldId: targetMeld.id,
        isPureCompleted: isPureCanasta(targetMeld),
        cardCount: selectedCards.length,
      });
      return;
    }

    const next = structuredClone(game) as GameState;
    const p = next.players[localSeatIndex];
    const active = p.inFoot ? p.foot : p.hand;
    const selectedSet = new Set(selectedIds);
    const remainingCount = active.length - selectedSet.size;
    const beforeCounts = getTeamCanastaCounts(next.teamMelds[myTeamId]);

    const nextTarget = next.teamMelds[myTeamId].find((m) => m.id === meldId)!;
    const wasBelowSeven = nextTarget.cards.length < 7;
    const preExtendNaturals = nextTarget.cards.filter((c) => !isWildCard(c)).length;
    const preExtendWilds = nextTarget.cards.filter(isWildCard).length;
    nextTarget.cards.push(...selectedCards);
    if (nextTarget.cards.length >= 7) nextTarget.bonified = false;

    // Verify Foot last-card rule as cards are added to a table meld:
    // If adding these cards leaves 1 card that CANNOT legally be placed to finish the round,
    // keep/return the cards to the player's hand so they can analyze the mistake and end their turn properly.
    if (p.inFoot && remainingCount === 1) {
      const lastCard = active.find((c) => !selectedSet.has(c.id));
      if (
        lastCard &&
        (humanGoOutApproved === false ||
          !canLastFootCardLegallyFinish(lastCard, next.teamMelds[myTeamId]))
      ) {
        const lastLabel = formatCardShort(lastCard);
        const returnedLabels = selectedCards.map(formatCardShort).join(', ');
        setSelectedIds([]);
        showRuleAlert(
          fr ? 'Impossible de finir — Cartes remises en main' : 'Cannot Finish — Cards Returned to Hand',
          humanGoOutApproved === false
            ? fr
              ? `Votre partenaire a demandé de ne pas terminer ce tour et vous ne pouvez jamais défausser votre dernière carte (${lastLabel}). ${returnedLabels} remis en main pour défausser validement.`
              : `Your teammate asked not to end the round this turn, and you can never discard your last card (${lastLabel}). ${returnedLabels} returned to your hand so you can end your turn properly.`
            : !canTeamGoOut(next.teamMelds[myTeamId])
              ? fr
                ? `Il vous faut 3 Pure + 3 Impure Canastas pour finir et vous ne pouvez jamais défausser votre dernière carte (${lastLabel}). ${returnedLabels} remis en main pour ajuster votre jeu et défausser validement.`
                : `You need 3 Pure + 3 Impure Canastas to finish, and you can never discard your last card (${lastLabel}). ${returnedLabels} returned to your hand so you can adjust your play and discard properly.`
              : fr
                ? `Votre dernière carte (${lastLabel}) ne peut être placée sur aucune Canasta et ne peut jamais être défaussée pour terminer la manche. ${returnedLabels} remis en main pour analyser votre erreur et bien finir votre tour.`
                : `Your last card (${lastLabel}) cannot be placed on any Canasta on the table, and you can never discard your last card to end a round. ${returnedLabels} returned to your hand so you can analyze your mistake and end your turn correctly.`
        );
        return;
      }
    }

    if (p.inFoot && remainingCount === 0) {
      if (!canTeamGoOut(next.teamMelds[myTeamId])) {
        showRuleAlert(
          fr ? 'Impossible de terminer' : 'Cannot Finish Yet',
          fr
            ? 'Il vous faut 3 Pure + 3 Impure Canastas avant de vider votre Pied !'
            : 'Need 3 Pure + 3 Impure Canastas before emptying your Foot!'
        );
        return;
      }

      const approved = overridePartnerApproved || humanGoOutApproved === true;
      if (!approved) {
        if (humanGoOutApproved === false) {
          showRuleAlert(
            fr ? 'Partenaire a dit Non' : 'Partner Said No',
            fr
              ? 'Votre partenaire a demandé de ne pas terminer la manche à ce tour. Gardez au moins une carte.'
              : 'Your teammate asked not to end the round this turn. Keep at least 1 card and continue playing.'
          );
          return;
        }
        handleAskPartnerToFinish({ kind: 'extend', meldId });
        return;
      }
    }

    const willPickUpFootNow = !p.inFoot && remainingCount === 0;
    if (willPickUpFootNow) {
      // Picking up the hidden 11-card Foot commits prior Hand melds so you cannot peek & undo
      setTurnMeldHistory([]);
    } else {
      // Save pre-meld snapshot for sequential Turn Undo (available until player discards)
      setTurnMeldHistory((prev) => [...prev, structuredClone(game) as GameState]);
    }

    const updatedActive = active.filter((c) => !selectedSet.has(c.id));
    if (p.inFoot) p.foot = updatedActive;
    else p.hand = updatedActive;

    const afterCounts = getTeamCanastaCounts(next.teamMelds[myTeamId]);
    if (afterCounts.pure > beforeCounts.pure) {
      appendTableAction(next, {
        type: 'pure',
        playerName: isMultiplayer ? p.name : 'You',
        teamId: myTeamId,
        textEn: `${isMultiplayer ? p.name : 'You'} completed a Pure Canasta of ${targetMeld.rank}s (+500)!`,
        textFr: isMultiplayer
          ? `${p.name} a complété une Canasta Pure de ${targetMeld.rank} (+500) !`
          : `Vous avez complété une Canasta Pure de ${targetMeld.rank} (+500) !`,
      });
    } else if (afterCounts.impure > beforeCounts.impure) {
      appendTableAction(next, {
        type: 'impure',
        playerName: isMultiplayer ? p.name : 'You',
        teamId: myTeamId,
        textEn: `${isMultiplayer ? p.name : 'You'} completed an Impure Canasta of ${targetMeld.rank}s (+300)!`,
        textFr: isMultiplayer
          ? `${p.name} a complété une Canasta Impure de ${targetMeld.rank} (+300) !`
          : `Vous avez complété une Canasta Impure de ${targetMeld.rank} (+300) !`,
      });
    }

    applyBonifieIfTriggered(
      next,
      nextTarget,
      preExtendNaturals,
      preExtendWilds,
      selectedCards,
      p
    );

    if (wasBelowSeven && nextTarget.cards.length >= 7) {
      soundFx.playCanasta();
    } else {
      soundFx.playMeld();
    }

    if (!p.inFoot && p.hand.length === 0) {
      p.inFoot = true;
      appendTableAction(next, {
        type: 'foot',
        playerName: isMultiplayer ? p.name : 'You',
        teamId: myTeamId,
        directContinuation: true,
        textEn: isMultiplayer
          ? `${p.name} picked up their 11-card Foot and keeps playing!`
          : `You picked up your 11-card Foot and keep playing!`,
        textFr: isMultiplayer
          ? `${p.name} a ramassé son Pied de 11 cartes et continue à jouer !`
          : `Vous avez ramassé votre Pied de 11 cartes et continuez à jouer !`,
      });
      soundFx.playCanasta();
      showFeedback(
        fr
          ? 'Main vidée ! Vous prenez votre Pied et continuez votre tour !'
          : 'Hand empty! Picked up your Foot — continue playing!'
      );
      next.lastActionText = isMultiplayer
        ? `${p.name} added to ${targetMeld.rank}s and picked up their Foot!`
        : `Added to ${targetMeld.rank}s and picked up your Foot — continue playing!`;
      next.lastActionTextFr = isMultiplayer
        ? `${p.name} a ajouté aux ${targetMeld.rank} et ramassé son Pied !`
        : `Ajouté aux ${targetMeld.rank} et ramassé votre Pied — continuez à jouer !`;
      setSelectedIds([]);
      clearJustDrawn();
      commitGameState(next);
      return;
    }

    if (p.inFoot && p.foot.length === 0) {
      const cardList = selectedCards.map(formatCardShort).join(' ');
      setSelectedIds([]);
      clearJustDrawn();
      setPartnerAskModal(null);
      commitGameState(
        finalizeRound(
          next,
          p,
          `${p.name} finished Round ${next.roundNumber} by adding ${cardList} to ${targetMeld.rank}s (0 cards left in Foot)!`,
          `${p.name} a terminé la manche ${next.roundNumber} en ajoutant ${cardList} aux ${targetMeld.rank} (0 carte dans le Pied) !`
        )
      );
      return;
    }

    next.lastActionText = isMultiplayer
      ? `${p.name} added ${selectedCards.length} card(s) to ${targetMeld.rank}s.`
      : `Added ${selectedCards.length} card(s) to ${targetMeld.rank}s.`;
    next.lastActionTextFr = isMultiplayer
      ? `${p.name} a ajouté ${selectedCards.length} carte(s) aux ${targetMeld.rank}.`
      : `Ajouté ${selectedCards.length} carte(s) aux ${targetMeld.rank}.`;
    setSelectedIds([]);
    clearJustDrawn();
    setActiveHint(null);
    commitGameState(next);
  };

  // Human Discard 1 Card (Batch 3 Rule: NEVER discard last card in Foot to end the round)
  const handleDiscardSelected = () => {
    if (!game || !isHumanTurn || game.turnPhase !== 'PLAY') return;
    if (selectedCards.length !== 1) {
      showFeedback(fr ? 'Sélectionnez exactement 1 carte à défausser.' : 'Select exactly 1 card to discard.');
      return;
    }

    const card = selectedCards[0];
    const next = structuredClone(game) as GameState;
    const p = next.players[localSeatIndex];
    const active = p.inFoot ? p.foot : p.hand;
    const remaining = active.filter((c) => c.id !== card.id);

    if (p.inFoot && remaining.length === 0) {
      if (turnMeldHistory.length > 0) {
        const restored = turnMeldHistory[turnMeldHistory.length - 1];
        setTurnMeldHistory((prev) => prev.slice(0, -1));
        setSelectedIds([]);
        commitGameState(restored);
        showRuleAlert(
          fr ? 'Défausse interdite — Cartes remises en main' : 'Discard Not Allowed — Cards Returned',
          fr
            ? 'Vous ne pouvez jamais défausser votre dernière carte pour terminer la manche. Vos dernières cartes placées ont été remises en main pour ajuster votre jeu et défausser validement.'
            : 'You can never place your last card in the discard pile to end a round. Your last placed cards were returned to your hand so you can analyze your mistake and end your turn correctly.'
        );
        return;
      }
      showRuleAlert(
        fr ? 'Action interdite' : 'Not Allowed',
        fr
          ? 'Vous ne pouvez jamais défausser votre dernière carte pour terminer la manche. Vous devez finir en étalant toutes vos cartes (0 carte restante).'
          : 'You can never place your last card in the discard pile to end a round. You must finish by melding your final card(s) with 0 cards left.'
      );
      return;
    }

    soundFx.playTap();
    if (p.inFoot) p.foot = remaining;
    else p.hand = remaining;

    next.discardPile.push(card);
    next.lastDiscardedBy = p.name;
    next.pileBlocked = isThreeCard(card);

    if (!p.inFoot && p.hand.length === 0) {
      p.inFoot = true;
      appendTableAction(next, {
        type: 'foot',
        playerName: p.name,
        teamId: myTeamId,
        textEn: `${p.name} discarded the last Hand card and picked up ${getPronouns(resolvePlayerGender(p)).pos} 11-card Foot for next turn!`,
        textFr: `${p.name} a défaussé sa dernière carte et pris son Pied de 11 cartes pour le prochain tour !`,
      });
      soundFx.playCanasta();
      showFeedback(
        fr
          ? 'Dernière carte défaussée — Pied ramassé, jouable au prochain tour !'
          : 'Discarded last Hand card — Foot picked up for your next turn!'
      );
    }

    const cardLabel = formatCardShort(card);
    next.currentPlayerIndex = (localSeatIndex + 1) % 4;
    next.turnPhase = 'DRAW';
    next.lastActionText = isMultiplayer
      ? `${p.name} discarded ${cardLabel}.`
      : `You discarded ${cardLabel}.`;
    next.lastActionTextFr = isMultiplayer
      ? `${p.name} a défaussé ${cardLabel}.`
      : `Vous avez défaussé ${cardLabel}.`;

    if (canReshuffleDiscardPile(next)) {
      const reshuffled = reshuffleDiscardPileIntoPersonalDecks(next, next.currentPlayerIndex);
      if (reshuffled) {
        const perEn =
          reshuffled.minPerPlayer === reshuffled.maxPerPlayer
            ? `${reshuffled.minPerPlayer} each`
            : `${reshuffled.minPerPlayer}–${reshuffled.maxPerPlayer} each`;
        const perFr =
          reshuffled.minPerPlayer === reshuffled.maxPerPlayer
            ? `${reshuffled.minPerPlayer} chacun`
            : `${reshuffled.minPerPlayer} à ${reshuffled.maxPerPlayer} chacun`;
        next.lastActionText = `All personal decks ran empty — discard pile (${reshuffled.cardsReshuffled} cards) reshuffled equally (${perEn}).`;
        next.lastActionTextFr = `Paquets personnels vides — défausse (${reshuffled.cardsReshuffled} cartes) remélangée également (${perFr}).`;
      }
    }

    setSelectedIds([]);
    setTurnMeldHistory([]); // Cards committed by discard — no undo available
    clearJustDrawn();
    setActiveHint(null);
    commitGameState(next);
  };

  // Fallback when human has 1 unmeldable card left in Foot (cannot discard last card to end round, cannot end with a card in hand)
  const handleKeepLastFootCardPass = () => {
    if (!game || !isHumanTurn || game.turnPhase !== 'PLAY') return;
    if (!humanPlayer?.inFoot || humanActiveCards.length !== 1) return;
    soundFx.playTap();
    const next = structuredClone(game) as GameState;
    const p = next.players[localSeatIndex];
    next.currentPlayerIndex = (localSeatIndex + 1) % 4;
    next.turnPhase = 'DRAW';
    next.lastActionText = isMultiplayer
      ? `${p.name} kept their last Foot card and ended their turn.`
      : `You kept your last Foot card and ended your turn.`;
    next.lastActionTextFr = isMultiplayer
      ? `${p.name} a gardé sa dernière carte du Pied et passé son tour.`
      : `Vous avez gardé votre dernière carte du Pied et passé votre tour.`;

    if (canReshuffleDiscardPile(next)) {
      reshuffleDiscardPileIntoPersonalDecks(next, next.currentPlayerIndex);
    }

    setSelectedIds([]);
    clearJustDrawn();
    setActiveHint(null);
    commitGameState(next);
  };

  const handleRequestHint = () => {
    if (!game || !isHumanTurn) return;
    soundFx.playTap();
    if (activeHint) {
      setActiveHint(null);
      return;
    }
    const hint = computeStrategicHint(game, localSeatIndex);
    setActiveHint(hint);
  };

  const handleSelectHintCards = () => {
    if (!activeHint || activeHint.cardIds.length === 0) return;
    soundFx.playTap();
    setSelectedIds(activeHint.cardIds);
  };

  const handleNextRound = () => {
    if (!game) return;
    if (isMultiplayer && !isMpHost) return;
    soundFx.playMeld();
    setSelectedIds([]);
    clearJustDrawn();
    setTableViewOpen(false);
    setBotPaused(false);
    setRuleAlert(null);
    setHumanGoOutApproved(null);
    setActiveHint(null);
    setWildPairings({});
    setImpureBuilderOpen(false);
    setPartnerAskModal(null);
    setRoundStatsModalOpen(false);
    setStatusStripCollapsed(false);
    const nextRoundNum = game.roundNumber + 1;
    const round1Starter = game.firstRoundStarterIndex ?? game.dealerOffset ?? 0;
    const nextStarterIndex = getStarterIndexForRound(round1Starter, nextRoundNum);

    if (isMultiplayer && mpRoom) {
      const nextRoundState = buildMultiplayerRoundState(mpRoom, lang, nextRoundNum, {
        teamScores: game.teamScores,
        roundHistory: game.roundHistory,
        starterIndex: nextStarterIndex,
        round1StarterIndex: round1Starter,
        maxRounds: Math.max(game.maxRounds, nextRoundNum > 4 ? 5 : 4),
      });
      commitGameState(nextRoundState);
      return;
    }

    if (isPassAndPlay) {
      const nextRoundState = buildNextPassAndPlayRoundState(
        game,
        savedPlayerPhotos,
        customPlayers
      );
      setPassAndPlaySeatIndex(getFirstHumanSeatIndex(nextRoundState));
      setPassAndPlayHandoff(null);
      setGame(nextRoundState);
      return;
    }

    const botNames: [string, string, string] = [
      game.players[1].name,
      game.players[2].name,
      game.players[3].name,
    ];
    const currentHuman = game.players[0];
    const preservedHumanSetup: HumanPlayerSetup = {
      name: currentHuman?.name || humanSetup.name,
      gender: currentHuman?.gender ?? humanSetup.gender,
      avatarId: currentHuman?.avatarId ?? humanSetup.avatarId,
      customAvatarDataUrl: currentHuman?.customAvatarDataUrl ?? humanSetup.customAvatarDataUrl,
    };
    const nextRoundState = createInitialRoundState(
      nextRoundNum,
      game.teamScores,
      game.roundHistory,
      nextStarterIndex,
      botNames,
      preservedHumanSetup,
      savedPlayerPhotos,
      customPlayers,
      game.teamNames
    );
    nextRoundState.firstRoundStarterIndex = round1Starter;
    nextRoundState.maxRounds = Math.max(game.maxRounds, nextRoundNum > 4 ? 5 : 4);
    // Preserve active Quick League difficulty or overridden bot skill levels across all rounds
    for (let i = 1; i < nextRoundState.players.length; i++) {
      if (!nextRoundState.players[i].isHuman) {
        const carriedSkill = activeCupMatch?.difficulty ?? game.players[i]?.skillLevel;
        if (carriedSkill) {
          nextRoundState.players[i].skillLevel = carriedSkill;
        }
      }
    }
    setGame(nextRoundState);
  };

  /* ---------------- TITLE SCREEN ---------------- */
  if (!game || game.status === 'TITLE_MENU') {
    const createPlayerLines: [string, string] =
      lang === 'fr'
        ? ['Créer', 'Joueur']
        : lang === 'es'
          ? ['Crear', 'Jugador']
          : lang === 'de'
            ? ['Spieler', 'erstellen']
            : lang === 'it'
              ? ['Crea', 'Giocatore']
              : ['Create', 'Player'];
    const createTeamsLines: [string, string] =
      lang === 'fr'
        ? ['Créer', 'Équipes']
        : lang === 'es'
          ? ['Crear', 'Equipos']
          : lang === 'de'
            ? ['Teams', 'erstellen']
            : lang === 'it'
              ? ['Crea', 'Squadre']
              : ['Create', 'Teams'];
    const startGameLines: [string, string] =
      lang === 'fr'
        ? ['Lancer', 'Partie']
        : lang === 'es'
          ? ['Iniciar', 'Juego']
          : lang === 'de'
            ? ['Spiel', 'starten']
            : lang === 'it'
              ? ['Inizia', 'Gioco']
              : ['Start', 'Game'];

    const quickGameLines: [string, string] =
      lang === 'fr'
        ? ['Partie', 'Rapide']
        : lang === 'es'
          ? ['Partida', 'Rápida']
          : lang === 'de'
            ? ['Schnelles', 'Spiel']
            : lang === 'it'
              ? ['Partita', 'Rapida']
              : ['Quick', 'Game'];
    const activeQuickLeagueForTitle =
      findQuickLeagueForDifficulty(cupLeagues, lastQuickDifficulty, { includeCompleted: false }) ??
      cupLeagues.find((league) => isQuickGameLeague(league) && league.status !== 'COMPLETED') ??
      null;
    const nextQuickMatchForTitle = activeQuickLeagueForTitle
      ? getNextHumanCupMatchContext(activeQuickLeagueForTitle, lang)
      : null;
    const titleQuickLevelLabel = getQuickDifficultyLabel(
      nextQuickMatchForTitle?.difficulty ?? lastQuickDifficulty,
      lang
    );
    const quickGameSub =
      nextQuickMatchForTitle && activeQuickLeagueForTitle
        ? nextQuickMatchForTitle.stage === 'PLAYOFF'
          ? fr
            ? `${titleQuickLevelLabel} · Séries 3 de 5`
            : `${titleQuickLevelLabel} · Playoffs`
          : `${titleQuickLevelLabel} · ${nextQuickMatchForTitle.label}/${activeQuickLeagueForTitle.matchesPerTeam}`
        : fr
          ? 'Débutant · Interm. · Expert · Guru'
          : 'Beginner · Interm. · Expert · Guru';
    const gameSetupSub =
      lang === 'fr'
        ? 'Joueurs & Équipes'
        : lang === 'es'
          ? 'Jugadores y Equipos'
          : lang === 'de'
            ? 'Spieler & Teams'
            : lang === 'it'
              ? 'Giocatori e Squadre'
              : 'Players & Teams';
    const startGameSub =
      lang === 'fr'
        ? 'Votre config'
        : lang === 'es'
          ? 'Tu ajuste'
          : lang === 'de'
            ? 'Dein Setup'
            : lang === 'it'
              ? 'Il tuo setup'
              : 'Your Setup';
    const gameSetupLines: [string, string] =
      lang === 'fr'
        ? ['Options', 'Partie']
        : lang === 'es'
          ? ['Ajustes', 'Partida']
          : lang === 'de'
            ? ['Spiel', 'Setup']
            : lang === 'it'
              ? ['Setup', 'Partita']
              : ['Game', 'Setup'];
    const gameSetupTitle =
      lang === 'fr'
        ? 'Configuration de Partie'
        : lang === 'es'
          ? 'Configuración de Partida'
          : lang === 'de'
            ? 'Spieleinstellungen'
            : lang === 'it'
              ? 'Configurazione Partita'
              : 'Game Setup';

    const homeTileClass = isLandscapeTablet
      ? 'w-full h-full min-h-[86px] lg:min-h-[96px] p-2.5'
      : 'aspect-square w-full p-1.5 sm:p-3';

    return (
      <div
        data-felt-theme={feltTheme}
        data-layout-mode={layout.mode}
        className={`min-h-[100dvh] felt-table flex flex-col items-center justify-between ${
          isLandscapeTablet
            ? 'px-6 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)]'
            : 'px-3.5 sm:px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:pt-[calc(env(safe-area-inset-top)+1rem)] sm:pb-[calc(env(safe-area-inset-bottom)+1rem)]'
        }`}
      >
        {showIntroSequence && (
          <IntroSequenceOverlay lang={lang} onComplete={handleCompleteIntro} />
        )}
        <OfflineBadge lang={lang} />

        {/* Top Bar: Rimouski Rules & Language Selector at top of page */}
        <header
          data-testid="title-top-bar"
          className={`w-full ${isLandscapeTablet ? 'max-w-5xl' : 'max-w-xl'} mx-auto flex items-center justify-between gap-2`}
        >
          <span className="text-[11px] sm:text-xs font-bold tracking-wide text-emerald-200/85 whitespace-nowrap">
            <span className="sm:hidden">Rimouski · 4 {t.roundsWord}</span>
            <span className="hidden sm:inline">Rimouski Rules · 4 {t.roundsWord}</span>
          </span>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton lang={lang} />
            {cloudUser ? (
              <button
                type="button"
                onClick={handleSignOutCloud}
                title={
                  fr
                    ? `Sauvegarde Cloud active (${cloudUser.displayName || cloudUser.email}) — cliquer pour déconnecter`
                    : `Cloud Save active (${cloudUser.displayName || cloudUser.email}) — click to sign out`
                }
                className="min-h-[38px] px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-extrabold text-emerald-200 flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Cloud className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span className="hidden sm:inline max-w-[96px] truncate">
                  {cloudUser.displayName?.split(' ')[0] || (fr ? 'Cloud' : 'Cloud')}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={handleSignInCloud}
                title={
                  fr
                    ? 'Se connecter avec Google pour sauvegarder joueurs et équipes dans le Cloud'
                    : 'Sign in with Google to save players & team names in the Cloud'
                }
                className="min-h-[38px] px-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-xs font-extrabold text-sky-100 flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
              >
                <Cloud className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span>{fr ? 'Cloud' : 'Cloud Save'}</span>
              </button>
            )}
            <select
              value={lang}
              onChange={(e) => {
                const v = e.target.value;
                if (isSupportedLanguage(v)) handleChangeLanguage(v);
              }}
              aria-label="Language"
              className="min-h-[38px] px-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/20 text-xs font-extrabold text-white cursor-pointer focus:outline-none focus:border-emerald-400"
            >
              {SUPPORTED_LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-slate-900 text-white">
                  {opt.shortLabel} · {opt.nativeName}
                </option>
              ))}
            </select>
          </div>
        </header>

        {/* Responsive Title Screen: 2-Column Balanced Layout on iPad Landscape | Classic Compact Stack on iPhone/Portrait */}
        <main
          className={
            isLandscapeTablet
              ? 'w-full max-w-5xl mx-auto flex-1 grid grid-cols-12 gap-6 items-center py-4'
              : 'w-full max-w-xl mx-auto flex flex-col items-center justify-start sm:justify-center flex-1 gap-3 sm:gap-4 pt-5 pb-3 sm:py-4'
          }
        >
          {/* Left Column (iPad Landscape) / Top Brand Header (iPhone Portrait) */}
          <div
            className={
              isLandscapeTablet
                ? 'col-span-5 flex flex-col items-center gap-4'
                : 'w-full flex items-center justify-center gap-3.5 sm:gap-6 px-1 mb-4 sm:mb-5'
            }
          >
            <div
              className={
                isLandscapeTablet
                  ? 'w-full flex flex-col items-center gap-3.5'
                  : 'contents'
              }
            >
              <div className={isLandscapeTablet ? 'w-[184px] lg:w-[216px] shrink-0' : 'w-[140px] sm:w-[168px] shrink-0'}>
                <img
                  src="/assets/aistudio/IMG_1025_5beb314e.png"
                  alt="Canasta Hand and Foot Interactive Game"
                  width={320}
                  height={320}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  className="w-full h-auto rounded-xl border border-amber-400/40 shadow-xl"
                />
              </div>

              <div className="flex-1 sm:flex-initial min-w-0 text-center space-y-1">
                <div className="font-sans font-bold text-[10px] sm:text-[11px] uppercase tracking-wider text-amber-300">
                  Designed by:
                </div>
                <div className="font-display font-extrabold text-[13px] sm:text-base text-yellow-300 leading-snug">
                  <span className="block">Gilles Therreault</span>
                  <span className="block">Johanne Boudreault</span>
                </div>
                <div
                  onClick={handleVersionBuildTap}
                  className="font-mono-num tabular-nums text-[11px] sm:text-xs text-amber-200/90 leading-snug select-none cursor-pointer"
                  title={
                    fr
                      ? 'Touchez 5 fois pour ouvrir le panneau Admin'
                      : 'Tap 5 times to open the Admin panel'
                  }
                >
                  <span className="block">
                    {releaseInfo.version} · Build {formatBuildCode(releaseInfo.buildNumber)}
                  </span>
                  <span className="block">Date: {releaseInfo.date}</span>
                </div>
                <div className="font-sans text-[10px] sm:text-xs tracking-wide font-extrabold text-yellow-400 pt-0.5 leading-snug">
                  Built with Google AI Studio
                </div>
              </div>
            </div>

            {isLandscapeTablet && (
              <div className="w-full space-y-2.5 pt-1">
                <button
                  type="button"
                  data-testid="standings-box-btn"
                  onClick={() => {
                    soundFx.playTap();
                    setShowStandingsModal(true);
                  }}
                  aria-label={fr ? 'Classements de Ligue et Tournois' : 'League and Tournament Standings'}
                  className="w-full min-h-[54px] px-4 py-2.5 rounded-2xl bg-amber-400/20 hover:bg-amber-400/30 active:scale-[0.99] border-2 border-amber-400/65 text-amber-100 flex items-center justify-between gap-3 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Trophy className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
                    <span className="font-extrabold text-sm lg:text-base leading-tight text-left truncate">
                      {fr ? 'Classements de Ligue et Tournois' : 'League & Tournament Standings'}
                    </span>
                  </span>
                  <ChevronRight className="w-5 h-5 text-amber-300/90 shrink-0" aria-hidden="true" />
                </button>

                {savedGame && (
                  <button
                    type="button"
                    onClick={resumeSavedMatch}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-slate-900/85 hover:bg-slate-900 border border-amber-400/50 text-amber-300 font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    {t.resumeGame} ({t.roundLabel} {savedGame.roundNumber}/{savedGame.maxRounds || 4})
                  </button>
                )}

                {canAccessAdmin && (
                  <div className="flex justify-center pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowAdminModal(true)}
                      className="min-h-[36px] px-3 rounded-xl bg-sky-400/15 hover:bg-sky-400/25 border border-sky-400/40 text-xs font-bold text-sky-200 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      <Shield className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                      <span>Admin</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column (iPad Landscape) / Main 4-Row Grid (iPhone Portrait) */}
          <div className={isLandscapeTablet ? 'col-span-7 w-full space-y-3' : 'w-full space-y-2 sm:space-y-3'}>
            {/* Row 1: Rules, Table Setup, Quick Game (larger 2-col box) */}
            <div
              data-testid="title-row-1"
              className="w-full grid grid-cols-4 gap-2 sm:gap-3"
            >
              <button
                type="button"
                data-testid="rules-box-btn"
                onClick={() => {
                  soundFx.playTap();
                  setRulesOpen(true);
                }}
                aria-label={t.rulesBtn}
                className={`${homeTileClass} rounded-2xl bg-slate-950/75 hover:bg-slate-900/90 active:scale-[0.97] border-2 border-white/25 text-white flex flex-col items-center justify-center gap-1 sm:gap-2 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300`}
              >
                <BookOpen className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="font-extrabold text-[11px] sm:text-sm md:text-base leading-tight text-center">
                  {t.rulesBtn}
                </span>
              </button>

              <button
                type="button"
                data-testid="table-setup-box-btn"
                onClick={() => {
                  soundFx.playTap();
                  setThemeModalOpen(true);
                }}
                aria-label={fr ? 'Style de table & Coach' : 'Table Setup & Theme'}
                title={fr ? 'Style de table & Coach débutant' : 'Table Style & Beginner Coach'}
                className={`${homeTileClass} rounded-2xl bg-purple-500/20 hover:bg-purple-500/30 active:scale-[0.97] border-2 border-purple-400/60 text-purple-50 flex flex-col items-center justify-center gap-1 sm:gap-2 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300`}
              >
                <Palette className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="font-extrabold text-[11px] sm:text-sm md:text-base leading-tight text-center">
                  <span className="block">{fr ? 'Table &' : 'Table'}</span>
                  <span className="block">{fr ? 'Style' : 'Setup'}</span>
                </span>
              </button>

              <button
                type="button"
                data-testid="quick-game-btn"
                onClick={startQuickGame}
                aria-label={`${quickGameLines[0]} ${quickGameLines[1]} — ${quickGameSub}`}
                className={`col-span-2 h-full w-full ${
                  isLandscapeTablet ? 'min-h-[86px] lg:min-h-[96px] px-5 py-3' : 'px-3 py-2 sm:px-5 sm:py-3'
                } rounded-2xl bg-gradient-to-br from-emerald-400 via-emerald-400 to-teal-300 hover:from-emerald-300 hover:to-teal-200 active:scale-[0.98] border-2 border-emerald-200/90 text-slate-950 flex flex-col items-center justify-center gap-1 sm:gap-1.5 shadow-xl shadow-black/30 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200`}
              >
                <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                  <Zap className="w-5 h-5 sm:w-7 sm:h-7 fill-current shrink-0" aria-hidden="true" />
                  <span className="font-extrabold text-sm sm:text-lg md:text-xl leading-tight text-center">
                    {fr ? 'Partie Rapide' : 'Quick Game'}
                  </span>
                </div>
                <span className="text-[10px] sm:text-xs font-extrabold text-slate-900/80 leading-tight text-center">
                  {quickGameSub}
                </span>
              </button>
            </div>

            {/* Row 2: Game Setup, Play with Friends, Pass & Play, Start Game */}
            <div
              data-testid="title-action-squares"
              className="w-full grid grid-cols-4 gap-2 sm:gap-3"
            >
              <button
                type="button"
                data-testid="game-setup-box-btn"
                onClick={() => {
                  soundFx.playTap();
                  setGameSetupModalOpen(true);
                }}
                aria-label={`${gameSetupTitle} — ${gameSetupSub}`}
                className={`${homeTileClass} rounded-2xl bg-slate-950/80 hover:bg-slate-900/95 active:scale-[0.97] border-2 border-amber-300/65 text-amber-50 flex flex-col items-center justify-center gap-1 sm:gap-2 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300`}
              >
                <SlidersHorizontal className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="font-extrabold text-[11px] sm:text-sm md:text-base leading-tight text-center">
                  <span className="block">{gameSetupLines[0]}</span>
                  <span className="block">{gameSetupLines[1]}</span>
                </span>
              </button>

              <button
                type="button"
                data-testid="play-with-friends-btn"
                onClick={() => {
                  soundFx.playTap();
                  setMpLobbyOpen(true);
                }}
                aria-label={
                  fr
                    ? 'Jouer avec Amis · Code de salle (2–4 joueurs)'
                    : 'Play with Friends · Room Code (2–4 Players)'
                }
                className={`${homeTileClass} rounded-2xl bg-gradient-to-br from-sky-500/20 via-emerald-500/20 to-emerald-400/20 hover:from-sky-500/30 hover:via-emerald-500/30 hover:to-emerald-400/30 active:scale-[0.97] border-2 border-emerald-400/65 text-emerald-50 flex flex-col items-center justify-center gap-1 sm:gap-2 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300`}
              >
                <Wifi className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-300 shrink-0" aria-hidden="true" />
                <span className="font-extrabold text-[11px] sm:text-sm md:text-base leading-tight text-center">
                  <span className="block">{fr ? 'Jouer' : 'Play with'}</span>
                  <span className="block">{fr ? 'Amis' : 'Friends'}</span>
                </span>
              </button>

              <button
                type="button"
                data-testid="pass-and-play-btn"
                onClick={() => {
                  soundFx.playTap();
                  setActiveCupMatch(null);
                  setPassAndPlayPreset(null);
                  setPassAndPlaySetupOpen(true);
                }}
                aria-label={
                  fr
                    ? 'Passer & Jouer · Hors ligne (2–4 joueurs)'
                    : 'Pass & Play · Offline (1 Device, 2–4 Players)'
                }
                className={`${homeTileClass} rounded-2xl bg-amber-400/15 hover:bg-amber-400/25 active:scale-[0.97] border-2 border-amber-400/60 text-amber-50 flex flex-col items-center justify-center gap-1 sm:gap-1.5 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300`}
              >
                <Smartphone className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="font-extrabold text-[11px] sm:text-sm md:text-base leading-tight text-center">
                  <span className="block">{fr ? 'Passer &' : 'Pass &'}</span>
                  <span className="block">{fr ? 'Jouer' : 'Play'}</span>
                </span>
                <span className="text-[9px] sm:text-[10px] font-bold text-amber-300/90 leading-none">
                  {fr ? 'Hors ligne' : 'Offline'}
                </span>
              </button>

              <button
                type="button"
                data-testid="start-game-btn"
                onClick={startNewMatch}
                aria-label={`${startGameLines[0]} ${startGameLines[1]} — ${startGameSub}`}
                className={`${homeTileClass} rounded-2xl bg-emerald-500/25 hover:bg-emerald-500/35 active:scale-[0.97] border-2 border-emerald-400/75 text-emerald-50 flex flex-col items-center justify-center gap-1 sm:gap-2 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300`}
              >
                <Play className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-300 fill-current shrink-0" aria-hidden="true" />
                <span className="font-extrabold text-[11px] sm:text-sm md:text-base leading-tight text-center">
                  <span className="block">{startGameLines[0]}</span>
                  <span className="block">{startGameLines[1]}</span>
                </span>
              </button>
            </div>

            {/* Row 3 (Portrait only): League and Tournament Standings */}
            {!isLandscapeTablet && (
              <button
                type="button"
                data-testid="standings-box-btn"
                onClick={() => {
                  soundFx.playTap();
                  setShowStandingsModal(true);
                }}
                aria-label={fr ? 'Classements de Ligue et Tournois' : 'League and Tournament Standings'}
                className="w-full min-h-[52px] sm:min-h-[58px] px-4 py-2.5 rounded-2xl bg-amber-400/20 hover:bg-amber-400/30 active:scale-[0.99] border-2 border-amber-400/65 text-amber-100 flex items-center justify-between gap-3 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <span className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 shrink-0" aria-hidden="true" />
                  <span className="font-extrabold text-xs sm:text-base md:text-lg leading-tight text-left truncate">
                    {fr ? 'Classements de Ligue et Tournois' : 'League and Tournament Standings'}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300/90 shrink-0" aria-hidden="true" />
              </button>
            )}

            {/* Row 4: Feedback, iPhone Tip, Support, Rate */}
            <div
              data-testid="title-utility-squares"
              className="w-full grid grid-cols-4 gap-2 sm:gap-3"
            >
              <button
                type="button"
                data-testid="feedback-box-btn"
                onClick={() => {
                  soundFx.playTap();
                  setFeedbackModalOpen(true);
                }}
                aria-label={fr ? 'Commentaires & Communauté' : 'Feedback & Community'}
                className={`${homeTileClass} rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 active:scale-[0.97] border-2 border-emerald-400/55 text-emerald-50 flex flex-col items-center justify-center gap-1 sm:gap-1.5 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300`}
              >
                <MessageSquare className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-300 shrink-0" aria-hidden="true" />
                <span className="font-extrabold text-[10px] sm:text-sm md:text-base leading-tight text-center">
                  {fr ? 'Commentaires' : 'Feedback'}
                </span>
                <span className="text-[9px] sm:text-[10px] font-bold text-sky-300/90 leading-none text-center">
                  {fr ? 'Communauté' : 'Community'}
                </span>
              </button>

              <button
                type="button"
                data-testid="iphone-tip-box-btn"
                onClick={() => {
                  soundFx.playTap();
                  setIosShortcutMode(getActiveIosShortcutMode());
                  setIphoneTipModalOpen(true);
                }}
                aria-label={fr ? 'Astuce iPhone — Installer sur l’écran d’accueil' : 'iPhone Tip — Install on Home Screen'}
                className={`${homeTileClass} rounded-2xl bg-slate-800/75 hover:bg-slate-800 active:scale-[0.97] border-2 border-teal-400/55 text-teal-50 flex flex-col items-center justify-center gap-1 sm:gap-2 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300`}
              >
                <Lightbulb className="w-5 h-5 sm:w-6 sm:h-6 text-teal-300 shrink-0" aria-hidden="true" />
                <span className="font-extrabold text-[11px] sm:text-sm md:text-base leading-tight text-center">
                  <span className="block">{fr ? 'Astuce' : 'iPhone'}</span>
                  <span className="block">{fr ? 'iPhone' : 'Tip'}</span>
                </span>
              </button>

              <button
                type="button"
                data-testid="support-box-btn"
                onClick={() => {
                  soundFx.playTap();
                  setSupportModalOpen(true);
                }}
                aria-label={fr ? 'Soutenir le jeu' : 'Support the Game'}
                className={`${homeTileClass} rounded-2xl bg-slate-950/75 hover:bg-slate-900/90 active:scale-[0.97] border-2 border-amber-400/55 text-amber-100 flex flex-col items-center justify-center gap-1 sm:gap-2 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300`}
              >
                <Heart className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="font-extrabold text-[11px] sm:text-sm md:text-base leading-tight text-center">
                  {fr ? 'Soutien' : 'Support'}
                </span>
              </button>

              <AppRatingBar
                lang={lang}
                variant={isLandscapeTablet ? 'tile' : 'square'}
                popoverAlign="right"
                onOpenFeedback={() => setFeedbackModalOpen(true)}
              />
            </div>

            {!isLandscapeTablet && savedGame && (
              <button
                type="button"
                onClick={resumeSavedMatch}
                className="w-full min-h-[48px] px-4 rounded-xl bg-slate-900/80 hover:bg-slate-900 border border-amber-400/50 text-amber-300 font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {t.resumeGame} ({t.roundLabel} {savedGame.roundNumber}/{savedGame.maxRounds || 4})
              </button>
            )}
          </div>

          {/* Conditional Admin Footer (Portrait) */}
          {!isLandscapeTablet && canAccessAdmin && (
            <footer
              data-testid="title-footer"
              className="w-full pt-1 flex flex-wrap items-center justify-center gap-2"
            >
              <button
                type="button"
                onClick={() => setShowAdminModal(true)}
                className="min-h-[38px] px-3 rounded-xl bg-sky-400/15 hover:bg-sky-400/25 border border-sky-400/40 text-xs font-bold text-sky-200 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                <span>Admin</span>
              </button>
            </footer>
          )}
        </main>

        {/* Quick Game Difficulty Selector Modal */}
        {quickDifficultyModalOpen && (
          <QuickGameDifficultyModal
            lang={lang}
            leagues={cupLeagues}
            lastDifficulty={lastQuickDifficulty}
            onSelectDifficulty={handleSelectQuickGameDifficulty}
            onOpenStandings={handleOpenQuickStandingsForDifficulty}
            onClose={() => setQuickDifficultyModalOpen(false)}
          />
        )}

        {/* iPhone / Home Screen Install Tip Modal */}
        {iphoneTipModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+1rem)]"
            onClick={() => setIphoneTipModalOpen(false)}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-label={fr ? 'Astuce iPhone' : 'iPhone Tip'}
              className="w-full max-w-md rounded-2xl bg-slate-900 border border-teal-400/40 shadow-2xl overflow-hidden text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-white/10 bg-slate-950/75 flex items-center justify-between gap-2">
                <h2 className="font-display text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-teal-300 shrink-0" aria-hidden="true" />
                  <span>{fr ? 'Astuce & Installation iPhone' : 'iPhone Tip & Install'}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setIphoneTipModalOpen(false)}
                  aria-label={t.closeLabel}
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 space-y-3 text-xs sm:text-sm text-slate-200 leading-relaxed max-h-[75dvh] overflow-y-auto">
                {/* Choose Home Screen Shortcut Mode */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-300">
                    {fr ? 'Choisir le mode du raccourci' : 'Choose Shortcut Mode'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="ios-shortcut-mode-safari"
                      onClick={() => {
                        soundFx.playTap();
                        setIosShortcutMode(applyIosShortcutMode('safari'));
                      }}
                      aria-pressed={iosShortcutMode === 'safari'}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        iosShortcutMode === 'safari'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-50 ring-1 ring-emerald-400/50'
                          : 'bg-slate-950/70 border-white/10 text-slate-300 hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-extrabold">
                        <Compass className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        <span>{fr ? 'Ouvrir dans Safari' : 'Open in Safari'}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-300/90 mt-1 leading-snug">
                        {fr
                          ? 'Recommandé · garde vos connexions & Cloud Save'
                          : 'Recommended · keeps logins & Cloud Save'}
                      </div>
                    </button>

                    <button
                      type="button"
                      data-testid="ios-shortcut-mode-standalone"
                      onClick={() => {
                        soundFx.playTap();
                        setIosShortcutMode(applyIosShortcutMode('standalone'));
                      }}
                      aria-pressed={iosShortcutMode === 'standalone'}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        iosShortcutMode === 'standalone'
                          ? 'bg-sky-500/20 border-sky-400 text-sky-50 ring-1 ring-sky-400/50'
                          : 'bg-slate-950/70 border-white/10 text-slate-300 hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-extrabold">
                        <Smartphone className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                        <span>{fr ? 'App Plein Écran' : 'Full-Screen App'}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-300/90 mt-1 leading-snug">
                        {fr
                          ? 'Sans barre Safari · idéal sur lien public'
                          : 'No browser bar · best on public URL'}
                      </div>
                    </button>
                  </div>
                </div>

                {/* Merged iOS Install Steps */}
                <div className="space-y-2 text-xs sm:text-sm text-slate-200">
                  <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-800/70 border border-white/5">
                    <Share className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="font-extrabold text-white">1. </span>
                      {fr
                        ? 'Ouvrez le jeu dans Safari sur iPhone/iPad et touchez le bouton Partager (carré avec flèche vers le haut).'
                        : 'Open the game in Safari on iPhone or iPad and tap the Share button (square with upward arrow).'}
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-800/70 border border-white/5">
                    <PlusSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="font-extrabold text-white">2. </span>
                      {iosShortcutMode === 'safari'
                        ? fr
                          ? 'Touchez « Sur l’écran d’accueil », désactivez « Ouvrir comme app web » (si affiché), puis touchez « Ajouter ». L’icône ouvrira directement dans Safari.'
                          : 'Tap "Add to Home Screen", turn OFF "Open as Web App" (if shown), then tap "Add". The icon will launch straight into Safari.'
                        : fr
                          ? 'Touchez « Sur l’écran d’accueil », laissez « Ouvrir comme app web » activé, puis touchez « Ajouter » pour jouer en plein écran.'
                          : 'Tap "Add to Home Screen", keep "Open as Web App" ON, then tap "Add" to launch full-screen like a native app.'}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-amber-950/40 border border-amber-400/25 px-3.5 py-2.5 text-[11px] sm:text-xs text-amber-100/95 leading-relaxed">
                  {fr
                    ? 'Si vous avez déjà un ancien icône qui bloque, supprimez l’ancien icône avant d’en créer un nouveau.'
                    : 'If you already have an older icon that gets stuck, delete the old icon before adding the new one.'}
                </div>
              </div>
              <div className="px-4 py-3 border-t border-white/10 bg-slate-950/70 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void forceRefreshInstalledApp()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-teal-200 font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" />
                  <span>{fr ? 'Mettre à jour l’app' : 'Refresh App'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIphoneTipModalOpen(false)}
                  className="min-h-[40px] px-5 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-extrabold text-xs sm:text-sm cursor-pointer"
                >
                  {fr ? 'Compris' : 'Got it'}
                </button>
              </div>
            </section>
          </div>
        )}

        {/* Game Setup Modal: Overview Text + Team Setup (2 vs 2) + Built-In Rimouski Rules */}
        {gameSetupModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-4 sm:pt-[calc(env(safe-area-inset-top)+1rem)] sm:pb-[calc(env(safe-area-inset-bottom)+1rem)]"
            onClick={() => setGameSetupModalOpen(false)}
          >
            <section
              data-testid="game-setup-modal"
              role="dialog"
              aria-modal="true"
              aria-label={gameSetupTitle}
              className="w-full max-w-lg max-h-full rounded-2xl bg-slate-900 border border-white/15 shadow-2xl flex flex-col overflow-hidden text-left"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-4 py-3 border-b border-white/10 bg-slate-950/70 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-white tracking-tight flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    {gameSetupTitle}
                  </h2>
                  <div className="text-[11px] font-mono-num font-bold text-emerald-300 mt-0.5">
                    4 {t.roundsWord} · 10,000 pts
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGameSetupModalOpen(false)}
                  aria-label="Close"
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Modal Body */}
              <div className="p-4 overflow-y-auto space-y-4">
                {/* Player & Team Creation Actions moved inside Game Setup */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="setup-create-player-btn"
                    onClick={() => {
                      soundFx.playTap();
                      setAvatarPhotosModalOpen(true);
                    }}
                    className="p-3 rounded-2xl bg-sky-500/20 hover:bg-sky-500/30 active:scale-[0.98] border-2 border-sky-400/60 text-sky-50 text-left flex flex-col gap-1.5 shadow-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-sky-400 text-slate-950 text-[11px] font-black flex items-center justify-center shrink-0">
                        1
                      </span>
                      <UserPlus className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                      <span className="font-extrabold text-xs sm:text-sm leading-tight">
                        {`${createPlayerLines[0]} ${createPlayerLines[1]}`}
                      </span>
                    </div>
                    <span className="text-[11px] text-sky-200/85 leading-snug truncate">
                      {fr
                        ? `Actif : ${resolveEffectiveHumanName(humanSetup.name)}`
                        : `Active: ${resolveEffectiveHumanName(humanSetup.name)}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="setup-create-teams-btn"
                    onClick={() => {
                      soundFx.playTap();
                      setTeamSetupModalOpen(true);
                    }}
                    className="p-3 rounded-2xl bg-orange-500/20 hover:bg-orange-500/30 active:scale-[0.98] border-2 border-orange-400/65 text-orange-50 text-left flex flex-col gap-1.5 shadow-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-orange-400 text-slate-950 text-[11px] font-black flex items-center justify-center shrink-0">
                        2
                      </span>
                      <Users className="w-4 h-4 text-orange-300 shrink-0" aria-hidden="true" />
                      <span className="font-extrabold text-xs sm:text-sm leading-tight">
                        {`${createTeamsLines[0]} ${createTeamsLines[1]}`}
                      </span>
                    </div>
                    <span className="text-[11px] text-orange-200/85 leading-snug truncate">
                      {fr ? 'Bots, partenaire & équipes' : 'Bots, partner & teams'}
                    </span>
                  </button>
                </div>

                {/* Team Setup (2 vs 2) Preview */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-bold text-amber-300 flex items-center gap-1.5">
                      <Users className="w-4 h-4 shrink-0" />
                      {t.chooseThreePlayers}
                    </h3>
                  </div>

                  {(() => {
                    const humanDisplayName = resolveEffectiveHumanName(humanSetup.name);
                    const partnerName = selectedBots[1];
                    const opp1Name = selectedBots[0];
                    const opp2Name = selectedBots[2];
                    const humanPhoto =
                      getSavedPhotoForName(savedPlayerPhotos, humanDisplayName) ??
                      (humanSetup.avatarId === 'custom' ? humanSetup.customAvatarDataUrl : undefined);
                    const partnerProf = getDefaultProfileByName(partnerName, customPlayers);
                    const opp1Prof = getDefaultProfileByName(opp1Name, customPlayers);
                    const opp2Prof = getDefaultProfileByName(opp2Name, customPlayers);
                    const partnerPhoto = getSavedPhotoForName(savedPlayerPhotos, partnerName);
                    const opp1Photo = getSavedPhotoForName(savedPlayerPhotos, opp1Name);
                    const opp2Photo = getSavedPhotoForName(savedPlayerPhotos, opp2Name);
                    const t1Name =
                      teamNamesSetup.team1.trim() || `${humanDisplayName} & ${partnerName}`;
                    const t2Name = resolveBotPairTeamName(opp1Name, opp2Name);

                    return (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playTap();
                          setTeamSetupModalOpen(true);
                        }}
                        className="w-full grid grid-cols-2 gap-2 text-left cursor-pointer group"
                      >
                        <div className="rounded-xl bg-orange-100/95 group-hover:bg-orange-100 border-2 border-orange-400 px-2.5 py-2 space-y-1.5 transition-colors">
                          <div className="text-[11px] font-extrabold text-orange-950 truncate">
                            {t1Name}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <PlayerAvatar
                              name={humanDisplayName}
                              gender={humanSetup.gender}
                              avatarId={humanPhoto ? 'custom' : humanSetup.avatarId}
                              customAvatarDataUrl={humanPhoto}
                              teamId="team1"
                              size="xs"
                              active
                            />
                            <PlayerAvatar
                              name={partnerName}
                              gender={partnerProf?.gender}
                              skillLevel={partnerProf?.skillLevel}
                              avatarId={partnerPhoto ? 'custom' : partnerProf?.defaultAvatarId}
                              customAvatarDataUrl={partnerPhoto}
                              teamId="team1"
                              size="xs"
                            />
                            <div className="min-w-0 text-[10px] font-bold text-orange-900 leading-tight truncate">
                              <div className="flex items-center gap-1 min-w-0">
                                <span className="truncate">{humanDisplayName}</span>
                                <HumanStarRankBadge
                                  rank={computeHumanStarRank(humanStandingsStore, humanDisplayName)}
                                  lang={lang}
                                  size="xs"
                                  surface="light"
                                />
                              </div>
                              <div className="truncate">{partnerName}</div>
                            </div>
                          </div>
                        </div>

                        <div className="rounded-xl bg-purple-100/95 group-hover:bg-purple-100 border-2 border-purple-400 px-2.5 py-2 space-y-1.5 transition-colors">
                          <div className="text-[11px] font-extrabold text-purple-950 truncate">
                            {t2Name}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <PlayerAvatar
                              name={opp1Name}
                              gender={opp1Prof?.gender}
                              skillLevel={opp1Prof?.skillLevel}
                              avatarId={opp1Photo ? 'custom' : opp1Prof?.defaultAvatarId}
                              customAvatarDataUrl={opp1Photo}
                              teamId="team2"
                              size="xs"
                            />
                            <PlayerAvatar
                              name={opp2Name}
                              gender={opp2Prof?.gender}
                              skillLevel={opp2Prof?.skillLevel}
                              avatarId={opp2Photo ? 'custom' : opp2Prof?.defaultAvatarId}
                              customAvatarDataUrl={opp2Photo}
                              teamId="team2"
                              size="xs"
                            />
                            <div className="min-w-0 text-[10px] font-bold text-purple-900 leading-tight truncate">
                              <div className="truncate">{opp1Name}</div>
                              <div className="truncate">{opp2Name}</div>
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })()}
                </div>

                {/* Built-In Rimouski Rules & Career Stats inside Game Setup */}
                <div className="pt-3.5 border-t border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs sm:text-sm font-bold text-amber-300">
                      {t.builtInRules}
                    </h3>
                    <span className="text-xs font-mono-num text-emerald-300 font-bold">10,000 pts</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-mono-num">
                    <div className="p-2 rounded-xl bg-white/5">
                      <div className="text-slate-400 font-sans">Pure Canasta</div>
                      <div className="text-sm font-bold text-emerald-300">+500 pts</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white/5">
                      <div className="text-slate-400 font-sans">Impure Canasta</div>
                      <div className="text-sm font-bold text-amber-300">+300 pts</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white/5">
                      <div className="text-slate-400 font-sans">Classique</div>
                      <div className="text-sm font-bold text-sky-300">2,500 pts</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white/5">
                      <div className="text-slate-400 font-sans">3&apos;s Penalty</div>
                      <div className="text-sm font-bold text-rose-400">-100 pts</div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between text-xs text-slate-300 font-mono-num">
                      <span className="font-sans text-slate-400">{t.statsLabel}</span>
                      <span>
                        {stats.gamesWon}/{stats.gamesPlayed} {t.gamesWon} · {t.bestScore}: {stats.bestScore.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer: Start Configured Game directly from Game Setup */}
              <div className="px-4 py-3 border-t border-white/10 bg-slate-950/80 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGameSetupModalOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 font-bold text-xs sm:text-sm cursor-pointer transition-colors"
                >
                  {fr ? 'Fermer' : 'Close'}
                </button>
                <button
                  type="button"
                  data-testid="setup-start-game-btn"
                  onClick={startNewMatch}
                  className="min-h-[42px] px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.98] text-slate-950 font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shadow-lg cursor-pointer transition-all"
                >
                  <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                  <span>{`${startGameLines[0]} ${startGameLines[1]}`}</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {iosStandaloneAuthNoticeOpen && (
          <div
            className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)]"
            onClick={() => setIosStandaloneAuthNoticeOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={fr ? 'Connexion Cloud sur iPhone' : 'Cloud Save on iPhone'}
              className="w-full max-w-md rounded-2xl bg-slate-900 border border-sky-400/40 p-5 text-left shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-sky-300 shrink-0" />
                  {fr ? 'Cloud Save sur iPhone' : 'Cloud Save on iPhone'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIosStandaloneAuthNoticeOpen(false)}
                  aria-label="Close"
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                {fr
                  ? 'Apple bloque les fenêtres de connexion Google à l’intérieur des applications installées sur l’écran d’accueil iPhone.'
                  : 'Apple blocks Google Sign-In popups inside iPhone Home Screen apps.'}
              </p>
              <p className="text-xs sm:text-sm text-emerald-200 leading-relaxed">
                {fr
                  ? 'Pour utiliser la sauvegarde Cloud avec Google, ouvrez directement le lien du jeu dans Safari (onglet normal). Vos sauvegardes locales fonctionnent déjà ici sans connexion.'
                  : 'To use Google Cloud Save, open the game link directly in Safari (a normal browser tab). Local saves already work right here without signing in.'}
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const url = typeof window !== 'undefined' ? window.location.origin : '';
                    if (url && navigator.clipboard?.writeText) {
                      void navigator.clipboard.writeText(url).then(() => {
                        showFeedback(
                          fr ? 'Lien copié — collez-le dans Safari.' : 'Link copied — paste it into Safari.'
                        );
                      });
                    }
                    setIosStandaloneAuthNoticeOpen(false);
                  }}
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-xs cursor-pointer transition-colors"
                >
                  {fr ? 'Copier le lien pour Safari' : 'Copy Link for Safari'}
                </button>
                <button
                  type="button"
                  onClick={() => setIosStandaloneAuthNoticeOpen(false)}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer transition-colors"
                >
                  {fr ? 'Fermer' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        )}

        {feedbackMsg && (
          <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] text-center px-4 py-2 rounded-xl bg-slate-950/95 border border-emerald-400/50 text-emerald-200 text-xs font-bold shadow-2xl">
            {feedbackMsg}
          </div>
        )}

        <AvatarPhotosModal
          open={avatarPhotosModalOpen}
          lang={lang}
          humanName={humanSetup.name}
          humanGender={humanSetup.gender}
          customPlayers={customPlayers}
          savedPlayerPhotos={savedPlayerPhotos}
          onAddCustomPlayer={handleAddCustomPlayer}
          onUpdateCustomPlayer={handleUpdateCustomPlayer}
          onToggleCustomPlayerHuman={handleToggleCustomPlayerHuman}
          onSelectHumanPlayer={(name) => {
            handleSelectRosterProfile(name);
            showFeedback(
              fr ? `Vous jouez maintenant comme ${name}` : `Now playing as ${name}`
            );
          }}
          onDeleteCustomPlayer={handleDeleteCustomPlayer}
          onUploadPhoto={handleUploadPhotoForPlayer}
          onResetToDefault={handleResetPlayerToDefaultAvatar}
          onRenameAvatar={handleRenameBotAvatar}
          cloudUserName={cloudUser ? cloudUser.displayName || cloudUser.email || 'Google' : null}
          cloudSyncing={cloudSyncing}
          onSignInCloud={handleSignInCloud}
          onSignOutCloud={handleSignOutCloud}
          onClose={() => setAvatarPhotosModalOpen(false)}
        />

        <TeamsManagerModal
          open={teamSetupModalOpen}
          lang={lang}
          cloudUser={cloudUser}
          cloudSyncing={cloudSyncing}
          onSignInCloud={handleSignInCloud}
          humanSetup={humanSetup}
          teamNamesSetup={teamNamesSetup}
          selectedBots={selectedBots}
          customPlayers={customPlayers}
          savedTeamNames={savedTeamNames}
          availableRoster={availableRoster}
          savedPlayerPhotos={savedPlayerPhotos}
          teamNameFeedback={teamNameFeedback}
          onClearFeedback={() => setTeamNameFeedback(null)}
          onChangeTeam1Name={(name) =>
            setTeamNamesSetup((prev) => ({ ...prev, team1: name }))
          }
          onSaveHumanTeamFromTable={handleSaveHumanTeamName}
          onSaveBotTeamFromTable={handleSaveBotTeamName}
          onSelectSavedTeamForTable={handleSelectSavedTeam}
          onCreateTeam={(name, category, members) =>
            Boolean(handleSaveTeamWithMembers(name, category, members, false))
          }
          onUpdateTeamById={handleUpdateSavedTeamById}
          onDeleteTeam={handleDeleteSavedTeamName}
          onAddPlayer={(name, genderVal, avatarIdVal, skillLevelVal, isHumanVal) =>
            handleAddCustomPlayer(name, genderVal, avatarIdVal, skillLevelVal, isHumanVal)
          }
          onUpdatePlayer={(playerId, updates) =>
            handleUpdateCustomPlayer(
              playerId,
              updates.name,
              updates.gender,
              updates.defaultAvatarId,
              updates.skillLevel
            )
          }
          onDeletePlayer={handleDeleteCustomPlayer}
          onSelectHumanPlayAs={handleSelectRosterProfile}
          onSelectSeatBot={handleSelectBotSeat}
          onMoveBotToPartner={(slot) => handleSelectBotSeat(1, selectedBots[slot])}
          onCyclePartners={handleCyclePartners}
          onRandomizeBots={handleRandomizeBots}
          onUploadPhoto={handleUploadPhotoForPlayer}
          onResetPhoto={handleResetPlayerToDefaultAvatar}
          onOpenAvatarManager={() => setAvatarPhotosModalOpen(true)}
          onHostMatchWithTeams={handleHostMatchWithTeams}
          onPassAndPlayWithTeams={handlePassAndPlayWithTeams}
          onClose={() => {
            soundFx.playTap();
            setTeamSetupModalOpen(false);
          }}
        />

        <PassAndPlaySetupModal
          open={passAndPlaySetupOpen}
          lang={lang}
          humanSetup={humanSetup}
          customPlayers={customPlayers}
          savedTeams={savedTeamNames}
          savedPlayerPhotos={savedPlayerPhotos}
          presetMatch={passAndPlayPreset}
          onClose={() => {
            setPassAndPlaySetupOpen(false);
            setPassAndPlayPreset(null);
          }}
          onStartMatch={handleStartPassAndPlayMatch}
        />

        <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} lang={lang} />
        <StandingsModal
          open={showStandingsModal}
          lang={lang}
          currentHumanName={humanSetup.name}
          initialTab={standingsInitialTab}
          initialTournamentSlug={standingsTournamentSlug}
          feltThemeId={feltTheme}
          isCloudSignedIn={Boolean(cloudUser?.emailVerified)}
          cupLeagues={cupLeagues}
          savedTeamNames={savedTeamNames}
          availableRoster={availableRoster}
          onSaveCupLeague={handleSaveCupLeague}
          onDeleteCupLeague={handleDeleteCupLeague}
          onPlaySoloCupMatch={handlePlaySoloCupMatch}
          onPlayMultiplayerCupMatch={handlePlayMultiplayerCupMatch}
          onPlayPassAndPlayCupMatch={handlePlayPassAndPlayCupMatch}
          onDeleteCloudMatchLog={handleDeleteCloudMatchLog}
          onClearHumanCareerStats={handleClearHumanCareerStats}
          onFullFreshStart={handleFullFreshStart}
          onClose={() => {
            setShowStandingsModal(false);
            setStandingsTournamentSlug(null);
          }}
        />
        <AdminModal
          open={showAdminModal && canAccessAdmin}
          lang={lang}
          adminEmail={cloudUser?.email ?? null}
          adminEmailVerified={Boolean(cloudUser?.emailVerified)}
          localAdminUnlocked={localAdminUnlocked}
          onLockLocalAdmin={handleLockLocalAdmin}
          releaseInfo={releaseInfo}
          onReleaseInfoChange={setReleaseInfo}
          onRequestAdminSignIn={() => void handleSignInCloud()}
          onFullFreshStart={handleFullFreshStart}
          onClose={() => setShowAdminModal(false)}
        />
        <FeedbackModal
          open={feedbackModalOpen}
          lang={lang}
          defaultName={humanSetup.name}
          defaultEmail={cloudUser?.email ?? ''}
          onClose={() => setFeedbackModalOpen(false)}
        />
        <MultiplayerLobbyModal
          open={mpLobbyOpen}
          lang={lang}
          defaultPlayerName={humanSetup.name}
          defaultGender={humanSetup.gender}
          defaultAvatarId={humanSetup.avatarId}
          savedHumanPlayers={customPlayers}
          savedTeamNames={savedTeamNames}
          availableRoster={availableRoster}
          onSaveTeamWithMembers={(name, category, members) => {
            handleSaveTeamWithMembers(name, category, members, true);
          }}
          onSavePlayerProfile={(name, genderVal, avatarIdVal) => {
            handleAddCustomPlayer(name, genderVal, avatarIdVal, 'intermediate', true);
          }}
          defaultTeam1Name={teamNamesSetup.team1}
          defaultTeam2Name={teamNamesSetup.team2}
          initialJoinCode={mpInitialJoinCode ?? undefined}
          initialJoinSeat={mpInitialJoinSeat}
          initialJoinPlayerName={mpInitialJoinPlayerName}
          presetMatch={
            activeCupMatch
              ? {
                  team1Name: activeCupMatch.homeTeamName,
                  team2Name: activeCupMatch.awayTeamName,
                  tournamentName: activeCupMatch.leagueName,
                  team1Players: activeCupMatch.homePlayers,
                  team2Players: activeCupMatch.awayPlayers,
                  bannerLabel: `${activeCupMatch.label} · ${activeCupMatch.homeTeamName} vs ${activeCupMatch.awayTeamName}`,
                }
              : mpDirectPresetMatch
          }
          activeSession={mpSession}
          activeRoom={mpRoom}
          pendingSession={pendingMpSession}
          pendingRoom={pendingMpRoom}
          onClearPendingSession={() => {
            clearActiveMultiplayerSession();
            setPendingMpSession(null);
            setPendingMpRoom(null);
          }}
          onJoinedAsPlayer={(joinedName, joinedGender, joinedAvatarId) => {
            const clean = joinedName.trim().slice(0, 18);
            if (!clean) return;
            setHumanSetup((prev) => ({
              ...prev,
              name: clean,
              gender: joinedGender,
              avatarId: prev.customAvatarDataUrl ? prev.avatarId : joinedAvatarId,
            }));
          }}
          onSessionChange={(session, room) => {
            setMpSession(session);
            setMpSyncError(null);
            if (!session) {
              setMpRoom(null);
            } else {
              try {
                localStorage.removeItem(STORAGE_GAME_KEY);
              } catch {
                // ignore
              }
              setSavedGame(null);
              setPendingMpSession(session);
              if (room) {
                setMpRoom(room);
                setPendingMpRoom(room);
                if ((room.status === 'PLAYING' || room.status === 'FINISHED') && room.state) {
                  setGame(room.state);
                  setMpLobbyOpen(false);
                  setMpInitialJoinCode(null);
                  setMpInitialJoinSeat(undefined);
                  setMpInitialJoinPlayerName(undefined);
                  setMpDirectPresetMatch(null);
                }
              }
            }
          }}
          onOpenTournamentStandings={(slug) => {
            setStandingsInitialTab('standings');
            setStandingsTournamentSlug(slug);
            setMpLobbyOpen(false);
            setShowStandingsModal(true);
          }}
          onClose={() => {
            setMpLobbyOpen(false);
            setMpInitialJoinCode(null);
            setMpInitialJoinSeat(undefined);
            setMpInitialJoinPlayerName(undefined);
            setMpDirectPresetMatch(null);
            if (!mpSession) {
              setActiveCupMatch(null);
            }
          }}
        />
        <ThemePickerModal
          open={themeModalOpen}
          lang={lang}
          feltTheme={feltTheme}
          cardBackTheme={cardBackTheme}
          coachMode={coachMode}
          onChangeFeltTheme={handleChangeFeltTheme}
          onChangeCardBackTheme={handleChangeCardBackTheme}
          onToggleCoachMode={handleToggleCoachMode}
          onOpenSupport={() => {
            soundFx.playTap();
            setSupportModalOpen(true);
          }}
          onClose={() => setThemeModalOpen(false)}
        />
        <SupportDevelopmentModal
          open={supportModalOpen}
          lang={lang}
          onClose={() => setSupportModalOpen(false)}
        />
      </div>
    );
  }

  /* ---------------- ACTIVE PLAY TABLE ---------------- */
  const team1Canastas = getTeamCanastaCounts(game.teamMelds[myTeamId]);
  const team2Canastas = getTeamCanastaCounts(game.teamMelds[oppTeamId]);
  const team1Threshold = getOpeningThreshold(game.teamScores[myTeamId]);
  const team2Threshold = getOpeningThreshold(game.teamScores[oppTeamId]);
  const topDiscard = game.discardPile[game.discardPile.length - 1];
  const currentPlayer = game.players[game.currentPlayerIndex];
  const team1SortedMelds = sortMeldsAscending(game.teamMelds[myTeamId]);
  const team2SortedMelds = sortMeldsAscending(game.teamMelds[oppTeamId]);
  const team1ReadyToGoOut = canTeamGoOut(game.teamMelds[myTeamId]);
  const team2ReadyToGoOut = canTeamGoOut(game.teamMelds[oppTeamId]);
  const personalDecksRemaining = totalPersonalDeckCount(game) > 0;
  const canDrawWithReshuffle = personalDecksRemaining || canReshuffleDiscardPile(game);
  const partnerPlayer = game.players[partnerSeatIndex];
  const leftOppPlayer = game.players[seatPerspective.leftOppSeatIndex];
  const rightOppPlayer = game.players[seatPerspective.rightOppSeatIndex];
  const humanAtLastFootCard =
    Boolean(isHumanTurn && game.turnPhase === 'PLAY' && humanPlayer?.inFoot && humanActiveCards.length === 1);
  const lastDiscardName = game.lastDiscardedBy ?? '—';
  const lastDiscardPlayer = game.players.find((pl) => pl.name === game.lastDiscardedBy);
  const lastDiscardNameColor = lastDiscardPlayer
    ? getPlayerNameColorClass(
        resolvePlayerGender(lastDiscardPlayer, customPlayers),
        lastDiscardPlayer.id === currentPlayer?.id
      )
    : 'text-amber-200';
  const nowPlayingName = currentPlayer?.name ?? '—';

  const selectedNaturalsForBtn = selectedCards.filter((c) => !isWildCard(c) && !isThreeCard(c));
  const canOpenImpureBuilderFromPair =
    isHumanTurn &&
    game.turnPhase === 'PLAY' &&
    humanHasOpened &&
    !selectedCards.some(isThreeCard) &&
    selectedNaturalsForBtn.length >= 2 &&
    humanWildCardsInHand.length > 0 &&
    Array.from(new Set(selectedNaturalsForBtn.map((c) => c.rank))).some(
      (r) => selectedNaturalsForBtn.filter((c) => c.rank === r).length >= 2
    );

  const canMeldNow =
    isHumanTurn &&
    game.turnPhase === 'PLAY' &&
    Boolean(meldAnalysis?.valid) &&
    (humanHasOpened || (meldAnalysis?.totalPoints ?? 0) >= team1Threshold);

  const partnerHasOpened = Boolean(partnerPlayer && hasPlayerOpened(game, partnerPlayer));
  const oppPlayersOpenedCount = [leftOppPlayer, rightOppPlayer].filter(
    (pl) => pl && hasPlayerOpened(game, pl)
  ).length;

  const actionLog = game.actionLog ?? [];
  const seenSet = new Set(seenActionIds);
  const unreadActions = actionLog.filter((ev) => !seenSet.has(ev.id));

  const openActionLog = () => {
    setSeenActionIds(actionLog.map((e) => e.id));
    setActionLogOpen(true);
  };

  const renderTeamMeldsBlock = (slot: TeamId, compactMode: boolean) => {
    const isMyBoard = slot === 'team1';
    const actualTeamId: TeamId = isMyBoard ? myTeamId : oppTeamId;
    const melds = isMyBoard ? team1SortedMelds : team2SortedMelds;
    const counts = isMyBoard ? team1Canastas : team2Canastas;
    const threshold = isMyBoard ? team1Threshold : team2Threshold;
    const readyToGoOut = isMyBoard ? team1ReadyToGoOut : team2ReadyToGoOut;
    const teamPlayers: [Player, Player] = isMyBoard
      ? [game.players[localSeatIndex], game.players[partnerSeatIndex]]
      : [leftOppPlayer, rightOppPlayer];
    const teamName = resolveTeamDisplayName(
      game?.teamNames?.[actualTeamId],
      teamPlayers[0],
      teamPlayers[1],
      isMyBoard ? t.yourMelds : t.oppMelds
    );

    return (
      <TeamBoardCard
        teamId={actualTeamId}
        isMyTeam={isMyBoard}
        localPlayerId={humanPlayer?.id}
        humanStandingsStore={humanStandingsStore}
        teamName={teamName}
        teamPlayers={teamPlayers}
        activePlayerId={game.players[game.currentPlayerIndex]?.id}
        game={game}
        customPlayers={customPlayers}
        melds={melds}
        counts={counts}
        teamOpened={isMyBoard ? humanHasOpened || partnerHasOpened : oppPlayersOpenedCount > 0}
        teamThreshold={threshold}
        readyToGoOut={readyToGoOut}
        humanHasOpened={humanHasOpened}
        isHumanTurn={isHumanTurn}
        selectedCards={selectedCards}
        activeHint={activeHint}
        onExtendMeld={handleExtendMeld}
        compactMode={compactMode}
        dealingRoundKey={roundDealWave?.key ?? null}
        recentMeldDeltas={
          botTurnHighlight?.teamId === actualTeamId
            ? botTurnHighlight.highlightedMeldDeltas
            : undefined
        }
        lang={lang}
        labels={{
          opened: t.opened,
          handLabel: t.handLabel,
          footLabel: t.footLabel,
          openPrefix: t.threshold,
        }}
      />
    );
  };

  return (
    <div
      data-felt-theme={feltTheme}
      data-layout-mode={layout.mode}
      className="h-[100dvh] felt-table flex flex-col overflow-hidden select-none relative"
      onClick={(e) => {
        if ((e.target as HTMLElement).classList.contains('felt-table') || e.target === e.currentTarget) {
          if (selectedIds.length > 0) setSelectedIds([]);
          if (reactionsPickerOpen) setReactionsPickerOpen(false);
        }
      }}
    >
      {showIntroSequence && (
        <IntroSequenceOverlay lang={lang} onComplete={handleCompleteIntro} />
      )}
      {/* Compact Sticky-Feel Top HUD (~52px, well within 15% mobile cap) */}
      <header className="shrink-0 bg-slate-950/85 backdrop-blur-md border-b border-white/10 px-2 sm:px-3 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2">
        <div className={`${isLandscapeTablet ? 'max-w-[1380px]' : 'max-w-5xl'} mx-auto flex items-center justify-between gap-1 sm:gap-2`}>
          <div className="flex items-center gap-1 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => handleSaveGame(false)}
              className={`min-h-[38px] px-1.5 sm:px-2.5 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all cursor-pointer border ${
                justSavedFlash
                  ? 'bg-emerald-500 text-slate-950 border-emerald-200 shadow-md shadow-emerald-500/30'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-400/35'
              }`}
              aria-label={fr ? 'Sauvegarder la partie' : 'Save Game'}
              title={fr ? 'Sauvegarder la partie' : 'Save Game'}
            >
              {justSavedFlash ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span className="text-[9px] sm:text-xs font-extrabold leading-none">
                {justSavedFlash ? t.savedBtn : t.saveBtn}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setQuitConfirmOpen(true)}
              className="min-h-[38px] px-1.5 sm:px-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all cursor-pointer"
              aria-label={t.quitBtn}
              title={t.quitBtn}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="text-[9px] sm:text-xs font-extrabold leading-none">
                {t.quitBtn}
              </span>
            </button>
            <div className="text-[11px] sm:text-xs font-mono-num leading-tight pl-0.5 sm:pl-1 shrink-0">
              <div className="font-bold text-amber-300 whitespace-nowrap flex items-center gap-1.5">
                <span className="sm:hidden">R{game.roundNumber}/{game.maxRounds}</span>
                <span className="hidden sm:inline">
                  {t.roundLabel} {game.roundNumber}/{game.maxRounds}
                </span>
                {mpSession && (
                  <button
                    type="button"
                    data-testid="mp-sync-badge"
                    onClick={() => setMpSyncModalOpen(true)}
                    title={
                      mpSyncError
                        ? mpSyncError
                        : fr
                          ? `Table synchronisée ${mpSession.roomCode} — toucher pour vérifier ou forcer la reconnexion`
                          : `Synced table ${mpSession.roomCode} — tap to verify sync or force rejoin`
                    }
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-black tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      mpSyncError
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200 animate-pulse'
                        : 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        mpSyncError ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                    />
                    <span>{mpSession.roomCode}</span>
                  </button>
                )}
                {activeCupMatch && (
                  <span
                    title={`${activeCupMatch.leagueName} · ${activeCupMatch.label}`}
                    className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-400/50 text-amber-200 text-[10px] font-black tracking-wider flex items-center gap-1"
                  >
                    <Trophy className="w-2.5 h-2.5 text-amber-300" />
                    <span>{fr ? 'COUPE' : 'CUP'}</span>
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-400 hidden md:block">
                {activeCupMatch
                  ? `${activeCupMatch.leagueName} · ${activeCupMatch.label}`
                  : mpRoom?.tournamentName
                    ? mpRoom.tournamentName
                    : t.targetLabel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <select
              value={lang}
              onChange={(e) => {
                const v = e.target.value;
                if (isSupportedLanguage(v)) setLang(v);
              }}
              aria-label="Language"
              className="min-h-[38px] px-1.5 sm:px-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/15 text-[11px] sm:text-xs font-extrabold text-white cursor-pointer focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-slate-900 text-white">
                  {opt.shortLabel}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={toggleMute}
              className="min-h-[38px] min-w-[34px] sm:min-w-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 cursor-pointer"
              aria-label="Sound"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                setThemeModalOpen(true);
              }}
              className="min-h-[38px] min-w-[34px] sm:min-w-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/15 text-amber-300 cursor-pointer"
              aria-label={fr ? 'Thème de table et Coach' : 'Table Theme & Coach'}
              title={fr ? 'Style de table & Coach' : 'Table Style & Coach'}
            >
              <Palette className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="min-h-[38px] min-w-[34px] sm:min-w-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/15 text-amber-300 cursor-pointer"
              aria-label={t.rulesBtn}
            >
              <BookOpen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowStandingsModal(true)}
              className="min-h-[38px] px-2.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="Human vs AI Standings"
              aria-label={fr ? 'Classements' : 'Standings'}
            >
              <Trophy className="w-4 h-4" />
              <span className="hidden sm:inline">{fr ? 'Ligues' : 'Standings'}</span>
            </button>
            {canAccessAdmin && (
              <button
                type="button"
                onClick={() => setShowAdminModal(true)}
                className="min-h-[38px] min-w-[34px] sm:px-2.5 rounded-xl bg-sky-400/20 hover:bg-sky-400/30 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                title="Admin · AI Bot Training"
                aria-label="Admin"
              >
                <Shield className="w-4 h-4 text-sky-300" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Playable Arena — Side-by-Side Two-Zone Layout on iPad Landscape | Vertical Stack on iPhone */}
      <main className={`flex-1 min-h-0 flex flex-col overflow-hidden ${isLandscapeTablet ? 'px-4 py-2' : 'px-2.5 sm:px-3 py-1.5 sm:py-2'}`}>
        <div
          className={`w-full mx-auto flex-1 min-h-0 flex ${
            isLandscapeTablet
              ? 'max-w-[1380px] flex-row gap-3'
              : 'max-w-6xl flex-col gap-1.5 sm:gap-2'
          }`}
        >
          {/* Unified Two-Team Arena: Left = Your Team (Human + Bot) & Canastas | Right = Bot Team (2 Bots) & Canastas */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-1.5">
            {/* Compact Arena Toolbar: Team View Switcher + Quick Table Overview Toggle */}
            <div className="shrink-0 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 p-0.5 bg-slate-900/90 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setMeldTab('both')}
                  aria-pressed={meldTab === 'both'}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                    meldTab === 'both'
                      ? 'bg-emerald-400 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t.bothMelds}
                </button>
                <button
                  type="button"
                  onClick={() => setMeldTab('team1')}
                  aria-pressed={meldTab === 'team1'}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                    meldTab === 'team1'
                      ? 'bg-orange-300 text-slate-950 shadow-sm'
                      : 'text-orange-200/80 hover:text-orange-100'
                  }`}
                >
                  {t.yourMelds} ({team1SortedMelds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMeldTab('team2')}
                  aria-pressed={meldTab === 'team2'}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                    meldTab === 'team2'
                      ? 'bg-purple-300 text-slate-950 shadow-sm'
                      : 'text-purple-200/80 hover:text-purple-100'
                  }`}
                >
                  {t.oppMelds} ({team2SortedMelds.length})
                </button>
              </div>

              {game.status !== 'ROUND_SUMMARY' && game.status !== 'GAME_OVER' && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTableViewOpen((v) => !v)}
                    className={`min-h-[32px] px-2.5 rounded-xl flex items-center gap-1.5 text-[11px] font-extrabold shadow-sm transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                      tableViewOpen
                        ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-300'
                        : 'bg-emerald-600/90 hover:bg-emerald-500 text-white border border-emerald-400/50'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t.tableBtn} {tableViewOpen ? '▼' : '▲'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Linked Side-by-Side Team Boxes (Left: Human + Bot, Right: 2 Bots) or Single-Team Zoom */}
            {meldTab === 'both' ? (
              <div className="flex-1 min-h-0 grid grid-cols-2 gap-1.5 sm:gap-2.5">
                {renderTeamMeldsBlock('team1', true)}
                {renderTeamMeldsBlock('team2', true)}
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col">
                {meldTab === 'team1'
                  ? renderTeamMeldsBlock('team1', false)
                  : renderTeamMeldsBlock('team2', false)}
              </div>
            )}
          </div>

          {/* Unified Game Activity & Discard Panel — Flowing 3-4 Line Message Feed + Up/Down Arrows */}
          {game.status !== 'ROUND_SUMMARY' && game.status !== 'GAME_OVER' && (() => {
            const latestAction = actionLog.length > 0 ? actionLog[0] : null;
            const latestActionText = latestAction
              ? (fr ? latestAction.textFr : latestAction.textEn)
              : '';
            const lastPlayText = (fr ? game.lastActionTextFr : game.lastActionText) || '';
            const latestTeamId = latestAction?.teamId;
            const latestDotClass =
              latestTeamId === 'team1'
                ? 'bg-orange-400'
                : latestTeamId === 'team2'
                  ? 'bg-purple-400'
                  : latestAction
                    ? 'bg-amber-400'
                    : 'bg-emerald-400';

            // Single unified chronological feed: latest play-by-play + notification events flowing together
            const normalizedLastPlay = lastPlayText.trim().toLowerCase();
            const feedItems: Array<{
              id: string;
              text: string;
              dotClass: string;
              textClass: string;
            }> = [];
            if (lastPlayText.trim()) {
              feedItems.push({
                id: 'latest-play',
                text: lastPlayText.trim(),
                dotClass: 'bg-emerald-400',
                textClass: 'text-slate-100 font-semibold',
              });
            }
            for (let i = 0; i < actionLog.length; i++) {
              const ev = actionLog[i];
              const evText = (fr ? ev.textFr : ev.textEn || '').trim();
              if (!evText) continue;
              if (i === 0 && evText.toLowerCase() === normalizedLastPlay) continue;
              const evDot =
                ev.teamId === 'team1'
                  ? 'bg-orange-400'
                  : ev.teamId === 'team2'
                    ? 'bg-purple-400'
                    : 'bg-amber-400';
              const evTextClass =
                ev.teamId === 'team1'
                  ? 'text-orange-200 font-semibold'
                  : ev.teamId === 'team2'
                    ? 'text-purple-200 font-semibold'
                    : 'text-amber-200 font-semibold';
              feedItems.push({
                id: ev.id || `ev-${i}`,
                text: evText,
                dotClass: evDot,
                textClass: evTextClass,
              });
            }

            if (isLandscapeTablet) {
              return (
                <aside
                  data-testid="tablet-landscape-side-rail"
                  className="w-[268px] xl:w-[296px] shrink-0 min-h-0 flex flex-col gap-2"
                >
                  {/* Turn Guidance & Foot Canasta Goal */}
                  <div
                    data-testid="human-turn-status-bar"
                    className={`shrink-0 rounded-xl border px-3 py-2 flex flex-col gap-1 text-xs transition-colors shadow-md ${
                      feedbackMsg
                        ? 'bg-amber-500/20 border-amber-400/55 text-amber-200'
                        : isHumanTurn
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                          : 'bg-slate-950/85 border-white/15 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-extrabold leading-snug">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          feedbackMsg
                            ? 'bg-amber-400'
                            : isHumanTurn
                              ? 'bg-emerald-400 animate-pulse'
                              : 'bg-slate-400'
                        }`}
                      />
                      {feedbackMsg ? (
                        <span className="text-amber-200">{feedbackMsg}</span>
                      ) : isHumanTurn ? (
                        <span className="text-emerald-200">
                          {game.turnPhase === 'DRAW' ? t.yourTurnDraw : t.yourTurnPlay}
                        </span>
                      ) : (
                        <span className="truncate">
                          <span className="text-emerald-400">{currentPlayer?.name}</span>{' '}
                          <span className="text-slate-300">
                            {botPaused ? t.pausedTag : t.waitingFor}
                          </span>
                        </span>
                      )}
                    </div>
                    {humanPlayer?.inFoot && (
                      <div
                        className={`text-[11px] font-mono-num font-extrabold leading-tight pl-4 ${
                          team1ReadyToGoOut ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {team1ReadyToGoOut ? t.readyToGoOut : t.needCanastas}
                      </div>
                    )}
                  </div>

                  {/* Discard Pile & Pause/Resume Card */}
                  <div className="shrink-0 rounded-xl bg-slate-950/82 border border-white/15 p-2.5 flex items-center justify-between gap-2.5 shadow-md">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {t.discard} ({game.discardPile.length})
                      </div>
                      <div
                        data-testid="discard-last-player"
                        className={`text-xs font-extrabold truncate ${lastDiscardNameColor}`}
                      >
                        {lastDiscardName}
                      </div>
                      {!personalDecksRemaining && isHumanTurn && game.turnPhase === 'DRAW' && pickupCheck.allowed ? (
                        <div className="text-[10px] font-bold text-amber-300 leading-tight">
                          {fr ? 'Toucher pour ramasser' : 'Tap card to pick up'}
                        </div>
                      ) : !personalDecksRemaining && game.pileBlocked ? (
                        <div className="text-[10px] font-bold text-rose-300 leading-tight">
                          {fr ? 'Pile bloquée' : 'Pile blocked'}
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-400 leading-tight truncate">
                          {t.nowPlaying}: <span className="text-emerald-300 font-bold">{nowPlayingName}</span>
                        </div>
                      )}
                      <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                        <div
                          role="group"
                          data-testid="bot-speed-toggle"
                          aria-label={fr ? 'Vitesse des bots' : 'Bot speed'}
                          className="inline-flex items-center p-0.5 rounded-lg bg-slate-900 border border-white/10"
                        >
                          {BOT_SPEED_MODES.map((mode) => {
                            const active = botSpeed === mode;
                            return (
                              <button
                                key={mode}
                                type="button"
                                data-testid={`bot-speed-${mode}`}
                                aria-pressed={active}
                                onClick={() => handleChangeBotSpeed(mode)}
                                className={`min-h-[26px] px-2 rounded-md text-[10px] font-extrabold cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-amber-400 text-slate-950 shadow-xs'
                                    : 'text-slate-300 hover:text-white'
                                }`}
                              >
                                {getBotSpeedLabel(mode, lang)}
                              </button>
                            );
                          })}
                        </div>
                        {!isHumanTurn && (
                          <button
                            type="button"
                            onClick={() => setBotPaused((v) => !v)}
                            className={`min-h-[28px] px-2 rounded-lg text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-all ${
                              botPaused
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10'
                            }`}
                          >
                            {botPaused ? <Play className="w-3 h-3 fill-current" /> : <Pause className="w-3 h-3" />}
                            <span>{botPaused ? t.resumeBtn : t.pauseBtn}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {(() => {
                      const isRecentBotDiscard = Boolean(
                        topDiscard && botTurnHighlight?.highlightedDiscardCardId === topDiscard.id
                      );
                      return (
                        <button
                          type="button"
                          onClick={handleTakePile}
                          data-testid="discard-pile-btn"
                          data-bot-discard-highlight={isRecentBotDiscard ? 'true' : 'false'}
                          aria-label={`${t.discard} (${game.discardPile.length}) · ${lastDiscardName}`}
                          title={`${t.discard} (${game.discardPile.length}) · ${t.lastDiscardedBy} ${lastDiscardName}`}
                          className={`flex flex-col items-center justify-center p-1.5 rounded-xl border transition-all shrink-0 ${
                            isRecentBotDiscard
                              ? 'animate-bot-discard-flash bg-amber-500/20 border-amber-400 ring-2 ring-amber-400/90 cursor-pointer'
                              : !personalDecksRemaining && isHumanTurn && game.turnPhase === 'DRAW' && pickupCheck.allowed
                                ? 'bg-amber-900/60 border-amber-400 ring-2 ring-amber-400/50 active:scale-95 cursor-pointer'
                                : !personalDecksRemaining && game.pileBlocked
                                  ? 'bg-rose-950/50 border-rose-400/50 cursor-pointer'
                                  : 'bg-slate-900/80 border-white/15 cursor-pointer hover:border-white/30'
                          }`}
                        >
                          {topDiscard ? (
                            <PlayingCard
                              key={isRecentBotDiscard ? `${topDiscard.id}-${botTurnHighlight?.key}` : topDiscard.id}
                              card={topDiscard}
                              size="md"
                              dealDelayMs={roundDealWave ? 140 : undefined}
                              dealVariant="discard"
                            />
                          ) : (
                            <div className="w-10 h-14 rounded-lg border border-dashed border-slate-600 flex items-center justify-center text-xs text-slate-500">
                              —
                            </div>
                          )}
                        </button>
                      );
                    })()}
                  </div>

                  {/* Live Scrollable Table Activity Feed */}
                  <div
                    className="flex-1 min-h-0 rounded-xl bg-slate-950/82 border border-white/15 overflow-hidden flex flex-col shadow-md"
                    data-testid="game-activity-panel"
                  >
                    <div className="shrink-0 px-2.5 py-1.5 bg-slate-900/85 border-b border-white/10 flex items-center justify-between gap-2 text-[11px] font-bold text-slate-200">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${latestDotClass} ${latestAction ? 'animate-pulse' : ''}`} />
                        <span>{fr ? 'Activité de la table' : 'Table Activity'}</span>
                      </span>
                      {actionLog.length > 0 && (
                        <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                          {actionLog.length}
                        </span>
                      )}
                    </div>
                    <div
                      data-testid="game-activity-feed"
                      className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 space-y-1.5"
                    >
                      {feedItems.map((item) => (
                        <div
                          key={item.id}
                          className={`flex items-start gap-1.5 text-[11.5px] leading-[1.35] ${item.textClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full mt-[5px] shrink-0 ${item.dotClass}`} />
                          <span className="min-w-0 flex-1 break-words">{item.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </aside>
              );
            }

            if (statusStripCollapsed) {
              return (
                <div className="shrink-0 flex items-center gap-1.5" data-testid="game-activity-collapsed">
                  <button
                    type="button"
                    onClick={() => setStatusStripCollapsed(false)}
                    aria-expanded={false}
                    aria-label={fr ? 'Afficher activité du jeu' : 'Raise game activity panel'}
                    data-testid="game-activity-show-btn"
                    className="flex-1 min-w-0 flex items-center justify-between gap-2 py-1 px-2.5 rounded-xl border bg-slate-900/95 hover:bg-slate-800 border-emerald-400/40 text-slate-100 text-[11px] font-bold transition-all cursor-pointer active:scale-[0.99]"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${latestDotClass}`} />
                      <span className="truncate text-slate-200">
                        {latestActionText || lastPlayText || `${t.nowPlaying}: ${nowPlayingName}`}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 shrink-0 font-mono-num text-[10px]">
                      {topDiscard && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md border ${
                            !personalDecksRemaining && isHumanTurn && game.turnPhase === 'DRAW' && pickupCheck.allowed
                              ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                              : 'bg-slate-800/90 border-white/10 text-amber-300'
                          }`}
                        >
                          {formatCardShort(topDiscard)}
                        </span>
                      )}
                      <span className="w-6 h-5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center">
                        <ChevronUp className="w-3.5 h-3.5" />
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="bot-speed-cycle-btn"
                    onClick={() => handleChangeBotSpeed(cycleBotSpeed(botSpeed))}
                    title={fr ? 'Changer la vitesse des bots' : 'Switch bot speed'}
                    aria-label={`${fr ? 'Vitesse des bots' : 'Bot speed'}: ${getBotSpeedLabel(botSpeed, lang)}`}
                    className="min-h-[28px] px-2 rounded-xl bg-slate-900/95 hover:bg-slate-800 border border-amber-400/40 text-amber-300 text-[10px] font-extrabold shrink-0 cursor-pointer transition-colors"
                  >
                    {getBotSpeedShortLabel(botSpeed, lang)}
                  </button>

                  {!isHumanTurn && (
                    <button
                      type="button"
                      onClick={() => setBotPaused((v) => !v)}
                      className={`min-h-[28px] px-2 rounded-xl text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer transition-all ${
                        botPaused
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10'
                      }`}
                      aria-label={botPaused ? t.resumeBtn : t.pauseBtn}
                    >
                      {botPaused ? <Play className="w-3 h-3 fill-current" /> : <Pause className="w-3 h-3" />}
                    </button>
                  )}
                </div>
              );
            }

            return (
              <div
                className="shrink-0 rounded-xl bg-slate-950/82 border border-white/15 overflow-hidden text-xs shadow-md"
                data-testid="game-activity-panel"
              >
                {/* Compact Header: Current Turn Context + Up/Down Arrow Controls */}
                <div className="px-2.5 py-1 bg-slate-900/80 border-b border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1 text-[10.5px] sm:text-[11px] text-slate-300 truncate">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${latestDotClass} ${latestAction ? 'animate-pulse' : ''}`} />
                    <span className="truncate">
                      {t.nowPlaying}: <strong className="text-emerald-300">{nowPlayingName}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <div
                      role="group"
                      data-testid="bot-speed-toggle"
                      aria-label={fr ? 'Vitesse des bots' : 'Bot speed'}
                      className="inline-flex items-center p-[2px] rounded-md bg-slate-950/90 border border-white/15"
                    >
                      {BOT_SPEED_MODES.map((mode) => {
                        const active = botSpeed === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            data-testid={`bot-speed-${mode}`}
                            aria-pressed={active}
                            onClick={() => handleChangeBotSpeed(mode)}
                            title={`${fr ? 'Vitesse' : 'Speed'}: ${getBotSpeedLabel(mode, lang)}`}
                            className={`h-[20px] px-1.5 rounded text-[9.5px] font-extrabold leading-none cursor-pointer transition-colors ${
                              active
                                ? 'bg-amber-400 text-slate-950 shadow-xs'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            <span className="sm:hidden">{getBotSpeedShortLabel(mode, lang)}</span>
                            <span className="hidden sm:inline">{getBotSpeedLabel(mode, lang)}</span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => setNotificationExpanded(true)}
                      disabled={notificationExpanded}
                      aria-expanded={notificationExpanded}
                      aria-label={fr ? 'Agrandir pour voir plus d’infos' : 'Expand for more game info'}
                      title={fr ? 'Agrandir' : 'Expand'}
                      data-testid="game-activity-expand-btn"
                      className={`min-w-[26px] h-[22px] px-1.5 rounded-md font-extrabold text-[10px] flex items-center justify-center gap-0.5 transition-colors border ${
                        notificationExpanded
                          ? 'bg-sky-400/20 text-sky-300/45 border-sky-400/20 cursor-default'
                          : 'bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 border-sky-400/45 cursor-pointer'
                      }`}
                    >
                      {!notificationExpanded && actionLog.length > 0 && (
                        <span className="font-mono-num text-[9.5px] leading-none">{actionLog.length}</span>
                      )}
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (notificationExpanded) {
                          setNotificationExpanded(false);
                        } else {
                          setStatusStripCollapsed(true);
                        }
                      }}
                      aria-label={
                        notificationExpanded
                          ? fr
                            ? 'Réduire l’historique'
                            : 'Collapse expanded info'
                          : fr
                            ? 'Baisser le panneau'
                            : 'Lower panel for more space'
                      }
                      title={notificationExpanded ? (fr ? 'Réduire' : 'Compact') : fr ? 'Baisser' : 'Lower'}
                      data-testid="game-activity-lower-btn"
                      className="min-w-[26px] h-[22px] px-1 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-white/15 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Single Flowing Message Stream (3-4 Lines Compact, Taller When Expanded) + Discard Card */}
                <div className="px-2.5 py-1.5 flex items-start justify-between gap-2">
                  <div
                    data-testid="game-activity-feed"
                    className={`min-w-0 flex-1 overflow-y-auto pr-1 space-y-1 transition-all ${
                      notificationExpanded ? 'max-h-[164px] min-h-[108px]' : 'h-[68px] sm:h-[72px]'
                    }`}
                  >
                    {feedItems.map((item) => (
                      <div
                        key={item.id}
                        className={`flex items-start gap-1.5 text-[11px] sm:text-xs leading-[1.3] ${item.textClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full mt-[5px] shrink-0 ${item.dotClass}`} />
                        <span className="min-w-0 flex-1 break-words">{item.text}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isHumanTurn && (
                      <button
                        type="button"
                        onClick={() => setBotPaused((v) => !v)}
                        className={`min-h-[32px] px-2 rounded-lg text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer transition-all ${
                          botPaused
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10'
                        }`}
                      >
                        {botPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
                        <span className="hidden sm:inline">{botPaused ? t.resumeBtn : t.pauseBtn}</span>
                      </button>
                    )}

                    {/* Clean Discard Pile Card with Last Discarder Name Underneath */}
                    {(() => {
                      const isRecentBotDiscard = Boolean(
                        topDiscard && botTurnHighlight?.highlightedDiscardCardId === topDiscard.id
                      );
                      return (
                        <button
                          type="button"
                          onClick={handleTakePile}
                          data-testid="discard-pile-btn"
                          data-bot-discard-highlight={isRecentBotDiscard ? 'true' : 'false'}
                          aria-label={`${t.discard} (${game.discardPile.length}) · ${lastDiscardName}`}
                          title={`${t.discard} (${game.discardPile.length}) · ${t.lastDiscardedBy} ${lastDiscardName}`}
                          className={`flex flex-col items-center gap-0.5 px-1.5 py-1 rounded-xl border transition-all shrink-0 ${
                            isRecentBotDiscard
                              ? 'animate-bot-discard-flash bg-amber-500/20 border-amber-400 ring-2 ring-amber-400/90 cursor-pointer'
                              : !personalDecksRemaining && isHumanTurn && game.turnPhase === 'DRAW' && pickupCheck.allowed
                                ? 'bg-amber-900/60 border-amber-400 ring-2 ring-amber-400/50 active:scale-95 cursor-pointer'
                                : !personalDecksRemaining && game.pileBlocked
                                  ? 'bg-rose-950/50 border-rose-400/50 cursor-pointer'
                                  : 'bg-slate-900/75 border-white/10 cursor-pointer hover:border-white/25'
                          }`}
                        >
                          {topDiscard ? (
                            <PlayingCard
                              key={isRecentBotDiscard ? `${topDiscard.id}-${botTurnHighlight?.key}` : topDiscard.id}
                              card={topDiscard}
                              size="sm"
                              dealDelayMs={roundDealWave ? 140 : undefined}
                              dealVariant="discard"
                            />
                          ) : (
                            <div className="w-8 h-11 rounded-lg border border-dashed border-slate-600 flex items-center justify-center text-[10px] text-slate-500">
                              —
                            </div>
                          )}
                          <span
                            data-testid="discard-last-player"
                            className={`text-[9.5px] font-extrabold leading-tight truncate max-w-[54px] text-center ${lastDiscardNameColor}`}
                          >
                            {lastDiscardName}
                          </span>
                        </button>
                      );
                    })()}
                  </div>
                </div>
              </div>
            );
          })()}

        </div>
      </main>

      {/* Bottom Natural Thumb Zone: Post-Round Review Banner OR Always-Visible Hand + Dynamic Right Slot */}
      <section
        data-testid="player-hand-section"
        className="relative z-20 shrink-0 bg-slate-950/92 backdrop-blur-md border-t border-white/15 px-2.5 sm:px-3 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]"
      >
        {/* Unified Gameplay Messages Stack — Anchored Directly Above the Player's Hand */}
        <div
          data-testid="gameplay-messages-above-hand"
          className="pointer-events-none absolute inset-x-0 bottom-[calc(100%+0.5rem)] z-40 flex flex-col items-center gap-2 px-3"
        >
          <OfflineBadge lang={lang} inline />

          {activeReactionToast && (
            <TableReactionToast
              senderName={activeReactionToast.senderName}
              targetName={activeReactionToast.targetName}
              reactionKey={activeReactionToast.reactionKey}
              cardRank={activeReactionToast.cardRank}
              detailEn={activeReactionToast.detailEn}
              detailFr={activeReactionToast.detailFr}
              lang={lang}
              placement="above-hand"
            />
          )}

          {/* Prominent Rule Violation Alert (e.g., Wild on Pure Canasta / Completed Canasta / Last-Card Discard) */}
          {ruleAlert && (
            <div
              data-testid="gameplay-rule-alert"
              className="pointer-events-auto w-full max-w-md rounded-2xl bg-rose-950/95 border-2 border-rose-400 shadow-2xl p-3.5 flex items-start justify-between gap-3 text-white backdrop-blur-md"
              role="alert"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-rose-300">
                    {ruleAlert.title}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-white mt-0.5 leading-snug">
                    {ruleAlert.message}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRuleAlert(null)}
                className="min-h-[36px] px-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-extrabold text-xs cursor-pointer shrink-0"
              >
                OK
              </button>
            </div>
          )}

          {/* Waiting for Human Partner's Go-Out Response (Multiplayer) */}
          {mpRoom?.pendingGoOutRequest &&
            mpRoom.pendingGoOutRequest.requesterSeatIndex === localSeatIndex && (
              <div
                data-testid="waiting-partner-goout-notice"
                className="pointer-events-auto w-full max-w-sm rounded-2xl bg-slate-900/95 border-2 border-amber-400 p-3.5 text-center space-y-1.5 shadow-2xl backdrop-blur-md"
                role="status"
              >
                <div className="text-xs font-extrabold uppercase tracking-wide text-amber-300">
                  {fr ? 'En attente du partenaire' : 'Waiting for Partner'}
                </div>
                <p className="text-xs sm:text-sm font-bold text-white">
                  {fr
                    ? `Demande envoyée à ${partnerPlayer?.name ?? 'votre partenaire'} pour terminer la manche...`
                    : `Asked ${partnerPlayer?.name ?? 'your partner'} if you may finish the round...`}
                </p>
              </div>
            )}

          {/* Foot Pickup Popup Alert for Any Player (with "Pas de classe!" prompt for opposing team on direct play) */}
          {footPopup && (() => {
            const showPasDeClassePrompt = footPopup.canContinue && footPopup.teamId !== myTeamId;
            return (
              <div
                data-testid="foot-pickup-banner"
                className={`pointer-events-auto w-full max-w-md rounded-2xl bg-slate-900/95 border-2 shadow-2xl p-3.5 text-slate-100 space-y-3 backdrop-blur-md ${
                  showPasDeClassePrompt ? 'border-rose-400' : 'border-amber-400'
                }`}
                role="status"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar player={footPopup.player} size="sm" active />
                    <div className="min-w-0">
                      <div
                        className={`text-[11px] font-extrabold uppercase tracking-wide ${
                          showPasDeClassePrompt ? 'text-rose-300' : 'text-amber-300'
                        }`}
                      >
                        {fr ? 'Pied de 11 cartes ramassé !' : '11-Card Foot Picked Up!'}
                      </div>
                      <div className="text-sm font-bold text-white leading-snug">
                        <span
                          className={getPlayerNameColorClass(
                            resolvePlayerGender(footPopup.player, customPlayers),
                            footPopup.player.id === currentPlayer?.id
                          )}
                        >
                          {footPopup.playerName}
                        </span>{' '}
                        {footPopup.canContinue
                          ? fr
                            ? 'continue à jouer tout de suite !'
                            : 'continues playing right away!'
                          : fr
                            ? 'jouera son Pied au prochain tour.'
                            : `will play ${getPronouns(resolvePlayerGender(footPopup.player)).pos} Foot next turn.`}
                      </div>
                    </div>
                  </div>
                  {!showPasDeClassePrompt && (
                    <button
                      type="button"
                      onClick={() => setFootPopup(null)}
                      className="min-h-[36px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer shrink-0"
                    >
                      OK
                    </button>
                  )}
                </div>

                {showPasDeClassePrompt && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        handleSendTableReaction('pas_de_classe', footPopup.playerName, null, true);
                        if (footPopupTimerRef.current) window.clearTimeout(footPopupTimerRef.current);
                        setFootPopup(null);
                      }}
                      className="flex-1 min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer transition-all"
                    >
                      <span className="text-base leading-none" aria-hidden="true">😤</span>
                      <span>{fr ? 'Pas de classe !' : 'Pas de classe!'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (footPopupTimerRef.current) window.clearTimeout(footPopupTimerRef.current);
                        setFootPopup(null);
                      }}
                      className="min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-slate-200 font-bold text-xs cursor-pointer shrink-0"
                    >
                      OK
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Discard Pile Reshuffled & Equally Distributed Announcement Banner */}
          {reshufflePopup && (() => {
            const perPlayerEn =
              reshufflePopup.minPerPlayer === reshufflePopup.maxPerPlayer
                ? `${reshufflePopup.minPerPlayer} cards per player`
                : `${reshufflePopup.minPerPlayer}–${reshufflePopup.maxPerPlayer} cards per player`;
            const perPlayerFr =
              reshufflePopup.minPerPlayer === reshufflePopup.maxPerPlayer
                ? `${reshufflePopup.minPerPlayer} cartes par joueur`
                : `${reshufflePopup.minPerPlayer} à ${reshufflePopup.maxPerPlayer} cartes par joueur`;
            return (
              <div
                data-testid="deck-reshuffle-banner"
                className="pointer-events-auto w-full max-w-md rounded-2xl bg-slate-900/95 border-2 border-emerald-400 shadow-2xl p-3.5 text-slate-100 space-y-2.5 backdrop-blur-md"
                role="alertdialog"
                aria-label={fr ? 'Défausse remélangée' : 'Discard Pile Reshuffled'}
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center shrink-0">
                    <Shuffle className="w-5 h-5 text-emerald-300" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-300">
                      {fr ? 'Défausse remélangée' : 'Discard Pile Reshuffled'}
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-white leading-snug">
                      {fr
                        ? `Tous les paquets personnels étaient vides. La défausse (${reshufflePopup.cardsReshuffled} cartes) a été remélangée et distribuée également dans le paquet de chaque joueur (${perPlayerFr}).`
                        : `All 4 personal decks ran empty. The discard pile (${reshufflePopup.cardsReshuffled} cards) was reshuffled and equally placed into each player's personal deck (${perPlayerEn}).`}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {game.players.map((pl, idx) => (
                    <div
                      key={pl.id}
                      className="rounded-lg bg-slate-950/80 border border-white/10 px-2 py-1 text-center"
                    >
                      <div className="text-[10px] font-bold text-slate-300 truncate">{pl.name}</div>
                      <div className="text-xs font-extrabold font-mono-num text-emerald-300">
                        +{reshufflePopup.perPlayerCounts[idx] ?? 0}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    data-testid="deck-reshuffle-ok-btn"
                    onClick={() => setReshufflePopup(null)}
                    className="min-h-[38px] px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.98] text-slate-950 font-extrabold text-sm cursor-pointer transition-all"
                  >
                    OK
                  </button>
                </div>
              </div>
            );
          })()}
        </div>

        {game.status === 'ROUND_SUMMARY' || game.status === 'GAME_OVER' ? (
          (() => {
            const lastRecord =
              game.roundHistory.length > 0
                ? game.roundHistory[game.roundHistory.length - 1]
                : null;
            const finisherPlayer =
              lastRecord && lastRecord.wentOutPlayerName !== '—'
                ? game.players.find((pl) => pl.name === lastRecord.wentOutPlayerName)
                : undefined;
            const finisherTeamId = lastRecord?.wentOutTeamId ?? finisherPlayer?.teamId ?? null;
            const finishMessage = fr
              ? lastRecord?.finishSummaryFr || game.lastActionTextFr
              : lastRecord?.finishSummaryEn || game.lastActionText;
            const cardAccentClass =
              finisherTeamId === 'team1'
                ? 'bg-orange-950/70 border-orange-400/70'
                : finisherTeamId === 'team2'
                  ? 'bg-purple-950/70 border-purple-400/70'
                  : 'bg-amber-950/65 border-amber-400/60';
            const teamPillClass =
              finisherTeamId === 'team1'
                ? 'bg-orange-300 text-orange-950'
                : finisherTeamId === 'team2'
                  ? 'bg-purple-300 text-purple-950'
                  : 'bg-amber-300 text-amber-950';
            const teamPillLabel =
              finisherTeamId === 'team1'
                ? resolveTeamDisplayName(
                    game.teamNames?.team1,
                    game.players[0],
                    game.players[2],
                    t.youTeam
                  )
                : finisherTeamId === 'team2'
                  ? resolveTeamDisplayName(
                      game.teamNames?.team2,
                      game.players[1],
                      game.players[3],
                      t.oppTeam
                    )
                  : fr
                    ? 'Paquets épuisés'
                    : 'Decks Exhausted';

            const bannerScores = lastRecord
              ? buildRoundBannerScores({
                  roundRecord: lastRecord,
                  teamScores: game.teamScores,
                  myTeamId,
                  youLabel: resolveTeamDisplayName(
                    game.teamNames?.[myTeamId],
                    humanPlayer,
                    partnerPlayer,
                    t.youTeam
                  ),
                  oppLabel: resolveTeamDisplayName(
                    game.teamNames?.[oppTeamId],
                    leftOppPlayer,
                    rightOppPlayer,
                    t.oppTeam
                  ),
                })
              : null;

            return (
              <div
                key={`round-score-banner-${game.roundNumber}-${game.status}`}
                data-testid="round-score-banner"
                className={`animate-round-banner-slide-in max-w-6xl mx-auto rounded-2xl border-2 p-3 space-y-2.5 shadow-xl ${cardAccentClass}`}
              >
                <div
                  className="animate-round-banner-item flex items-start justify-between gap-2"
                  style={{ animationDelay: `${computeBannerItemDelayMs(0)}ms` }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {finisherPlayer ? (
                      <PlayerAvatar player={finisherPlayer} size="sm" active />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-amber-400/20 border border-amber-300/60 flex items-center justify-center shrink-0">
                        <Trophy className="w-4 h-4 text-amber-300" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-sm sm:text-base font-extrabold text-white leading-tight">
                          {game.status === 'GAME_OVER'
                            ? fr
                              ? `Partie terminée · Manche ${game.roundNumber}`
                              : `Match Finished · Round ${game.roundNumber}`
                            : fr
                              ? `Manche ${game.roundNumber} terminée`
                              : `Round ${game.roundNumber} Finished`}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold leading-none ${teamPillClass}`}
                        >
                          {teamPillLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-100 leading-snug mt-0.5">
                        {finishMessage}
                      </p>
                    </div>
                  </div>
                </div>

                {bannerScores && (
                  <div
                    data-testid="round-score-banner-scores"
                    className="animate-round-banner-item grid grid-cols-2 gap-2"
                    style={{ animationDelay: `${computeBannerItemDelayMs(1)}ms` }}
                  >
                    <div
                      className={`rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                        bannerScores.roundWinner === 'you'
                          ? 'bg-emerald-950/65 border-emerald-400/55'
                          : 'bg-slate-950/60 border-white/15'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-sky-300 truncate">
                          {bannerScores.youLabel}
                        </div>
                        <div className="text-[10px] font-mono-num text-slate-300">
                          {fr ? 'Total' : 'Total'}: {bannerScores.youTotal.toLocaleString()}
                        </div>
                      </div>
                      <span
                        className={`font-mono-num text-sm sm:text-base font-black shrink-0 ${
                          bannerScores.youRoundDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {formatSignedRoundPoints(bannerScores.youRoundDelta)}
                      </span>
                    </div>
                    <div
                      className={`rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                        bannerScores.roundWinner === 'opp'
                          ? 'bg-purple-950/65 border-purple-400/55'
                          : 'bg-slate-950/60 border-white/15'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-pink-300 truncate">
                          {bannerScores.oppLabel}
                        </div>
                        <div className="text-[10px] font-mono-num text-slate-300">
                          {fr ? 'Total' : 'Total'}: {bannerScores.oppTotal.toLocaleString()}
                        </div>
                      </div>
                      <span
                        className={`font-mono-num text-sm sm:text-base font-black shrink-0 ${
                          bannerScores.oppRoundDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {formatSignedRoundPoints(bannerScores.oppRoundDelta)}
                      </span>
                    </div>
                  </div>
                )}

                <div
                  className="animate-round-banner-item flex items-center gap-2"
                  style={{ animationDelay: `${computeBannerItemDelayMs(2)}ms` }}
                >
                  <button
                    type="button"
                    onClick={() => setTableViewOpen(true)}
                    className="min-h-[44px] px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/15 text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-all"
                  >
                    <Eye className="w-4 h-4 text-sky-300" />
                    <span>{fr ? 'Toutes cartes' : 'Full Table'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoundStatsModalOpen(true)}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/60 cursor-pointer transition-all"
                  >
                    <BarChart3 className="w-4 h-4 shrink-0" />
                    <span>
                      {lang === 'fr'
                        ? 'Voir les statistiques de la manche'
                        : lang === 'es'
                          ? 'Ver estadísticas de la ronda'
                          : lang === 'de'
                            ? 'Rundenstatistik anzeigen'
                            : lang === 'it'
                              ? 'Vedi statistiche del round'
                              : 'View Round Statistics'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })()
        ) : (
          <>
            <div className={`${isLandscapeTablet ? 'max-w-[1380px]' : 'max-w-6xl'} mx-auto space-y-1.5`}>
              {/* Human Player Turn Guidance & Foot Canasta Goal — Shown here on Phone/Portrait (lives in Right Side Rail on iPad Landscape) */}
              {!isLandscapeTablet && (
                <div
                  data-testid="human-turn-status-bar"
                  className={`rounded-lg border px-2.5 py-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] sm:text-xs transition-colors ${
                    feedbackMsg
                      ? 'bg-amber-500/18 border-amber-400/50 text-amber-200'
                      : isHumanTurn
                        ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-200'
                        : 'bg-slate-900/75 border-white/10 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0 font-bold leading-tight">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        feedbackMsg
                          ? 'bg-amber-400'
                          : isHumanTurn
                            ? 'bg-emerald-400 animate-pulse'
                            : 'bg-slate-400'
                      }`}
                    />
                    {feedbackMsg ? (
                      <span className="text-amber-200">{feedbackMsg}</span>
                    ) : isHumanTurn ? (
                      <span className="text-emerald-200">
                        {game.turnPhase === 'DRAW' ? t.yourTurnDraw : t.yourTurnPlay}
                      </span>
                    ) : (
                      <span>
                        <span className="text-emerald-400">{currentPlayer?.name}</span>{' '}
                        <span className="text-slate-300">
                          {botPaused ? t.pausedTag : t.waitingFor}
                        </span>
                      </span>
                    )}
                  </div>

                  {humanPlayer?.inFoot && (
                    <span
                      className={`text-[10px] sm:text-[11px] font-mono-num font-extrabold leading-tight shrink-0 ${
                        team1ReadyToGoOut ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      · {team1ReadyToGoOut ? t.readyToGoOut : t.needCanastas}
                    </span>
                  )}
                </div>
              )}
          {/* Hand Header Controls — Full Name with 1-5★ Below + Merged Hint/Coach */}
          <div className="flex items-center justify-between gap-1.5 text-xs">
            <div className="flex items-center gap-2 font-mono-num min-w-0">
              {humanPlayer && (
                <PlayerAvatar player={humanPlayer} size="xs" active={isHumanTurn} />
              )}
              <div className="flex flex-col min-w-0 leading-tight gap-0.5">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="font-bold text-white truncate text-[11.5px] sm:text-xs">
                    {humanPlayer?.name && (
                      <>
                        <span
                          className={`font-extrabold ${getPlayerNameColorClass(
                            resolvePlayerGender(humanPlayer, customPlayers),
                            isHumanTurn
                          )}`}
                        >
                          {humanPlayer.name}
                        </span>
                        {' · '}
                      </>
                    )}
                    {humanPlayer?.inFoot ? t.footLabel : t.handLabel} ({humanActiveCards.length})
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {humanPlayer?.isHuman && (
                    <div className="flex items-center" data-testid="human-stars-below-name">
                      <HumanStarRankBadge
                        rank={computeHumanStarRank(humanStandingsStore, humanPlayer.name)}
                        lang={lang}
                        size="xs"
                        surface="dark"
                      />
                    </div>
                  )}
                  {humanPlayer?.bonusEarned && (
                    <span className="text-amber-300 font-bold text-[10px] font-mono-num leading-none shrink-0">
                      +100
                    </span>
                  )}
                  {selectedCards.length > 0 && (
                    <span className="text-emerald-300 font-bold text-[10px] font-mono-num leading-none shrink-0">
                      · {selectedCards.length} ({selectedPoints})
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="relative flex items-center gap-1 flex-nowrap shrink-0">
              <button
                type="button"
                data-testid="hand-card-size-toggle-btn"
                data-card-size={handCardSize}
                onClick={handleToggleHandCardSize}
                aria-pressed={handCardSize === 'compact'}
                aria-label={
                  handCardSize === 'compact'
                    ? fr
                      ? 'Petites cartes activées — toucher pour taille normale'
                      : 'Compact Cards enabled — tap for standard size'
                    : fr
                      ? 'Taille normale — toucher pour petites cartes (plus d’espace)'
                      : 'Standard Cards — tap for compact size (more screen space)'
                }
                title={
                  fr
                    ? 'Taille des cartes (Petite / Normale)'
                    : 'Card size (Compact / Standard)'
                }
                className={`min-h-[34px] min-w-[32px] px-1.5 sm:px-2 rounded-lg border text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0 ${
                  handCardSize === 'compact'
                    ? 'bg-sky-400 text-slate-950 border-sky-200 shadow-sm'
                    : 'bg-white/10 hover:bg-white/15 border-white/15 text-slate-200'
                }`}
              >
                <span>{getHandCardSizeBadge(handCardSize)}</span>
                <span className="hidden sm:inline font-extrabold">
                  {handCardSize === 'compact'
                    ? fr
                      ? 'Petites'
                      : 'Compact'
                    : fr
                      ? 'Norm.'
                      : 'Std'}
                </span>
              </button>
              <button
                type="button"
                data-testid="hand-layout-toggle-btn"
                onClick={handleToggleHandLayoutMode}
                aria-pressed={handLayoutMode === 'twoRow'}
                aria-label={
                  handLayoutMode === 'twoRow'
                    ? fr
                      ? 'Vue 2 rangées activée — toucher pour éventail 1 rangée'
                      : '2-row hand view enabled — tap for single-row fan'
                    : fr
                      ? 'Passer la main sur 2 rangées'
                      : 'Switch hand to 2-row view'
                }
                title={
                  fr
                    ? 'Basculer la disposition de la main (1 rangée / 2 rangées)'
                    : 'Toggle hand layout (1-row fan / 2-row view)'
                }
                className={`min-h-[34px] min-w-[32px] px-1.5 sm:px-2 rounded-lg border text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0 ${
                  handLayoutMode === 'twoRow'
                    ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow-sm'
                    : 'bg-white/10 hover:bg-white/15 border-white/15 text-slate-200'
                }`}
              >
                <span>{handLayoutMode === 'twoRow' ? '2R' : '1R'}</span>
                <span className="hidden sm:inline font-extrabold">
                  {handLayoutMode === 'twoRow'
                    ? fr
                      ? '2 Rangées'
                      : '2 Rows'
                    : fr
                      ? 'Éventail'
                      : '1 Row'}
                </span>
              </button>
              <button
                type="button"
                data-testid="player-notifications-btn"
                onClick={openActionLog}
                className="relative min-h-[34px] min-w-[32px] px-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 flex items-center justify-center gap-1 text-[11px] font-extrabold cursor-pointer transition-colors shrink-0"
                aria-label={fr ? 'Notifications' : 'Notifications'}
                title={fr ? 'Notifications' : 'Notifications'}
              >
                <Bell className="w-3.5 h-3.5" />
                {unreadActions.length > 0 && (
                  <span className="px-1 rounded-full bg-rose-500 text-white text-[9px] font-mono-num leading-tight">
                    {unreadActions.length}
                  </span>
                )}
              </button>
              {(() => {
                const openTeamMelds = game.teamMelds[myTeamId].filter((m) => m.cards.length < 7);
                const impureOpen = openTeamMelds
                  .filter((m) => m.cards.some(isWildCard))
                  .sort((a, b) => {
                    const aPriority = a.bonified ? 2 : a.cards.length === 5 ? 1 : 0;
                    const bPriority = b.bonified ? 2 : b.cards.length === 5 ? 1 : 0;
                    if (bPriority !== aPriority) return bPriority - aPriority;
                    return b.cards.length - a.cards.length;
                  });
                const otherOpen = openTeamMelds.filter((m) => !m.cards.some(isWildCard));
                const orderedInvestRanks = Array.from(
                  new Set([...impureOpen.map((m) => m.rank), ...otherOpen.map((m) => m.rank)])
                );
                const selectedNaturalRank = selectedCards.find((c) => !isWildCard(c) && !isThreeCard(c))?.rank;
                const defaultInvestRank =
                  (selectedNaturalRank && orderedInvestRanks.includes(selectedNaturalRank)
                    ? selectedNaturalRank
                    : null) ??
                  orderedInvestRanks[0] ??
                  selectedNaturalRank ??
                  '9';
                return (
                  <TableReactionsTrigger
                    open={reactionsPickerOpen}
                    lang={lang}
                    cooldownActive={reactionCooldown}
                    placement="up"
                    recipients={
                      [
                        partnerPlayer
                          ? { id: partnerPlayer.id, name: partnerPlayer.name, role: 'partner' as const }
                          : null,
                        leftOppPlayer
                          ? { id: leftOppPlayer.id, name: leftOppPlayer.name, role: 'opponent' as const }
                          : null,
                        rightOppPlayer
                          ? { id: rightOppPlayer.id, name: rightOppPlayer.name, role: 'opponent' as const }
                          : null,
                      ].filter(Boolean) as TableReactionRecipient[]
                    }
                    defaultTargetName={partnerPlayer?.name ?? null}
                    investRanks={orderedInvestRanks}
                    defaultInvestRank={defaultInvestRank}
                    onToggle={() => setReactionsPickerOpen((v) => !v)}
                    onClose={() => setReactionsPickerOpen(false)}
                    onSelect={(key, targetName, cardRank) =>
                      handleSendTableReaction(key, targetName, cardRank)
                    }
                  />
                );
              })()}
              {/* Merged Coach + Hint Button (both display the exact same strategic guidance) */}
              <button
                type="button"
                data-testid="coach-hint-btn"
                onClick={() => {
                  if (coachMode || activeHint) {
                    handleToggleCoachMode(false);
                    setActiveHint(null);
                  } else {
                    handleToggleCoachMode(true);
                  }
                }}
                aria-pressed={coachMode || Boolean(activeHint)}
                title={
                  fr
                    ? 'Indice / Coach — Afficher ou masquer les conseils stratégiques'
                    : 'Hint / Coach — Toggle strategic guidance'
                }
                className={`min-h-[34px] px-2 sm:px-2.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors shrink-0 border ${
                  coachMode || activeHint
                    ? 'bg-sky-400 text-slate-950 border-sky-200 shadow-sm'
                    : 'bg-sky-500/20 border-sky-400/50 hover:bg-sky-500/30 text-sky-200'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>{t.hintBtn}</span>
              </button>
              {isHumanTurn &&
                game.turnPhase === 'PLAY' &&
                humanPlayer?.inFoot &&
                team1ReadyToGoOut &&
                humanGoOutApproved === null && (
                  <button
                    type="button"
                    onClick={() => handleAskPartnerToFinish()}
                    className="min-h-[30px] px-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <MessageCircleQuestion className="w-3 h-3" />
                    <span className="hidden sm:inline">{fr ? `Demander ${partnerPlayer?.name}` : `Ask ${partnerPlayer?.name}`}</span>
                    <span className="sm:hidden">{fr ? 'Finir?' : 'Ask'}</span>
                  </button>
                )}
              {humanGoOutApproved === true && isHumanTurn && (
                <span className="px-1.5 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-bold text-emerald-300 shrink-0">
                  {fr ? `${partnerPlayer?.name}: Oui ✓` : `${partnerPlayer?.name}: Yes ✓`}
                </span>
              )}
            </div>
          </div>

          {/* Unified Strategic Hint / Coach Guidance Panel */}
          {(activeHint || coachHint) && isHumanTurn && (() => {
            const shownHint = activeHint ?? coachHint;
            if (!shownHint) return null;
            return (
              <div
                data-testid="coach-hint-panel"
                className="rounded-xl bg-sky-950/90 border border-sky-400/60 px-3 py-2 flex items-start justify-between gap-2.5 text-xs"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <Lightbulb className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-extrabold text-sky-200 leading-tight">
                      {fr ? shownHint.titleFr : shownHint.titleEn}
                      {!humanHasOpened ? (
                        <span className="ml-1.5 font-mono-num text-[10px] text-amber-300">
                          ({fr ? `Seuil ${team1Threshold} pts` : `Need ${team1Threshold} pts`})
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-slate-200 leading-snug mt-0.5">
                      {fr ? shownHint.detailFr : shownHint.detailEn}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {shownHint.cardIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playTap();
                        setSelectedIds(shownHint.cardIds);
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-[11px] cursor-pointer"
                    >
                      {fr ? 'Sélectionner' : 'Select'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveHint(null);
                      handleToggleCoachMode(false);
                    }}
                    className="min-h-[32px] min-w-[32px] rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer"
                    aria-label={fr ? 'Fermer les conseils' : 'Close hint'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Optional one-tap Reset Wilds link only if user manually dragged a wild beside a card */}
          {isHumanTurn &&
            game.turnPhase === 'PLAY' &&
            Object.keys(wildPairings).some((id) => humanActiveCards.some((c) => c.id === id)) && (
              <div className="flex justify-end px-1">
                <button
                  type="button"
                  onClick={() => setWildPairings({})}
                  className="text-[10px] text-amber-300 font-bold underline cursor-pointer"
                >
                  {fr ? 'Réinitialiser wilds' : 'Reset wilds'}
                </button>
              </div>
            )}

          {/* Full-Width Touch Card Area: Single-Row Fan or No-Scroll 2-Row Grid */}
          {(() => {
            const renderHandCard = (
              card: Card,
              index: number,
              overlapClassName: string,
              dealGlobalIndex: number
            ) => {
              const wild = isWildCard(card);
              const pairedRank = wild ? wildPairings[card.id] : undefined;
              const isDropTarget = Boolean(
                handWildDrag && !wild && !isThreeCard(card) && handWildDrag.overRank === card.rank
              );
              const isCoachSuggested = Boolean(
                coachMode &&
                  isHumanTurn &&
                  coachHint?.cardIds &&
                  coachHint.cardIds.includes(card.id)
              );

              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  cardSizeMode={handCardSize}
                  overlap={index > 0}
                  overlapClassName={overlapClassName}
                  selected={selectedIds.includes(card.id)}
                  justDrawn={justDrawnIds.includes(card.id)}
                  coachSuggested={isCoachSuggested}
                  dataDropRank={!wild ? card.rank : undefined}
                  pairedBadge={pairedRank ? `→${pairedRank}` : undefined}
                  dropTargetActive={isDropTarget}
                  isDragging={handWildDrag?.card.id === card.id}
                  touchDragEnabled={wild && isHumanTurn && game.turnPhase === 'PLAY'}
                  dealDelayMs={
                    roundDealWave ? computeCardDealDelayMs(dealGlobalIndex) : undefined
                  }
                  dealArc={
                    roundDealWave
                      ? computeCardDealArc(dealGlobalIndex, humanActiveCards.length)
                      : undefined
                  }
                  onPointerDown={
                    wild && isHumanTurn && game.turnPhase === 'PLAY'
                      ? (e) => handleHandWildPointerDown(card, e)
                      : undefined
                  }
                  onClick={() => toggleCardSelect(card.id)}
                  size="lg"
                />
              );
            };

            if (isPassAndPlay && !isHumanTurn && game.status === 'PLAYING') {
              return (
                <div className="w-full flex items-end pt-3 pb-0.5 px-1 min-h-[104px] sm:min-h-[116px]">
                  <div className="w-full min-h-[84px] rounded-xl bg-slate-950/75 border border-emerald-400/30 px-4 py-3 flex items-center justify-center gap-2.5 text-xs font-bold text-emerald-100">
                    <Shield className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>
                      {fr
                        ? `Cartes masquées · Tour de ${game.players[game.currentPlayerIndex]?.name ?? 'Bot'}...`
                        : `Cards hidden · ${game.players[game.currentPlayerIndex]?.name ?? 'Bot'}'s turn...`}
                    </span>
                  </div>
                </div>
              );
            }

            if (handLayoutMode === 'twoRow' && humanActiveCards.length > 5) {
              const [topRow, bottomRow] = splitHandIntoTwoRows(humanActiveCards);
              const topOverlap = getHandCardOverlapClass(handCardSize, 'twoRow', topRow.length);
              const bottomOverlap = getHandCardOverlapClass(handCardSize, 'twoRow', bottomRow.length);
              return (
                <div
                  data-testid="player-hand-two-row"
                  className="relative w-full flex flex-col gap-0.5 pb-0.5"
                >
                  {doubleTapFeedback && (
                    <div className="flex justify-center pt-0.5">
                      <span
                        data-testid="double-tap-feedback-badge"
                        className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 font-extrabold text-[10px] leading-tight shadow-sm"
                      >
                        {doubleTapFeedback}
                      </span>
                    </div>
                  )}
                  <div
                    className={`w-full overflow-x-auto no-scrollbar pb-0.5 ${
                      handCardSize === 'compact' ? 'pt-3.5' : 'pt-5'
                    }`}
                  >
                    <div className="flex items-end w-fit mx-auto px-1">
                      {topRow.map((card, index) => renderHandCard(card, index, topOverlap, index))}
                    </div>
                  </div>
                  {bottomRow.length > 0 && (
                    <div
                      className={`w-full overflow-x-auto no-scrollbar pb-0.5 ${
                        handCardSize === 'compact' ? 'pt-3.5 -mt-2.5' : 'pt-5 -mt-3'
                      }`}
                    >
                      <div className="flex items-end w-fit mx-auto px-1">
                        {bottomRow.map((card, index) =>
                          renderHandCard(card, index, bottomOverlap, topRow.length + index)
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            const fanOverlap = getHandCardOverlapClass(
              handCardSize,
              'fan',
              humanActiveCards.length
            );
            return (
              <div className="relative w-full">
                {doubleTapFeedback && (
                  <div className="flex justify-center pt-0.5">
                    <span
                      data-testid="double-tap-feedback-badge"
                      className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 font-extrabold text-[10px] leading-tight shadow-sm"
                    >
                      {doubleTapFeedback}
                    </span>
                  </div>
                )}
                <div
                  data-testid="player-hand-fan"
                  className={`w-full flex items-end overflow-x-auto no-scrollbar pb-0.5 px-1 ${
                    handCardSize === 'compact'
                      ? 'pt-3.5 min-h-[84px] sm:min-h-[96px]'
                      : 'pt-5 min-h-[108px] sm:min-h-[120px]'
                  }`}
                >
                  {humanActiveCards.map((card, index) =>
                    renderHandCard(card, index, fanOverlap, index)
                  )}
                </div>
              </div>
            );
          })()}

          {/* Single-Row Bottom Action Bar: 44px Apple HIG Touch Targets */}
          {(() => {
            const showUndoBtn =
              isHumanTurn && game.turnPhase === 'PLAY' && turnMeldHistory.length > 0;
            const showMeldBtn =
              isHumanTurn &&
              game.turnPhase === 'PLAY' &&
              (selectedCards.length >= 3 || canOpenImpureBuilderFromPair);
            const showClearBtn = selectedIds.length > 0;
            const totalBarBtns =
              2 + (showClearBtn ? 1 : 0) + (showUndoBtn ? 1 : 0) + (showMeldBtn ? 1 : 0);
            const btnSizeClass =
              totalBarBtns <= 3
                ? 'w-[114px] sm:w-[140px] min-h-[44px] h-[44px] sm:h-[46px] px-2 text-[11.5px] sm:text-xs rounded-xl'
                : 'flex-1 min-w-0 sm:flex-none sm:w-[140px] min-h-[44px] h-[44px] sm:h-[46px] px-1.5 sm:px-2 text-[11px] sm:text-xs rounded-xl';

            return (
              <div
                data-testid="hand-action-bar"
                className="flex items-center gap-1.5 pt-1"
              >
                {/* Left Utility: Rank */}
                <button
                  type="button"
                  data-testid="horizontal-rank-sort-btn"
                  onClick={() => {
                    soundFx.playTap();
                    setSortMode((m) => (m === 'asc' ? 'desc' : 'asc'));
                  }}
                  aria-label={sortMode === 'asc' ? t.sortRankAsc : t.sortRankDesc}
                  title={sortMode === 'asc' ? t.sortRankAsc : t.sortRankDesc}
                  className={`${btnSizeClass} bg-slate-900/90 hover:bg-slate-800 border border-white/15 active:scale-95 flex items-center justify-center gap-0.5 sm:gap-1 font-extrabold text-slate-200 cursor-pointer transition-all shadow-sm`}
                >
                  <span>{fr ? 'Rang' : 'Rank'}</span>
                  <span className="flex flex-col -space-y-1 shrink-0" aria-hidden="true">
                    <ChevronUp
                      className={`w-2.5 h-2.5 sm:w-3 sm:h-3 transition-colors ${
                        sortMode === 'asc' ? 'text-sky-300' : 'text-slate-600'
                      }`}
                    />
                    <ChevronDown
                      className={`w-2.5 h-2.5 sm:w-3 sm:h-3 transition-colors ${
                        sortMode === 'desc' ? 'text-sky-300' : 'text-slate-600'
                      }`}
                    />
                  </span>
                </button>

                {/* Optional Clear beside Rank */}
                {showClearBtn && (
                  <button
                    type="button"
                    data-testid="action-clear-btn"
                    onClick={() => {
                      lastCardTapRef.current = null;
                      setSelectedIds([]);
                    }}
                    className={`${btnSizeClass} bg-slate-800 hover:bg-slate-700 active:scale-95 border border-slate-500/60 font-extrabold text-slate-100 flex items-center justify-center leading-tight cursor-pointer transition-all shadow-sm`}
                  >
                    <span className="truncate">{t.clearSel}</span>
                  </button>
                )}

                {/* Flexible spacer separates left utility controls from right-hand turn actions without shifting layout height */}
                <div
                  className={totalBarBtns <= 3 ? 'flex-1 min-w-0' : 'hidden sm:block sm:flex-1'}
                  aria-hidden="true"
                />

                {/* Contextual Undo — Inline Immediately Left of Meld / Discard / Draw Only When Relevant */}
                {showUndoBtn && (
                  <button
                    type="button"
                    data-testid="action-undo-btn"
                    onClick={handleReturnLastTurnMelds}
                    title={
                      fr
                        ? 'Annuler les dernières cartes placées à ce tour'
                        : 'Undo last placed cards from this turn'
                    }
                    className={`${btnSizeClass} bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 border border-amber-200 font-extrabold flex items-center justify-center gap-0.5 sm:gap-1 leading-tight shadow-sm cursor-pointer transition-all`}
                  >
                    <Undo2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    <span className="truncate">
                      {t.undoBtn} ({turnMeldHistory.length})
                    </span>
                  </button>
                )}

                {/* Contextual Meld — Inline Immediately Left of Discard / Draw Only When Relevant */}
                {showMeldBtn && (
                  <button
                    type="button"
                    data-testid="action-meld-btn"
                    onClick={handleMeldSelected}
                    className={`${btnSizeClass} font-extrabold flex flex-col sm:flex-row items-center justify-center sm:gap-1 leading-none shadow-sm cursor-pointer transition-all border ${
                      canMeldNow
                        ? 'bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 border-emerald-300'
                        : 'bg-sky-500/85 hover:bg-sky-400 active:scale-95 text-slate-950 border-sky-300'
                    }`}
                  >
                    {canOpenImpureBuilderFromPair && selectedCards.length === 2 ? (
                      <span className="truncate">+ Wild</span>
                    ) : (
                      <>
                        <span className="truncate">{t.meldBtn}</span>
                        <span className="font-mono-num text-[9px] sm:text-[11px] opacity-90">
                          ({selectedPoints})
                        </span>
                      </>
                    )}
                  </button>
                )}

                {/* Far-Right Primary Turn Button: Draw (+2) -> Discard (PLAY phase) -> Deck (bot turns) */}
                {isHumanTurn && game.turnPhase === 'PLAY' ? (
                  humanAtLastFootCard ? (
                    <button
                      type="button"
                      data-testid="action-discard-btn"
                      onClick={handleKeepLastFootCardPass}
                      className={`${btnSizeClass} bg-slate-700 hover:bg-slate-600 active:scale-95 text-white border border-white/15 font-extrabold flex items-center justify-center leading-tight transition-all cursor-pointer shadow-sm`}
                    >
                      <span className="truncate">{fr ? 'Garder' : 'Keep·End'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="action-discard-btn"
                      onClick={handleDiscardSelected}
                      disabled={selectedCards.length !== 1}
                      className={`${btnSizeClass} font-extrabold flex items-center justify-center leading-tight transition-all border ${
                        selectedCards.length === 1
                          ? 'bg-slate-100 hover:bg-white active:scale-95 text-slate-950 border-white ring-1 ring-white/60 shadow-sm cursor-pointer'
                          : 'bg-slate-800/85 text-slate-500 border-white/10 cursor-not-allowed'
                      }`}
                    >
                      <span className="truncate">{fr ? 'Défausse' : 'Discard'}</span>
                    </button>
                  )
                ) : isHumanTurn && game.turnPhase === 'DRAW' && !canDrawWithReshuffle ? (
                  <button
                    type="button"
                    data-testid="action-draw-btn"
                    onClick={handleDrawTwo}
                    className={`${btnSizeClass} bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 border border-amber-200 font-extrabold flex items-center justify-center gap-0.5 sm:gap-1 leading-tight shadow-sm cursor-pointer transition-all`}
                  >
                    <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    <span className="truncate">{fr ? 'Finir' : 'Score'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="action-draw-btn"
                    onClick={handleDrawTwo}
                    disabled={!isHumanTurn || game.turnPhase !== 'DRAW'}
                    aria-label={isHumanTurn && game.turnPhase === 'DRAW' ? t.drawTwo : t.stock}
                    title={isHumanTurn && game.turnPhase === 'DRAW' ? t.drawTwo : t.stock}
                    style={
                      isHumanTurn && game.turnPhase === 'DRAW'
                        ? undefined
                        : {
                            backgroundImage: `repeating-linear-gradient(45deg, ${activeCardBack.patternColor} 0px, ${activeCardBack.patternColor} 2px, transparent 2px, transparent 7px)`,
                          }
                    }
                    className={`${btnSizeClass} border flex flex-col items-center justify-center gap-0.5 transition-all shadow-sm ${
                      isHumanTurn && game.turnPhase === 'DRAW'
                        ? 'bg-gradient-to-br from-emerald-400 via-emerald-500 to-emerald-600 border-emerald-200 ring-1 ring-emerald-300/80 shadow-emerald-950/50 active:scale-95 cursor-pointer'
                        : `${activeCardBack.surfaceClass} ${activeCardBack.borderClass} opacity-95 cursor-default`
                    }`}
                  >
                    {isHumanTurn && game.turnPhase === 'DRAW' ? (
                      <>
                        <span className="flex items-center justify-center gap-0.5 text-[10.5px] sm:text-xs font-black uppercase tracking-tight text-slate-950 leading-none max-w-full">
                          <Sparkles className="w-3 h-3 shrink-0 text-slate-950" />
                          <span className="truncate">
                            {lang === 'fr'
                              ? 'Piocher'
                              : lang === 'es'
                                ? 'Robar'
                                : lang === 'de'
                                  ? 'Ziehen'
                                  : lang === 'it'
                                    ? 'Pesca'
                                    : 'Draw'}
                          </span>
                        </span>
                        <span className="text-[9.5px] sm:text-[10px] font-extrabold font-mono-num text-slate-950/85 leading-none">
                          +2 · {humanPlayer?.personalDeck?.length ?? 0}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="flex items-center justify-center gap-1 leading-none">
                          <Layers className={`w-3 h-3 shrink-0 ${activeCardBack.iconColorClass}`} />
                          <span className="text-[11px] sm:text-xs font-extrabold font-mono-num text-white leading-none">
                            {humanPlayer?.personalDeck?.length ?? 0}
                          </span>
                        </span>
                        <span className={`text-[9px] sm:text-[9.5px] font-extrabold ${activeCardBack.labelColorClass} leading-none truncate max-w-full`}>
                          {fr ? 'Paquet' : 'Deck'}
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })()}
        </div>
        </>)}
      </section>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} lang={lang} />

      {/* Teammate Asks YOU: Yes or No to Finish the Round (Solo Bot OR Cross-Phone Human Partner) */}
      {(() => {
        const botReq =
          game.pendingGoOutRequest &&
          game.pendingGoOutRequest.teamId === myTeamId &&
          game.pendingGoOutRequest.requesterIndex !== localSeatIndex
            ? {
                requesterIndex: game.pendingGoOutRequest.requesterIndex,
                requesterName: game.pendingGoOutRequest.requesterName,
                requesterGender: game.pendingGoOutRequest.requesterGender,
                teamId: game.pendingGoOutRequest.teamId,
              }
            : null;
        const humanReq =
          mpRoom?.pendingGoOutRequest &&
          mpRoom.pendingGoOutRequest.partnerSeatIndex === localSeatIndex
            ? {
                requesterIndex: mpRoom.pendingGoOutRequest.requesterSeatIndex,
                requesterName: mpRoom.pendingGoOutRequest.requesterName,
                requesterGender: game.players[mpRoom.pendingGoOutRequest.requesterSeatIndex]?.gender,
                teamId: myTeamId,
              }
            : null;
        const activeGoOutReq = humanReq ?? botReq;
        if (!activeGoOutReq) return null;

        return (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-slate-900 border-2 border-amber-400/80 p-5 pb-8 sm:pb-5 text-slate-100 shadow-2xl space-y-4">
              <div className="flex items-center gap-2.5">
                <PlayerAvatar
                  player={game.players[activeGoOutReq.requesterIndex]}
                  name={activeGoOutReq.requesterName}
                  teamId={activeGoOutReq.teamId}
                  size="md"
                  active
                />
                <div>
                  <p className="text-xs font-bold text-amber-300">
                    {fr ? 'Demande de fin de manche' : 'Finish Round Request'}
                  </p>
                  <h2 className="font-display text-xl font-bold text-white">
                    {fr
                      ? `${activeGoOutReq.requesterName} peut terminer !`
                      : `${activeGoOutReq.requesterName} can finish the round!`}
                  </h2>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {fr
                  ? `${activeGoOutReq.requesterName} peut étaler ses dernières cartes (0 carte restante). Voulez-vous qu'${getPronouns(resolvePlayerGender(activeGoOutReq.requesterGender ?? activeGoOutReq.requesterName)).frSubj} termine la manche maintenant ?`
                  : `${activeGoOutReq.requesterName} can meld out ${getPronouns(resolvePlayerGender(activeGoOutReq.requesterGender ?? activeGoOutReq.requesterName)).pos} final cards with 0 cards left. Do you approve finishing the round now?`}
              </p>

              {humanPlayer && (() => {
                const humanAssessment = assessPartnerGoOutWithThrees(game, localSeatIndex);
                return (
                  <div className="space-y-2.5">
                    <div className="rounded-xl bg-slate-950/75 border border-white/10 p-3 text-xs font-mono-num flex items-center justify-between">
                      <span className="text-slate-300">
                        {fr ? 'Vos cartes restantes :' : 'Your remaining cards:'}{' '}
                        <strong className="text-white">
                          {humanPlayer.hand.length + humanPlayer.foot.length}
                        </strong>
                      </span>
                      <span className="text-rose-300 font-bold">
                        -
                        {humanPlayer.hand.reduce((s, c) => s + getUnmeldedCardPenalty(c), 0) +
                          humanPlayer.foot.reduce((s, c) => s + getUnmeldedCardPenalty(c), 0)}{' '}
                        pts
                      </span>
                    </div>

                    {humanAssessment.holdReason === 'partner_unpicked_foot' && (
                      <div className="rounded-xl p-3 border text-xs leading-relaxed bg-rose-950/65 border-rose-500/60 text-rose-100">
                        {fr ? (
                          <>
                            <strong>Attention (Pied non ramassé) :</strong> Vous n&apos;avez pas encore pris votre Pied ! Terminer maintenant peut coûter des centaines de points négatifs — répondez <strong>Non</strong> sauf si les adversaires sont dans la même situation.
                          </>
                        ) : (
                          <>
                            <strong>Warning (Foot not picked up):</strong> You haven&apos;t picked up your Foot yet! Ending now can cost hundreds of negative points — say <strong>No</strong> unless opponents are trapped in the same situation.
                          </>
                        )}
                      </div>
                    )}

                    {humanAssessment.holdReason === 'build_more_canastas' && (
                      <div className="rounded-xl p-3 border text-xs leading-relaxed bg-amber-950/60 border-amber-400/50 text-amber-100">
                        {fr ? (
                          <>
                            <strong>Stratégie :</strong> Il manque encore une Canasta Pure aux adversaires (aucune à 1 carte). Vous pouvez dire <strong>Non</strong> pour continuer et créer plus de Canastas !
                          </>
                        ) : (
                          <>
                            <strong>Strategy tip:</strong> Opponents are still missing a Pure Canasta (none is 1 card away). Consider saying <strong>No</strong> to keep building more Canastas!
                          </>
                        )}
                      </div>
                    )}

                    {humanAssessment.oppPureOneCardAway && humanAssessment.approved && (
                      <div className="rounded-xl p-3 border text-xs leading-relaxed bg-emerald-950/60 border-emerald-400/55 text-emerald-100">
                        {fr ? (
                          <>
                            <strong>Timing crucial :</strong> Les adversaires ne sont qu&apos;à <strong>1 carte</strong> de compléter une Canasta Pure — répondez <strong>Oui</strong> pour fermer la manche maintenant !
                          </>
                        ) : (
                          <>
                            <strong>Crucial timing:</strong> Opponents are only <strong>1 card away</strong> from completing a Pure Canasta — say <strong>Yes</strong> to lock in the round now!
                          </>
                        )}
                      </div>
                    )}

                    {humanAssessment.threesInHand > 0 && (
                      <div
                        className={`rounded-xl p-3 border text-xs leading-relaxed ${
                          humanAssessment.approved
                            ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                            : 'bg-rose-950/65 border-rose-500/60 text-rose-100'
                        }`}
                      >
                        {humanAssessment.approved ? (
                          fr ? (
                            <>
                              <strong>Exception favorable :</strong> Vous avez{' '}
                              {humanAssessment.threesInHand === 1
                                ? 'un 3 (-100 pts)'
                                : `${humanAssessment.threesInHand} trois (-${humanAssessment.threesPenalty} pts)`}
                              , mais{' '}
                              {humanAssessment.exceptionKind === 'opp_unpicked_foot'
                                ? humanAssessment.oppUnpickedFeet === 2
                                  ? "les deux adversaires n'ont pas encore pris leur Pied"
                                  : "un adversaire n'a pas encore pris son Pied"
                                : `l'autre équipe n'a que ${humanAssessment.oppTotalCanastas} Canasta(s)`}{' '}
                              — terminer maintenant compense largement !
                            </>
                          ) : (
                            <>
                              <strong>Good exception:</strong> You hold{' '}
                              {humanAssessment.threesInHand === 1
                                ? 'a 3 (-100 pts)'
                                : `${humanAssessment.threesInHand} threes (-${humanAssessment.threesPenalty} pts)`}
                              , but{' '}
                              {humanAssessment.exceptionKind === 'opp_unpicked_foot'
                                ? humanAssessment.oppUnpickedFeet === 2
                                  ? "neither opponent has picked up their Foot yet"
                                  : "an opponent still hasn't picked up their Foot"
                                : `opponents only have ${humanAssessment.oppTotalCanastas} Canasta(s)`}{' '}
                              — ending now likely pays off!
                            </>
                          )
                        ) : fr ? (
                          <>
                            <strong>Attention (3 en main) :</strong> Vous avez encore{' '}
                            {humanAssessment.threesInHand === 1
                              ? 'un 3 (-100 pts)'
                              : `${humanAssessment.threesInHand} trois (-${humanAssessment.threesPenalty} pts)`}
                            . Répondez <strong>Non</strong> pour vous en débarrasser au plus vite avant de terminer !
                          </>
                        ) : (
                          <>
                            <strong>Warning (3 in hand):</strong> You still hold{' '}
                            {humanAssessment.threesInHand === 1
                              ? 'a 3 (-100 penalty)'
                              : `${humanAssessment.threesInHand} threes (-${humanAssessment.threesPenalty} penalty)`}
                            . Say <strong>No</strong> so you can discard it ASAP before ending the round!
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleAnswerPartnerGoOut(true)}
                  className="min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer transition-all"
                >
                  {fr ? 'Oui — Terminer' : 'Yes — End Round'}
                </button>
                <button
                  type="button"
                  onClick={() => handleAnswerPartnerGoOut(false)}
                  className="min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-sm cursor-pointer transition-all"
                >
                  {fr ? 'Non — Continuer' : 'No — Keep Playing'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Partner Reply Modal when YOU Ask to Finish the Round */}
      {partnerAskModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-slate-700 p-5 pb-8 sm:pb-5 text-slate-100 shadow-2xl space-y-4">
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <MessageCircleQuestion className="w-5 h-5 text-amber-300" />
              {fr ? 'Réponse de votre partenaire' : 'Teammate Response'}
            </h2>

            <div
              className={`rounded-xl p-3.5 border text-sm font-semibold ${
                partnerAskModal.approved
                  ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                  : 'bg-rose-950/70 border-rose-500/50 text-rose-200'
              }`}
            >
              {partnerAskModal.message}
            </div>

            {partnerAskModal.approved && (
              <p className="text-xs text-slate-300">
                {fr
                  ? 'Étale tes dernières cartes sur vos Canastas (0 carte restante, jamais de wild sur une Canasta complète et jamais en défaussant la dernière carte).'
                  : 'Play out all remaining cards onto melds/Canastas to finish with 0 cards left (no wilds on completed Canastas, and never discard your last card).'}
              </p>
            )}

            <div className="grid grid-cols-1 gap-2">
              {partnerAskModal.approved && partnerAskModal.pendingFinish ? (
                <button
                  type="button"
                  onClick={() => {
                    const pending = partnerAskModal.pendingFinish!;
                    setPartnerAskModal(null);
                    if (pending.kind === 'meld') {
                      executeHumanMeld(pending.mode, true);
                    } else {
                      handleExtendMeld(pending.meldId, true);
                    }
                  }}
                  className="w-full min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer transition-all"
                >
                  {fr ? 'Terminer la manche maintenant' : 'Finish Round Now'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setPartnerAskModal(null)}
                  className="w-full min-h-[48px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm cursor-pointer transition-all"
                >
                  OK
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Choice Prompt: Start New Pure Meld vs Merge into Completed Canasta */}
      {pendingMeldChoice && (
        <div
          data-testid="completed-canasta-choice-modal"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-slate-700/80 p-5 pb-8 sm:pb-5 text-slate-100 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-white">
                {pendingMeldChoice.isPureCompleted
                  ? fr
                    ? 'Canasta Pure déjà complétée'
                    : 'Pure Canasta Already Completed'
                  : fr
                    ? 'Canasta déjà complétée'
                    : 'Canasta Already Completed'}
              </h2>
              <button
                type="button"
                aria-label={fr ? 'Fermer' : 'Close'}
                onClick={() => setPendingMeldChoice(null)}
                className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {pendingMeldChoice.isPureCompleted
                ? fr
                  ? `Votre équipe a déjà une Canasta Pure de ${pendingMeldChoice.ranks.join(', ')}. Voulez-vous commencer un nouveau jeu Pur séparé ou fusionner ces cartes dans la Canasta Pure existante ?`
                  : `Your team already has a completed Pure Canasta of ${pendingMeldChoice.ranks.join(', ')}. Would you like to start a new Pure meld or merge these cards into the completed Pure Canasta?`
                : fr
                  ? `Votre équipe a déjà une Canasta de ${pendingMeldChoice.ranks.join(', ')}. Voulez-vous commencer un nouveau jeu séparé ou les fusionner dans la Canasta existante ?`
                  : `Your team already has a completed Canasta of ${pendingMeldChoice.ranks.join(', ')}. Would you like to start a brand-new meld or merge these cards into the completed Canasta?`}
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                data-testid="choice-start-new-meld-btn"
                onClick={() => {
                  setPendingMeldChoice(null);
                  executeHumanMeld('new');
                }}
                className="w-full min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer transition-all"
              >
                {pendingMeldChoice.isPureCompleted
                  ? fr
                    ? `Commencer un nouveau jeu Pur (${pendingMeldChoice.ranks.join(', ')})`
                    : `Start New Pure Meld (${pendingMeldChoice.ranks.join(', ')})`
                  : fr
                    ? 'Commencer un nouveau jeu'
                    : 'Start New Meld'}
              </button>
              <button
                type="button"
                data-testid="choice-merge-canasta-btn"
                onClick={() => {
                  const choice = pendingMeldChoice;
                  setPendingMeldChoice(null);
                  if (choice.preferredMeldId) {
                    handleExtendMeld(choice.preferredMeldId, false, true);
                  } else {
                    executeHumanMeld('extend');
                  }
                }}
                className="w-full min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-sm cursor-pointer transition-all"
              >
                {fr ? 'Fusionner dans la Canasta complétée' : 'Merge into Completed Canasta'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table Actions / Notifications Modal */}
      {actionLogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setActionLogOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md max-h-[80dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-slate-700/80 p-5 pb-8 sm:pb-5 text-slate-100 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <Bell className="w-5 h-5 text-rose-400" />
                {fr ? 'Actions sur la table' : 'Recent Table Actions'}
              </h2>
              <button
                type="button"
                onClick={() => setActionLogOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {actionLog.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                {fr ? 'Aucune action majeure enregistrée pour cette manche.' : 'No major table actions recorded yet this round.'}
              </div>
            ) : (
              <div className="space-y-2">
                {actionLog.map((ev: TableActionEvent) => {
                  const badge =
                    ev.type === 'pure'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                      : ev.type === 'impure'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                        : ev.type === 'foot'
                          ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
                          : ev.type === 'open'
                            ? 'bg-rose-500/20 text-rose-300 border-rose-400/50'
                            : ev.type === 'reshuffle'
                              ? 'bg-teal-500/20 text-teal-300 border-teal-400/50'
                              : ev.type === 'bonifie'
                                ? 'bg-amber-400/25 text-amber-200 border-amber-300/60'
                                : 'bg-slate-800 text-slate-300 border-slate-600';
                  const tagText =
                    ev.type === 'pure'
                      ? 'PURE +500'
                      : ev.type === 'impure'
                        ? 'IMPURE +300'
                        : ev.type === 'foot'
                          ? fr ? 'PIED 11' : 'FOOT 11'
                          : ev.type === 'open'
                            ? fr ? 'OUVERT' : 'OPENED'
                            : ev.type === 'reshuffle'
                              ? fr ? 'REMÉLANGE' : 'RESHUFFLE'
                              : ev.type === 'bonifie'
                                ? 'INVEST'
                                : fr ? 'PILE' : 'PILE';
                  return (
                    <div
                      key={ev.id}
                      className="rounded-xl bg-slate-950/70 border border-white/10 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-slate-100 font-medium">
                        {fr ? ev.textFr : ev.textEn}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold shrink-0 ${badge}`}>
                        {tagText}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tableViewOpen && (
        <TableOverviewModal
          game={game}
          justDrawnIds={justDrawnIds}
          selectedIds={selectedIds}
          sortMode={sortMode}
          lang={lang}
          localSeatIndex={localSeatIndex}
          onClose={() => setTableViewOpen(false)}
        />
      )}

      {game.status === 'CUT_DECK' && (
        <CutDeckModal
          roundNumber={game.roundNumber}
          maxRounds={game.maxRounds}
          personalDeckCount={game.players[localSeatIndex]?.personalDeck?.length ?? 67}
          players={game.players}
          botNames={game.players.filter((_, idx) => idx !== localSeatIndex).map((p) => p.name)}
          cutResults={game.cutResults}
          roundStarterIndex={game.dealerOffset ?? game.currentPlayerIndex}
          onShuffleDeck={handleShufflePersonalDeck}
          onPerformCut={handlePerformCut}
          onStartRound={handleStartAfterCut}
          onFirstPlayerCutSound={handleFirstPlayerCutSound}
          lang={lang}
          localSeatIndex={localSeatIndex}
          isMultiplayer={isMultiplayer || isPassAndPlay}
          isPassAndPlay={isPassAndPlay}
          mpCut22Submissions={game.mpCut22Submissions}
          mpFirstPlayerCut={game.mpFirstPlayerCut}
          onSubmitMpFirstPlayerCut={handleSubmitMpFirstPlayerCut}
        />
      )}

      {impureBuilderOpen && isHumanTurn && game.turnPhase === 'PLAY' && (
        <ImpureMeldBuilderModal
          selectedNaturals={selectedCards.filter((c) => !isWildCard(c) && !isThreeCard(c))}
          availableWilds={humanWildCardsInHand}
          initialAssignments={Object.fromEntries(
            Object.entries(wildPairings).filter(([id, r]) =>
              selectedCards.some((c) => c.id === id) &&
              selectedCards.some((c) => !isWildCard(c) && c.rank === r)
            )
          )}
          isOpened={humanHasOpened}
          openingThreshold={team1Threshold}
          lang={lang}
          onCancel={() => setImpureBuilderOpen(false)}
          onConfirm={handleConfirmImpureBuilder}
        />
      )}

      {/* Floating Ghost Wild Card While Dragging Inside Hand */}
      {handWildDrag && (
        <div
          className="fixed z-[80] pointer-events-none -translate-x-1/2 -translate-y-1/2 rotate-3 scale-110 drop-shadow-2xl"
          style={{ left: handWildDrag.x, top: handWildDrag.y }}
        >
          <PlayingCard card={handWildDrag.card} size="md" selected />
        </div>
      )}

      {/* Quit / Pause Confirmation Modal */}
      {quitConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setQuitConfirmOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700/80 p-5 text-slate-100 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                  <LogOut className="w-5 h-5 text-rose-400" />
                  {isMultiplayer
                    ? isMpHost
                      ? fr
                        ? 'Mettre en pause ou annuler ?'
                        : 'Pause or Cancel Match?'
                      : fr
                        ? 'Quitter la table ?'
                        : 'Leave Table for Now?'
                    : t.quitModalTitle}
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {isMultiplayer
                    ? isMpHost
                      ? fr
                        ? `Table ${mpSession?.roomCode ?? ''} — Mettre en pause sauvegarde la partie pour la reprendre plus tard dans Multijoueur → En cours.`
                        : `Table ${mpSession?.roomCode ?? ''} — Pausing saves this match so you can resume it later from Multiplayer → In Progress.`
                      : fr
                        ? `Table ${mpSession?.roomCode ?? ''} — La partie reste sauvegardée dans Multijoueur → En cours jusqu’à ce que l’hôte la reprenne.`
                        : `Table ${mpSession?.roomCode ?? ''} — This match stays saved in Multiplayer → In Progress so you can rejoin once the host resumes it.`
                    : t.quitModalDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuitConfirmOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
                aria-label={t.closeLabel}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleSaveGame(true)}
                className="w-full min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Save className="w-4 h-4" />
                {isMultiplayer
                  ? isMpHost
                    ? fr
                      ? 'Mettre en pause & Sauvegarder'
                      : 'Pause & Save for Later'
                    : fr
                      ? 'Quitter (Rester dans la partie)'
                      : 'Leave Table (Stay in Match)'
                  : t.saveAndExit}
              </button>
              {(!isMultiplayer || isMpHost) && (
                <button
                  type="button"
                  onClick={handleQuitWithoutSaving}
                  className="w-full min-h-[46px] rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <LogOut className="w-4 h-4" />
                  {isMultiplayer
                    ? fr
                      ? 'Annuler la partie définitivement'
                      : 'Cancel Match Permanently'
                    : t.quitWithoutSaving}
                </button>
              )}
              <button
                type="button"
                onClick={() => setQuitConfirmOpen(false)}
                className="w-full min-h-[42px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs cursor-pointer transition-all"
              >
                {t.keepPlaying}
              </button>
            </div>
          </div>
        </div>
      )}

      {mpSyncModalOpen && mpSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setMpSyncModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={fr ? 'Vérification de synchronisation de table' : 'Table Sync Verification'}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-slate-900 border border-emerald-400/45 p-5 text-slate-100 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-extrabold text-white flex items-center gap-2">
                  <Wifi className={`w-5 h-5 ${mpSyncError ? 'text-amber-400' : 'text-emerald-400'}`} />
                  <span>
                    {fr ? `Table ${mpSession.roomCode}` : `Table ${mpSession.roomCode}`}
                  </span>
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {mpSyncError
                    ? mpSyncError
                    : fr
                      ? `Connecté en temps réel · Sync v${mpRoom?.gameVersion ?? 0} · ${isMpHost ? 'Hôte' : 'Invité'}`
                      : `Connected live · Sync v${mpRoom?.gameVersion ?? 0} · ${isMpHost ? 'Host' : 'Guest'}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMpSyncModalOpen(false)}
                className="min-h-[34px] min-w-[34px] rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
                aria-label={t.closeLabel}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {mpRoom && (
              <div className="rounded-xl bg-slate-950/80 border border-white/10 p-3 space-y-1.5 text-xs">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {fr ? 'Joueurs à cette table' : 'Players at this table'}
                </div>
                {mpRoom.seats.map((seat) => (
                  <div
                    key={`sync_seat_${seat.seatIndex}`}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="font-bold text-white truncate">
                      {seat.name}
                      {seat.seatIndex === mpSession.seatIndex ? (fr ? ' (Vous)' : ' (You)') : ''}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold shrink-0 ${
                        seat.isBot ? 'text-purple-300' : 'text-emerald-300'
                      }`}
                    >
                      {seat.isBot
                        ? 'Bot'
                        : seat.uid === mpRoom.hostUid
                          ? fr
                            ? 'Hôte'
                            : 'Host'
                          : fr
                            ? 'En ligne'
                            : 'Online'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                data-testid="mp-force-resync-btn"
                disabled={mpRejoining}
                onClick={() => void handleForceVerifyMpSync()}
                className="w-full min-h-[44px] rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${mpRejoining ? 'animate-spin' : ''}`} />
                <span>
                  {mpRejoining
                    ? fr
                      ? 'Vérification en cours...'
                      : 'Verifying & Resyncing...'
                    : fr
                      ? `Vérifier & Forcer Reconnexion (${mpSession.roomCode})`
                      : `Verify & Force Resync (${mpSession.roomCode})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMpSyncModalOpen(false)}
                className="w-full min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs cursor-pointer"
              >
                {t.closeLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {(game.status === 'ROUND_SUMMARY' || game.status === 'GAME_OVER') &&
        roundStatsModalOpen &&
        game.roundHistory.length > 0 && (
          <RoundSummaryModal
            isGameOver={game.status === 'GAME_OVER'}
            roundRecord={game.roundHistory[game.roundHistory.length - 1]}
            roundHistory={game.roundHistory}
            maxRounds={game.maxRounds}
            myTeamId={myTeamId}
            team1Score={game.teamScores[myTeamId]}
            team2Score={game.teamScores[oppTeamId]}
            tournamentName={mpRoom?.tournamentName || undefined}
            feltThemeId={feltTheme}
            youTeamName={formatTeamLabelWithRoster(
              resolveTeamDisplayName(game.teamNames?.[myTeamId], humanPlayer, partnerPlayer),
              humanPlayer?.name ?? getDefaultFallbackHumanName(),
              partnerPlayer?.name ?? 'Partner'
            )}
            oppTeamName={formatTeamLabelWithRoster(
              resolveTeamDisplayName(game.teamNames?.[oppTeamId], leftOppPlayer, rightOppPlayer),
              leftOppPlayer?.name ?? 'Opponent 1',
              rightOppPlayer?.name ?? 'Opponent 2'
            )}
            waitingForHostMessage={
              isMultiplayer && !isMpHost
                ? fr
                  ? `En attente que ${mpRoom?.seats.find((s) => s.uid === mpRoom.hostUid)?.name ?? "l'hôte"} lance la manche suivante...`
                  : `Waiting for ${mpRoom?.seats.find((s) => s.uid === mpRoom.hostUid)?.name ?? 'the host'} to start next round...`
                : null
            }
            playAgainLabel={
              isMultiplayer
                ? fr
                  ? 'Nouvelle salle / Tournoi'
                  : 'New Room / Tournament'
                : undefined
            }
            onNextRound={handleNextRound}
            onPlayAgain={() => {
              if (isMultiplayer) {
                clearActiveMultiplayerSession();
                setMpSession(null);
                setMpRoom(null);
                setGame(null);
                setRoundStatsModalOpen(false);
                setMpLobbyOpen(true);
              } else {
                startNewMatch();
              }
            }}
            onOpenStats={
              game.status === 'GAME_OVER'
                ? () => {
                    if (isMultiplayer && mpRoom?.tournamentId) {
                      setStandingsTournamentSlug(mpRoom.tournamentId);
                    }
                    setShowStandingsModal(true);
                  }
                : undefined
            }
            onBackToTable={() => setRoundStatsModalOpen(false)}
            onQuit={() => {
              setRoundStatsModalOpen(false);
              setQuitConfirmOpen(true);
            }}
            lang={lang}
          />
        )}

      <StandingsModal
        open={showStandingsModal}
        lang={lang}
        currentHumanName={humanSetup.name}
        initialTab={standingsInitialTab}
        initialTournamentSlug={standingsTournamentSlug ?? (mpRoom?.tournamentId || null)}
        feltThemeId={feltTheme}
        isCloudSignedIn={Boolean(cloudUser?.emailVerified)}
        cupLeagues={cupLeagues}
        savedTeamNames={savedTeamNames}
        availableRoster={availableRoster}
        onSaveCupLeague={handleSaveCupLeague}
        onDeleteCupLeague={handleDeleteCupLeague}
        onPlaySoloCupMatch={handlePlaySoloCupMatch}
        onPlayMultiplayerCupMatch={handlePlayMultiplayerCupMatch}
        onPlayPassAndPlayCupMatch={handlePlayPassAndPlayCupMatch}
        onDeleteCloudMatchLog={handleDeleteCloudMatchLog}
        onClearHumanCareerStats={handleClearHumanCareerStats}
        onFullFreshStart={handleFullFreshStart}
        onClose={() => {
          setShowStandingsModal(false);
          setStandingsTournamentSlug(null);
        }}
      />
      <PassAndPlaySetupModal
        open={passAndPlaySetupOpen}
        lang={lang}
        humanSetup={humanSetup}
        customPlayers={customPlayers}
        savedTeams={savedTeamNames}
        savedPlayerPhotos={savedPlayerPhotos}
        presetMatch={passAndPlayPreset}
        onClose={() => {
          setPassAndPlaySetupOpen(false);
          setPassAndPlayPreset(null);
        }}
        onStartMatch={handleStartPassAndPlayMatch}
      />
      {isPassAndPlay && passAndPlayHandoff && game && (
        <PassAndPlayShield
          handoff={passAndPlayHandoff}
          game={game}
          lang={lang}
          onConfirmReady={handleConfirmPassAndPlayShield}
          onPartnerGoOutAnswer={handlePassAndPlayPartnerGoOutAnswer}
        />
      )}
      <AdminModal
        open={showAdminModal && canAccessAdmin}
        lang={lang}
        adminEmail={cloudUser?.email ?? null}
        adminEmailVerified={Boolean(cloudUser?.emailVerified)}
        localAdminUnlocked={localAdminUnlocked}
        onLockLocalAdmin={handleLockLocalAdmin}
        releaseInfo={releaseInfo}
        onReleaseInfoChange={setReleaseInfo}
        onRequestAdminSignIn={() => void handleSignInCloud()}
        onFullFreshStart={handleFullFreshStart}
        onClose={() => setShowAdminModal(false)}
      />
      <FeedbackModal
        open={feedbackModalOpen}
        lang={lang}
        defaultName={humanSetup.name}
        defaultEmail={cloudUser?.email ?? ''}
        onClose={() => setFeedbackModalOpen(false)}
      />
      <ThemePickerModal
        open={themeModalOpen}
        lang={lang}
        feltTheme={feltTheme}
        cardBackTheme={cardBackTheme}
        coachMode={coachMode}
        onChangeFeltTheme={handleChangeFeltTheme}
        onChangeCardBackTheme={handleChangeCardBackTheme}
        onToggleCoachMode={handleToggleCoachMode}
        onOpenSupport={() => {
          soundFx.playTap();
          setSupportModalOpen(true);
        }}
        onClose={() => setThemeModalOpen(false)}
      />
      <SupportDevelopmentModal
        open={supportModalOpen}
        lang={lang}
        onClose={() => setSupportModalOpen(false)}
      />
    </div>
  );
}
