export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs' | 'joker';

export type Rank =
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'A'
  | '2'
  | 'JOKER';

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
}

export interface Meld {
  id: string;
  rank: Rank; // Natural rank ('4'..'A')
  cards: Card[];
  bonified?: boolean;
  bonifiedBy?: string;
  bonifiedWildCard?: Card;
}

export type TeamId = 'team1' | 'team2';

export type PlayerGender = 'male' | 'female';

export type BotSkillLevel = 'beginner' | 'intermediate' | 'expert' | 'guru';

export interface HumanPlayerSetup {
  name: string;
  gender: PlayerGender;
  avatarId: string;
  customAvatarDataUrl?: string;
}

export interface SavedCustomPlayer {
  id: string;
  name: string;
  gender: PlayerGender;
  skillLevel?: BotSkillLevel;
  defaultAvatarId: string;
  isHumanProfile?: boolean;
}

export interface Player {
  id: string;
  name: string;
  gender?: PlayerGender;
  skillLevel?: BotSkillLevel;
  avatarId?: string;
  customAvatarDataUrl?: string;
  teamId: TeamId;
  isHuman: boolean;
  hand: Card[];
  foot: Card[];
  personalDeck: Card[];
  inFoot: boolean;
  hasOpened?: boolean;
  bonusEarned: boolean; // +100 when player cuts exact 22 cards
}

export type TurnPhase = 'DRAW' | 'PLAY';

export type GameStatus = 'TITLE_MENU' | 'CUT_DECK' | 'PLAYING' | 'ROUND_SUMMARY' | 'GAME_OVER';

export type Language = 'en' | 'fr' | 'es' | 'de' | 'it';

export interface PlayerCutInfo {
  playerId: string;
  playerName: string;
  teamId: TeamId;
  cutCount: number;
  bonusEarned: boolean;
}

export type TableActionType = 'pure' | 'impure' | 'open' | 'pile' | 'foot' | 'meld' | 'reshuffle' | 'bonifie';

export interface TableActionEvent {
  id: string;
  type: TableActionType;
  playerName: string;
  teamId: TeamId;
  textEn: string;
  textFr: string;
  directContinuation?: boolean;
}

export interface PlayerLeftoverInfo {
  playerId: string;
  playerName: string;
  gender?: PlayerGender;
  teamId: TeamId;
  hand: Card[];
  foot: Card[];
  penaltyPoints: number;
}

export interface TeamRoundBreakdown {
  teamId: TeamId;
  pureCount: number;
  purePoints: number;
  impureCount: number;
  impurePoints: number;
  bonusCount: number;
  bonusPoints: number;
  meldedCardsPoints: number;
  unmeldedPenaltyPoints: number;
  cartesPoints: number;
  sortiePoints: number;
  isClassique: boolean;
  roundTotal: number;
  cumulativeTotal: number;
}

export interface RoundRecord {
  roundNumber: number;
  winnerTeamId: TeamId;
  wentOutPlayerName: string;
  wentOutTeamId?: TeamId | null;
  finishReason?: 'went_out' | 'decks_exhausted';
  finishSummaryEn?: string;
  finishSummaryFr?: string;
  team1: TeamRoundBreakdown;
  team2: TeamRoundBreakdown;
  leftoverPlayers?: PlayerLeftoverInfo[];
  cut22Players?: string[];
  footOpenedPlayers?: string[];
}

export interface MatchStats {
  gamesPlayed: number;
  gamesWon: number;
  bestScore: number;
}

export type HandSortOrder = 'asc' | 'desc';

export interface PlayerHint {
  category:
    | 'draw'
    | 'go_out'
    | 'open'
    | 'complete_canasta'
    | 'foot_pickup'
    | 'build_canasta'
    | 'extend'
    | 'discard';
  titleEn: string;
  titleFr: string;
  detailEn: string;
  detailFr: string;
  cardIds: string[];
  targetMeldId?: string;
  pointsGain?: number;
}

export interface PendingGoOutRequest {
  requesterIndex: number;
  requesterName: string;
  requesterGender?: PlayerGender;
  teamId: TeamId;
}

export interface FirstPlayerCutDrawEntry {
  playerIndex: number;
  card: Card;
  rankValue: number;
}

export interface MultiplayerFirstPlayerCutAttempt {
  status: 'winner' | 'tie';
  attemptNumber: number;
  draws: FirstPlayerCutDrawEntry[];
  highestRank: Rank;
  highestValue: number;
  winnerIndex: number | null;
  tiedIndices: number[];
}

export interface MultiplayerFirstPlayerCutState {
  stage: 'AWAITING_CUTS' | 'TIE_BREAK' | 'RESOLVED';
  attemptNumber: number;
  activeContenders: number[];
  submissions: Record<string, number>;
  usedCardIdsByPlayer: Record<string, string[]>;
  lastRevealedByPlayer: Record<string, Card>;
  latestAttempt: MultiplayerFirstPlayerCutAttempt | null;
}

export interface DeckReshuffleEvent {
  id: string;
  cardsReshuffled: number;
  perPlayerCounts: [number, number, number, number];
  minPerPlayer: number;
  maxPerPlayer: number;
  reshuffleNumber: number;
  triggeredByName: string;
}

export interface BonifieEvent {
  id: string;
  playerName: string;
  partnerName: string;
  teamId: TeamId;
  rank: Rank;
  wildRank: '2' | 'JOKER';
  meldId: string;
}

export interface GameState {
  status: GameStatus;
  roundNumber: number; // 1..4
  maxRounds: number; // 4
  targetScore: number; // 10000
  players: Player[]; // [You, West/Left, Partner/North, East/Right]
  currentPlayerIndex: number; // 0..3
  turnPhase: TurnPhase;
  discardPile: Card[];
  lastDiscardedBy?: string | null;
  pileBlocked: boolean; // true if top discard is a 3
  teamOpened: Record<TeamId, boolean>;
  teamMelds: Record<TeamId, Meld[]>;
  teamScores: Record<TeamId, number>;
  teamNames?: Record<TeamId, string>;
  roundHistory: RoundRecord[];
  lastActionText: string;
  lastActionTextFr: string;
  dealerOffset?: number;
  firstRoundStarterIndex?: number;
  cutResults?: PlayerCutInfo[];
  mpCut22Submissions?: Record<string, number>;
  mpFirstPlayerCut?: MultiplayerFirstPlayerCutState | null;
  actionLog?: TableActionEvent[];
  deckReshuffleCount?: number;
  deckReshuffleEvent?: DeckReshuffleEvent | null;
  bonifieEvent?: BonifieEvent | null;
  pendingGoOutRequest?: PendingGoOutRequest | null;
  humanGoOutReply?: {
    requesterIndex: number;
    partnerName: string;
    approved: boolean;
    nonce: number;
  } | null;
}
