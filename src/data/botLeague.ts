import {
  BotSkillLevel,
  GameState,
  Player,
  PlayerGender,
  SavedCustomPlayer,
} from '../types/canasta';
import {
  DefaultPlayerProfile,
  FIXED_DEFAULT_PROFILES,
  getEffectiveDefaultProfiles,
  resolvePlayerGender,
  resolvePlayerSkill,
} from './players';
import {
  BALANCED_BOT_TEAM_SLOTS,
  BUILTIN_BOT_TEAM_SLOTS,
  buildCombinedPairTeamName,
  isLegacyNoveltyBotTeamName,
  resolveTeamDisplayName,
} from './savedTeams';
import { hasLegacyNoveltyTeamReference } from './freshStart';

export type HumanLeagueId = 'guru' | 'expert' | 'intermediate' | 'beginner' | 'mixed' | 'multiplayer';
export type TrainingLeagueId =
  | 'ai_bot_training'
  | 'balanced_teams'
  | 'all_combos'
  | 'guru'
  | 'expert'
  | 'intermediate'
  | 'beginner';
export type AnyLeagueId = HumanLeagueId | TrainingLeagueId;

export interface PlayerStatRecord {
  name: string;
  gender: PlayerGender;
  skillLevel: BotSkillLevel;
  isHuman?: boolean;
  matchesPlayed: number;
  matchesWon: number;
  matchesOTWon?: number;
  matchesOTLost?: number;
  roundsPlayed: number;
  roundsWon: number;
  canastasPure: number;
  canastasImpure: number;
  footBonuses: number;
  cut22Count: number;
  totalPoints: number;
  firstCanastaOpens: number;
  lastCanastaCloses: number;
  roundsEndedCount: number;
  footOpensCount: number;
}

export interface TeamStatRecord {
  teamName: string;
  player1Name?: string;
  player2Name?: string;
  matchesPlayed: number;
  matchesWon: number;
  matchesOTWon?: number;
  matchesOTLost?: number;
  roundsPlayed: number;
  roundsWon: number;
  canastasPure: number;
  canastasImpure: number;
  footBonuses: number;
  cut22Count: number;
  totalPoints: number;
  firstCanastaOpens: number;
  lastCanastaCloses: number;
  roundsEndedCount: number;
  footOpensCount: number;
}

/**
 * NHL-style hockey standings breakdown for any team or player record:
 * - Regulation Win (W): won in <= 4 rounds -> 2 pts
 * - Overtime Win (OTW): won in Round 5+ -> 2 pts
 * - Overtime Loss (OTL): lost in Round 5+ -> 1 pt
 * - Regulation Loss (L): lost in <= 4 rounds -> 0 pts
 * Invariant: gp === w + otw + l + otl, pts === (w + otw) * 2 + otl.
 */
export interface HockeyStandingStats {
  gp: number;
  w: number;
  otw: number;
  l: number;
  otl: number;
  totalWins: number;
  pts: number;
  ptsPct: number;
  winRate: number;
}

export function getHockeyStandingStats(rec: {
  matchesPlayed: number;
  matchesWon: number;
  matchesOTWon?: number;
  matchesOTLost?: number;
}): HockeyStandingStats {
  const gp = Math.max(0, Math.round(rec.matchesPlayed || 0));
  const totalWins = Math.min(gp, Math.max(0, Math.round(rec.matchesWon || 0)));
  const totalLosses = Math.max(0, gp - totalWins);
  const otw = Math.min(totalWins, Math.max(0, Math.round(rec.matchesOTWon || 0)));
  const w = Math.max(0, totalWins - otw);
  const otl = Math.min(totalLosses, Math.max(0, Math.round(rec.matchesOTLost || 0)));
  const l = Math.max(0, totalLosses - otl);
  const pts = totalWins * 2 + otl;
  const ptsPct = gp > 0 ? Math.round((pts / (gp * 2)) * 100) : 0;
  const winRate = gp > 0 ? Math.round((totalWins / gp) * 100) : 0;
  return { gp, w, otw, l, otl, totalWins, pts, ptsPct, winRate };
}

/**
 * NHL standings comparator (descending order when used directly):
 * PTS -> Total Wins (W+OTW) -> Regulation Wins (W) -> Card Total Points.
 */
export function compareHockeyStandingsDesc(
  a: { matchesPlayed: number; matchesWon: number; matchesOTWon?: number; matchesOTLost?: number; totalPoints: number },
  b: { matchesPlayed: number; matchesWon: number; matchesOTWon?: number; matchesOTLost?: number; totalPoints: number }
): number {
  const ha = getHockeyStandingStats(a);
  const hb = getHockeyStandingStats(b);
  if (hb.pts !== ha.pts) return hb.pts - ha.pts;
  if (hb.totalWins !== ha.totalWins) return hb.totalWins - ha.totalWins;
  if (hb.w !== ha.w) return hb.w - ha.w;
  return b.totalPoints - a.totalPoints;
}

export interface LeagueStats<TId extends string = AnyLeagueId> {
  leagueId: TId;
  teams: Record<string, TeamStatRecord>;
  players: Record<string, PlayerStatRecord>;
}

export type HumanStandingsStore = Record<HumanLeagueId, LeagueStats<HumanLeagueId>>;
export type AiTrainingStore = Record<TrainingLeagueId, LeagueStats<TrainingLeagueId>>;

/** Separate localStorage keys guarantee AI Bot Training stats and Human Standings can NEVER mix */
export const STORAGE_AI_TRAINING_KEY = 'canasta_ai_bot_training_v1';
export const STORAGE_HUMAN_STANDINGS_KEY = 'canasta_human_standings_v1';
const LEGACY_COMBINED_STANDINGS_KEY = 'canasta_iphone_standings_v1';

export const HUMAN_LEAGUE_IDS: readonly HumanLeagueId[] = [
  'beginner',
  'intermediate',
  'expert',
  'guru',
  'mixed',
  'multiplayer',
];

export const TRAINING_LEAGUE_IDS: readonly TrainingLeagueId[] = [
  'ai_bot_training',
  'balanced_teams',
  'all_combos',
  'guru',
  'expert',
  'intermediate',
  'beginner',
];

export const SKILL_COMBO_ORDER: readonly string[] = [
  'Guru + Guru',
  'Guru + Expert',
  'Guru + Intermediate',
  'Guru + Beginner',
  'Expert + Expert',
  'Expert + Intermediate',
  'Expert + Beginner',
  'Intermediate + Intermediate',
  'Intermediate + Beginner',
  'Beginner + Beginner',
];

const SKILL_COMBO_SET = new Set<string>(SKILL_COMBO_ORDER);

const SKILL_TIER_RANK: Record<BotSkillLevel, number> = {
  guru: 0,
  expert: 1,
  intermediate: 2,
  beginner: 3,
};

const SKILL_DISPLAY_NAME: Record<BotSkillLevel, string> = {
  guru: 'Guru',
  expert: 'Expert',
  intermediate: 'Intermediate',
  beginner: 'Beginner',
};

export function getSkillComboLabel(a: BotSkillLevel, b: BotSkillLevel): string {
  if (SKILL_TIER_RANK[a] <= SKILL_TIER_RANK[b]) {
    return `${SKILL_DISPLAY_NAME[a]} + ${SKILL_DISPLAY_NAME[b]}`;
  }
  return `${SKILL_DISPLAY_NAME[b]} + ${SKILL_DISPLAY_NAME[a]}`;
}

/**
 * Resolves the canonical skill-tier combo label (e.g. "Guru + Beginner") for a team stat record,
 * supporting both combo-labeled records (all_combos) and player-named records (balanced_teams / ai_bot_training).
 */
export function resolveTeamSkillComboLabel(
  team: Pick<TeamStatRecord, 'teamName' | 'player1Name' | 'player2Name'>
): string | null {
  if (SKILL_COMBO_SET.has(team.teamName)) {
    return team.teamName;
  }
  if (!team.player1Name || !team.player2Name) return null;
  const profiles = getEffectiveDefaultProfiles();
  const findSkill = (name: string): BotSkillLevel | null => {
    const norm = name.trim().toLowerCase();
    const match =
      profiles.find((p) => p.name.trim().toLowerCase() === norm) ??
      FIXED_DEFAULT_PROFILES.find((p) => p.name.trim().toLowerCase() === norm);
    return match ? match.skillLevel : null;
  };
  const s1 = findSkill(team.player1Name);
  const s2 = findSkill(team.player2Name);
  if (!s1 || !s2) return null;
  return getSkillComboLabel(s1, s2);
}

const LEGACY_REMOVED_BOT_NAMES = new Set([
  'ace ventura',
  'chip stacker',
  'bella donna-draw',
  'victoria secret-hand',
  'drew a. three',
  'rusty shuffles',
  'carrie the-team',
  'hope for-wilds',
  'phil mcdiscard',
  'noah meld',
  'penny ante',
  'barb wire-discard',
  'aurelius master',
  'kenji pro',
  'gerald novice',
]);

export interface BotLeagueTeamPair {
  teamId: string;
  teamName: string;
  p1: DefaultPlayerProfile;
  p2: DefaultPlayerProfile;
  targetLeague: Exclude<TrainingLeagueId, 'ai_bot_training'>;
}

interface BotSimTraits {
  skillRating: number;
  pureRate: number;
  impureRate: number;
  footOpenProb: number;
  footBonusProb: number;
  cut22Prob: number;
  openSpeed: number;
  closeSkill: number;
}

/**
 * Distinct per-bot playstyle profiles across the 16 avatars so teammates and
 * skill tiers produce genuinely realistic, non-identical Canasta statistics.
 */
const BOT_TRAITS_BY_SLOT: readonly BotSimTraits[] = [
  // Guru (slots 0..3)
  { skillRating: 0.94, pureRate: 0.78, impureRate: 1.06, footOpenProb: 0.91, footBonusProb: 0.48, cut22Prob: 0.056, openSpeed: 1.38, closeSkill: 1.42 },
  { skillRating: 0.91, pureRate: 0.70, impureRate: 1.15, footOpenProb: 0.88, footBonusProb: 0.44, cut22Prob: 0.049, openSpeed: 1.28, closeSkill: 1.34 },
  { skillRating: 0.93, pureRate: 0.75, impureRate: 1.08, footOpenProb: 0.90, footBonusProb: 0.50, cut22Prob: 0.053, openSpeed: 1.35, closeSkill: 1.38 },
  { skillRating: 0.89, pureRate: 0.68, impureRate: 1.12, footOpenProb: 0.86, footBonusProb: 0.43, cut22Prob: 0.046, openSpeed: 1.24, closeSkill: 1.30 },

  // Expert (slots 4..7)
  { skillRating: 0.79, pureRate: 0.57, impureRate: 0.95, footOpenProb: 0.80, footBonusProb: 0.39, cut22Prob: 0.045, openSpeed: 1.10, closeSkill: 1.12 },
  { skillRating: 0.76, pureRate: 0.51, impureRate: 1.01, footOpenProb: 0.77, footBonusProb: 0.35, cut22Prob: 0.041, openSpeed: 1.04, closeSkill: 1.06 },
  { skillRating: 0.77, pureRate: 0.54, impureRate: 0.92, footOpenProb: 0.78, footBonusProb: 0.41, cut22Prob: 0.044, openSpeed: 1.08, closeSkill: 1.08 },
  { skillRating: 0.74, pureRate: 0.48, impureRate: 0.96, footOpenProb: 0.75, footBonusProb: 0.34, cut22Prob: 0.038, openSpeed: 0.99, closeSkill: 1.01 },

  // Intermediate (slots 8..11)
  { skillRating: 0.57, pureRate: 0.37, impureRate: 0.72, footOpenProb: 0.64, footBonusProb: 0.29, cut22Prob: 0.036, openSpeed: 0.78, closeSkill: 0.76 },
  { skillRating: 0.53, pureRate: 0.31, impureRate: 0.77, footOpenProb: 0.60, footBonusProb: 0.26, cut22Prob: 0.032, openSpeed: 0.72, closeSkill: 0.71 },
  { skillRating: 0.55, pureRate: 0.34, impureRate: 0.69, footOpenProb: 0.62, footBonusProb: 0.31, cut22Prob: 0.035, openSpeed: 0.75, closeSkill: 0.74 },
  { skillRating: 0.51, pureRate: 0.29, impureRate: 0.73, footOpenProb: 0.58, footBonusProb: 0.24, cut22Prob: 0.030, openSpeed: 0.69, closeSkill: 0.67 },

  // Beginner (slots 12..15)
  { skillRating: 0.34, pureRate: 0.19, impureRate: 0.49, footOpenProb: 0.46, footBonusProb: 0.20, cut22Prob: 0.027, openSpeed: 0.45, closeSkill: 0.44 },
  { skillRating: 0.30, pureRate: 0.15, impureRate: 0.53, footOpenProb: 0.41, footBonusProb: 0.17, cut22Prob: 0.024, openSpeed: 0.40, closeSkill: 0.39 },
  { skillRating: 0.32, pureRate: 0.17, impureRate: 0.46, footOpenProb: 0.43, footBonusProb: 0.21, cut22Prob: 0.026, openSpeed: 0.42, closeSkill: 0.41 },
  { skillRating: 0.28, pureRate: 0.13, impureRate: 0.48, footOpenProb: 0.38, footBonusProb: 0.15, cut22Prob: 0.022, openSpeed: 0.36, closeSkill: 0.35 },
];

const BOT_TEAM_CONFIGS: readonly {
  teamId: string;
  slot1: number;
  slot2: number;
  targetLeague: Exclude<TrainingLeagueId, 'ai_bot_training'>;
}[] = BUILTIN_BOT_TEAM_SLOTS.map((slot) => ({
  teamId: slot.id,
  slot1: slot.slot1,
  slot2: slot.slot2,
  targetLeague: slot.skillLevel,
}));

/**
 * 7-round Berger circle-method round-robin schedule for 8 teams (indices 0..7).
 */
const EIGHT_TEAM_SCHEDULE: readonly (readonly [number, number])[] = [
  [0, 7], [1, 6], [2, 5], [3, 4],
  [0, 6], [7, 5], [1, 4], [2, 3],
  [0, 5], [6, 4], [7, 3], [1, 2],
  [0, 4], [5, 3], [6, 2], [7, 1],
  [0, 3], [4, 2], [5, 1], [6, 7],
  [0, 2], [3, 1], [4, 7], [5, 6],
  [0, 1], [2, 7], [3, 6], [4, 5],
];

export function getActiveBotLeagueTeamPairs(): BotLeagueTeamPair[] {
  const effectiveProfiles = getEffectiveDefaultProfiles();
  return BOT_TEAM_CONFIGS.map((cfg) => {
    const p1 = effectiveProfiles[cfg.slot1];
    const p2 = effectiveProfiles[cfg.slot2];
    return {
      teamId: cfg.teamId,
      teamName: buildCombinedPairTeamName(p1.name, p2.name),
      p1,
      p2,
      targetLeague: cfg.targetLeague,
    };
  });
}

/**
 * Returns the 8 Balanced Mixed-Skill Bot Teams (4 Guru + Beginner & 4 Expert + Intermediate,
 * 1 Male + 1 Female each) so all 16 bots compete on nearly equal-strength teams.
 */
export function getBalancedBotLeagueTeamPairs(): BotLeagueTeamPair[] {
  const effectiveProfiles = getEffectiveDefaultProfiles();
  return BALANCED_BOT_TEAM_SLOTS.map((cfg) => {
    const p1 = effectiveProfiles[cfg.slot1];
    const p2 = effectiveProfiles[cfg.slot2];
    return {
      teamId: cfg.id,
      teamName: buildCombinedPairTeamName(p1.name, p2.name),
      p1,
      p2,
      targetLeague: 'balanced_teams',
    };
  });
}

/**
 * 1-factorization of K_16 via the circle method:
 * Produces 15 perfect-matching rounds × 8 disjoint 2-player teams = 120 unique pairings.
 * Every unordered bot pair {i, j} (0 <= i < j <= 15) appears exactly once across the 15 rounds,
 * and every bot appears exactly once per round (zero self-matches).
 */
export function buildAllComboPairingRounds(): (readonly [number, number])[][] {
  const rounds: (readonly [number, number])[][] = [];
  for (let r = 0; r < 15; r++) {
    const pairs: [number, number][] = [];
    pairs.push([0, 1 + r]);
    for (let k = 1; k <= 7; k++) {
      const a = 1 + ((r + k) % 15);
      const b = 1 + ((r + 15 - k) % 15);
      pairs.push(a < b ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
  }
  return rounds;
}

const ALL_COMBO_PAIRING_ROUNDS = buildAllComboPairingRounds();

export function getAllComboTeamPairs(): BotLeagueTeamPair[] {
  const effectiveProfiles = getEffectiveDefaultProfiles();
  const pairs: BotLeagueTeamPair[] = [];
  for (let i = 0; i < effectiveProfiles.length; i++) {
    for (let j = i + 1; j < effectiveProfiles.length; j++) {
      const p1 = effectiveProfiles[i];
      const p2 = effectiveProfiles[j];
      pairs.push({
        teamId: `combo_${p1.slotIndex}_${p2.slotIndex}`,
        teamName: getSkillComboLabel(p1.skillLevel, p2.skillLevel),
        p1,
        p2,
        targetLeague: 'all_combos',
      });
    }
  }
  return pairs;
}

function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleSmallCount(mean: number, rng: () => number): number {
  const clamped = Math.max(0.02, mean);
  const limit = Math.exp(-clamped);
  let k = 0;
  let p = 1;
  while (k < 4) {
    p *= rng();
    if (p <= limit) break;
    k += 1;
  }
  return k;
}

function pickWeightedIndex(weights: readonly number[], rng: () => number): number {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  if (total <= 0) return Math.floor(rng() * weights.length);
  let roll = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return i;
  }
  return weights.length - 1;
}

function createEmptyTeamRecord(teamName: string, p1Name: string, p2Name: string): TeamStatRecord {
  return {
    teamName,
    player1Name: p1Name,
    player2Name: p2Name,
    matchesPlayed: 0,
    matchesWon: 0,
    matchesOTWon: 0,
    matchesOTLost: 0,
    roundsPlayed: 0,
    roundsWon: 0,
    canastasPure: 0,
    canastasImpure: 0,
    footBonuses: 0,
    cut22Count: 0,
    totalPoints: 0,
    firstCanastaOpens: 0,
    lastCanastaCloses: 0,
    roundsEndedCount: 0,
    footOpensCount: 0,
  };
}

function createEmptyPlayerRecord(
  name: string,
  gender: PlayerGender,
  skillLevel: BotSkillLevel,
  isHuman = false
): PlayerStatRecord {
  return {
    name,
    gender,
    skillLevel,
    isHuman,
    matchesPlayed: 0,
    matchesWon: 0,
    matchesOTWon: 0,
    matchesOTLost: 0,
    roundsPlayed: 0,
    roundsWon: 0,
    canastasPure: 0,
    canastasImpure: 0,
    footBonuses: 0,
    cut22Count: 0,
    totalPoints: 0,
    firstCanastaOpens: 0,
    lastCanastaCloses: 0,
    roundsEndedCount: 0,
    footOpensCount: 0,
  };
}

function ensureTeamAndPlayers<TId extends string>(
  league: LeagueStats<TId>,
  tp: BotLeagueTeamPair
): {
  team: TeamStatRecord;
  p1: PlayerStatRecord;
  p2: PlayerStatRecord;
} {
  if (!league.teams[tp.teamId]) {
    league.teams[tp.teamId] = createEmptyTeamRecord(tp.teamName, tp.p1.name, tp.p2.name);
  }
  const team = league.teams[tp.teamId];
  team.teamName = tp.teamName;
  team.player1Name = tp.p1.name;
  team.player2Name = tp.p2.name;

  if (!league.players[tp.p1.name]) {
    league.players[tp.p1.name] = createEmptyPlayerRecord(
      tp.p1.name,
      tp.p1.gender,
      tp.p1.skillLevel,
      false
    );
  }
  const p1 = league.players[tp.p1.name];
  p1.gender = tp.p1.gender;
  p1.skillLevel = tp.p1.skillLevel;
  p1.isHuman = false;

  if (!league.players[tp.p2.name]) {
    league.players[tp.p2.name] = createEmptyPlayerRecord(
      tp.p2.name,
      tp.p2.gender,
      tp.p2.skillLevel,
      false
    );
  }
  const p2 = league.players[tp.p2.name];
  p2.gender = tp.p2.gender;
  p2.skillLevel = tp.p2.skillLevel;
  p2.isHuman = false;

  return { team, p1, p2 };
}

/**
 * Simulates one realistic 4-round Rimouski Hand & Foot Canasta match between two
 * 2-player bot teams and updates both team and individual player records in `league`.
 */
function simulateHeadToHeadMatch<TId extends string>(
  league: LeagueStats<TId>,
  teamA: BotLeagueTeamPair,
  teamB: BotLeagueTeamPair,
  rng: () => number,
  onBotWin?: (skill: BotSkillLevel) => void
): void {
  const recA = ensureTeamAndPlayers(league, teamA);
  const recB = ensureTeamAndPlayers(league, teamB);

  const profiles = [teamA.p1, teamA.p2, teamB.p1, teamB.p2];
  const playerRecs = [recA.p1, recA.p2, recB.p1, recB.p2];
  const traits = profiles.map((p) => BOT_TRAITS_BY_SLOT[p.slotIndex] ?? BOT_TRAITS_BY_SLOT[8]);

  let teamAMatchPts = 0;
  let teamBMatchPts = 0;
  let teamARoundsWon = 0;
  let teamBRoundsWon = 0;
  let roundsPlayed = 0;

  const TARGET_SCORE = 10000;
  const MAX_SIM_ROUNDS = 10;
  let maxRounds = 4;

  for (let round = 0; round < maxRounds && round < MAX_SIM_ROUNDS; round++) {
    roundsPlayed += 1;
    const thresholdFactor = Math.max(0.8, 1 - Math.min(round, 4) * 0.04);

    const rPure = [0, 0, 0, 0];
    const rImpure = [0, 0, 0, 0];
    const rFootOpen = [0, 0, 0, 0];
    const rFootBonus = [0, 0, 0, 0];
    const rCut22 = [0, 0, 0, 0];

    for (let i = 0; i < 4; i++) {
      const tr = traits[i];
      const partnerTr = traits[i % 2 === 0 ? i + 1 : i - 1];
      const partnerDiff = partnerTr.skillRating - tr.skillRating;
      const synergyMult = 1 + Math.max(-0.08, Math.min(0.18, partnerDiff * 0.28));

      if (rng() < tr.cut22Prob) rCut22[i] = 1;

      const footProb = Math.min(0.97, Math.max(0.25, tr.footOpenProb * synergyMult * (0.96 + 0.08 * thresholdFactor)));
      const openedFoot = rng() < footProb;
      if (openedFoot) {
        rFootOpen[i] = 1;
        if (rng() < Math.min(0.7, tr.footBonusProb * (0.95 + 0.05 * synergyMult))) rFootBonus[i] = 1;
      }

      const handBoost = openedFoot ? 1.18 : 0.62;
      rPure[i] = sampleSmallCount(tr.pureRate * synergyMult * handBoost * thresholdFactor, rng);
      rImpure[i] = sampleSmallCount(tr.impureRate * synergyMult * handBoost * thresholdFactor, rng);
    }

    const canastaCounts = [
      rPure[0] + rImpure[0],
      rPure[1] + rImpure[1],
      rPure[2] + rImpure[2],
      rPure[3] + rImpure[3],
    ];
    const totalRoundCanastas =
      canastaCounts[0] + canastaCounts[1] + canastaCounts[2] + canastaCounts[3];

    let firstCanastaIdx = -1;
    let lastCanastaIdx = -1;
    if (totalRoundCanastas > 0) {
      const firstWeights = canastaCounts.map((c, i) => (c > 0 ? c * traits[i].openSpeed : 0));
      firstCanastaIdx = pickWeightedIndex(firstWeights, rng);

      const lastWeights = canastaCounts.map((c, i) =>
        c > 0 ? c * traits[i].closeSkill * (rFootOpen[i] ? 1.35 : 0.65) : 0
      );
      lastCanastaIdx = pickWeightedIndex(lastWeights, rng);
    }

    const teamAEligible = rPure[0] + rPure[1] >= 1 && rImpure[0] + rImpure[1] >= 1;
    const teamBEligible = rPure[2] + rPure[3] >= 1 && rImpure[2] + rImpure[3] >= 1;

    const goOutWeights = [
      teamAEligible && rFootOpen[0] ? traits[0].closeSkill * (1 + 0.25 * canastaCounts[0]) : 0,
      teamAEligible && rFootOpen[1] ? traits[1].closeSkill * (1 + 0.25 * canastaCounts[1]) : 0,
      teamBEligible && rFootOpen[2] ? traits[2].closeSkill * (1 + 0.25 * canastaCounts[2]) : 0,
      teamBEligible && rFootOpen[3] ? traits[3].closeSkill * (1 + 0.25 * canastaCounts[3]) : 0,
    ];
    const goOutSum = goOutWeights[0] + goOutWeights[1] + goOutWeights[2] + goOutWeights[3];
    let wentOutIdx = -1;
    if (goOutSum > 0) {
      wentOutIdx = pickWeightedIndex(goOutWeights, rng);
      if (lastCanastaIdx !== wentOutIdx && canastaCounts[wentOutIdx] > 0 && rng() < 0.55) {
        lastCanastaIdx = wentOutIdx;
      }
    } else if (totalRoundCanastas > 0 && rng() < 0.35) {
      const fallbackWeights = traits.map((tr, i) => (rFootOpen[i] ? tr.closeSkill : 0));
      if (fallbackWeights[0] + fallbackWeights[1] + fallbackWeights[2] + fallbackWeights[3] > 0) {
        wentOutIdx = pickWeightedIndex(fallbackWeights, rng);
      }
    }

    const rPts = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const tr = traits[i];
      const partnerTr = traits[i % 2 === 0 ? i + 1 : i - 1];
      const partnerDiff = partnerTr.skillRating - tr.skillRating;
      const effectiveSkill = Math.min(0.99, Math.max(0.22, tr.skillRating + partnerDiff * 0.14));

      const canastaBonus = rPure[i] * 500 + rImpure[i] * 300;
      const footPts = rFootBonus[i] * 100;
      const cutPts = rCut22[i] * 100;
      const outBonus = wentOutIdx === i ? 200 : 0;
      const meldedCardPts = Math.round(
        (120 + canastaCounts[i] * 95 + (rFootOpen[i] ? 110 : 30)) *
          (0.65 + effectiveSkill * 0.55 + (rng() - 0.5) * 0.28)
      );
      const penaltyPts =
        wentOutIdx === i
          ? 0
          : Math.round(
              (rFootOpen[i] ? 95 : 275) *
                (1.35 - effectiveSkill * 0.65) *
                (0.7 + rng() * 0.6)
            );
      rPts[i] = Math.max(
        -350,
        canastaBonus + footPts + cutPts + outBonus + meldedCardPts - penaltyPts
      );
    }

    const teamARoundScore = rPts[0] + rPts[1];
    const teamBRoundScore = rPts[2] + rPts[3];
    teamAMatchPts += teamARoundScore;
    teamBMatchPts += teamBRoundScore;

    const teamAWonRound =
      teamARoundScore > teamBRoundScore ||
      (teamARoundScore === teamBRoundScore && rng() < 0.5);
    if (teamAWonRound) {
      teamARoundsWon += 1;
    } else {
      teamBRoundsWon += 1;
    }

    for (let i = 0; i < 4; i++) {
      const pRec = playerRecs[i];
      pRec.canastasPure += rPure[i];
      pRec.canastasImpure += rImpure[i];
      pRec.footOpensCount += rFootOpen[i];
      pRec.footBonuses += rFootBonus[i];
      pRec.cut22Count += rCut22[i];
      if (firstCanastaIdx === i) pRec.firstCanastaOpens += 1;
      if (lastCanastaIdx === i) pRec.lastCanastaCloses += 1;
      if (wentOutIdx === i) pRec.roundsEndedCount += 1;
      pRec.totalPoints += rPts[i];
    }

    recA.team.canastasPure += rPure[0] + rPure[1];
    recA.team.canastasImpure += rImpure[0] + rImpure[1];
    recA.team.footOpensCount += rFootOpen[0] + rFootOpen[1];
    recA.team.footBonuses += rFootBonus[0] + rFootBonus[1];
    recA.team.cut22Count += rCut22[0] + rCut22[1];
    if (firstCanastaIdx === 0 || firstCanastaIdx === 1) recA.team.firstCanastaOpens += 1;
    if (lastCanastaIdx === 0 || lastCanastaIdx === 1) recA.team.lastCanastaCloses += 1;
    if (wentOutIdx === 0 || wentOutIdx === 1) recA.team.roundsEndedCount += 1;
    recA.team.totalPoints += teamARoundScore;

    recB.team.canastasPure += rPure[2] + rPure[3];
    recB.team.canastasImpure += rImpure[2] + rImpure[3];
    recB.team.footOpensCount += rFootOpen[2] + rFootOpen[3];
    recB.team.footBonuses += rFootBonus[2] + rFootBonus[3];
    recB.team.cut22Count += rCut22[2] + rCut22[3];
    if (firstCanastaIdx === 2 || firstCanastaIdx === 3) recB.team.firstCanastaOpens += 1;
    if (lastCanastaIdx === 2 || lastCanastaIdx === 3) recB.team.lastCanastaCloses += 1;
    if (wentOutIdx === 2 || wentOutIdx === 3) recB.team.roundsEndedCount += 1;
    recB.team.totalPoints += teamBRoundScore;

    // Live Rimouski rule: match ends as soon as a team reaches 10,000+ points (and isn't tied);
    // if Round 4 finishes with neither team at 10,000 pts (or tied), play an overtime round (Round 5+).
    const reachedTarget = teamAMatchPts >= TARGET_SCORE || teamBMatchPts >= TARGET_SCORE;
    const isTied = teamAMatchPts === teamBMatchPts;
    if (reachedTarget && !isTied) {
      break;
    }
    if (round + 1 === maxRounds && (!reachedTarget || isTied) && maxRounds < MAX_SIM_ROUNDS) {
      // Rimouski overtime: unlock Round 5 if under 10,000 after Round 4, or another round if still tied
      if (maxRounds === 4 || isTied) {
        maxRounds += 1;
      }
    }
  }

  const teamAWonMatch =
    teamAMatchPts > teamBMatchPts ||
    (teamAMatchPts === teamBMatchPts && teamARoundsWon >= teamBRoundsWon);
  const isOvertime = roundsPlayed > 4;

  recA.team.matchesPlayed += 1;
  recA.team.roundsPlayed += roundsPlayed;
  recA.team.roundsWon += teamARoundsWon;
  if (teamAWonMatch) {
    recA.team.matchesWon += 1;
    if (isOvertime) recA.team.matchesOTWon = (recA.team.matchesOTWon ?? 0) + 1;
  } else if (isOvertime) {
    recA.team.matchesOTLost = (recA.team.matchesOTLost ?? 0) + 1;
  }

  recB.team.matchesPlayed += 1;
  recB.team.roundsPlayed += roundsPlayed;
  recB.team.roundsWon += teamBRoundsWon;
  if (!teamAWonMatch) {
    recB.team.matchesWon += 1;
    if (isOvertime) recB.team.matchesOTWon = (recB.team.matchesOTWon ?? 0) + 1;
  } else if (isOvertime) {
    recB.team.matchesOTLost = (recB.team.matchesOTLost ?? 0) + 1;
  }

  for (const pRec of [recA.p1, recA.p2]) {
    pRec.matchesPlayed += 1;
    pRec.roundsPlayed += roundsPlayed;
    pRec.roundsWon += teamARoundsWon;
    if (teamAWonMatch) {
      pRec.matchesWon += 1;
      if (isOvertime) pRec.matchesOTWon = (pRec.matchesOTWon ?? 0) + 1;
      onBotWin?.(pRec.skillLevel);
    } else if (isOvertime) {
      pRec.matchesOTLost = (pRec.matchesOTLost ?? 0) + 1;
    }
  }

  for (const pRec of [recB.p1, recB.p2]) {
    pRec.matchesPlayed += 1;
    pRec.roundsPlayed += roundsPlayed;
    pRec.roundsWon += teamBRoundsWon;
    if (!teamAWonMatch) {
      pRec.matchesWon += 1;
      if (isOvertime) pRec.matchesOTWon = (pRec.matchesOTWon ?? 0) + 1;
      onBotWin?.(pRec.skillLevel);
    } else if (isOvertime) {
      pRec.matchesOTLost = (pRec.matchesOTLost ?? 0) + 1;
    }
  }
}

function isLegacyBotName(name?: string | null): boolean {
  if (!name) return false;
  return LEGACY_REMOVED_BOT_NAMES.has(name.trim().toLowerCase());
}

function hasFlatBuggedSimulationData<TId extends string>(league?: LeagueStats<TId> | null): boolean {
  if (!league) return false;
  const teams = Object.values(league.teams || {});
  if (teams.length === 0) return false;
  return teams.every(
    (tm) =>
      tm.matchesPlayed >= 10 &&
      tm.firstCanastaOpens === tm.matchesPlayed &&
      tm.lastCanastaCloses === tm.matchesPlayed &&
      tm.roundsEndedCount === tm.matchesPlayed &&
      tm.footOpensCount === tm.matchesPlayed
  );
}

/* ============================================================================
 * 1. ADMIN AI BOT TRAINING STORE (Strictly Isolated From Human Standings)
 * ========================================================================== */

export function createEmptyAiTrainingStore(): AiTrainingStore {
  return {
    ai_bot_training: { leagueId: 'ai_bot_training', teams: {}, players: {} },
    balanced_teams: { leagueId: 'balanced_teams', teams: {}, players: {} },
    all_combos: { leagueId: 'all_combos', teams: {}, players: {} },
    guru: { leagueId: 'guru', teams: {}, players: {} },
    expert: { leagueId: 'expert', teams: {}, players: {} },
    intermediate: { leagueId: 'intermediate', teams: {}, players: {} },
    beginner: { leagueId: 'beginner', teams: {}, players: {} },
  };
}

export function buildInitialAiBotTrainingLeague(): LeagueStats<TrainingLeagueId> {
  const empty = createEmptyAiTrainingStore();
  const seededRng = createSeededRng(20261222);
  const simulated = runBotTrainingSimulationOnStore(empty, 1000, false, undefined, seededRng);
  return simulated.ai_bot_training;
}

export function buildInitialAllCombosLeague(): LeagueStats<TrainingLeagueId> {
  const empty = createEmptyAiTrainingStore();
  const seededRng = createSeededRng(20261223);
  const simulated = runAllCombosSimulationOnStore(empty, 10, undefined, seededRng);
  return simulated.all_combos;
}

export function createDefaultAiTrainingStore(): AiTrainingStore {
  return createEmptyAiTrainingStore();
}

export function sanitizeAiTrainingStore(
  rawStore: Partial<AiTrainingStore> & { ai_bot_league?: LeagueStats<string> } | null | undefined
): {
  store: AiTrainingStore;
  migrated: boolean;
} {
  if (!rawStore || typeof rawStore !== 'object') {
    return { store: createDefaultAiTrainingStore(), migrated: true };
  }

  let migrated = false;
  const effectiveProfiles = getEffectiveDefaultProfiles();
  const validBotNames = new Set(effectiveProfiles.map((p) => p.name.toLowerCase()));
  const baseToEffective = new Map<string, DefaultPlayerProfile>();
  for (let i = 0; i < FIXED_DEFAULT_PROFILES.length; i++) {
    baseToEffective.set(FIXED_DEFAULT_PROFILES[i].name.toLowerCase(), effectiveProfiles[i]);
    baseToEffective.set(effectiveProfiles[i].name.toLowerCase(), effectiveProfiles[i]);
  }

  const nextStore = createEmptyAiTrainingStore();

  for (const leagueId of TRAINING_LEAGUE_IDS) {
    const incoming =
      leagueId === 'ai_bot_training'
        ? (rawStore.ai_bot_training ?? rawStore.ai_bot_league)
        : rawStore[leagueId];

    if (!incoming || typeof incoming !== 'object') {
      migrated = true;
      continue;
    }

    if (hasFlatBuggedSimulationData(incoming)) {
      migrated = true;
      continue;
    }

    const cleanTeams: Record<string, TeamStatRecord> = {};
    const cleanPlayers: Record<string, PlayerStatRecord> = {};

    for (const [k, tm] of Object.entries(incoming.teams || {})) {
      if (!tm || typeof tm !== 'object') continue;
      if (isLegacyBotName(tm.player1Name) || isLegacyBotName(tm.player2Name)) {
        migrated = true;
        continue;
      }
      const p1Mapped = tm.player1Name
        ? baseToEffective.get(tm.player1Name.trim().toLowerCase())?.name ?? tm.player1Name
        : tm.player1Name;
      const p2Mapped = tm.player2Name
        ? baseToEffective.get(tm.player2Name.trim().toLowerCase())?.name ?? tm.player2Name
        : tm.player2Name;
      if (
        !p1Mapped ||
        !p2Mapped ||
        !validBotNames.has(p1Mapped.toLowerCase()) ||
        !validBotNames.has(p2Mapped.toLowerCase())
      ) {
        migrated = true;
        continue;
      }
      const nextTeamName =
        isLegacyNoveltyBotTeamName(tm.teamName) ||
        p1Mapped !== tm.player1Name ||
        p2Mapped !== tm.player2Name
          ? buildCombinedPairTeamName(p1Mapped, p2Mapped)
          : tm.teamName;
      if (
        p1Mapped !== tm.player1Name ||
        p2Mapped !== tm.player2Name ||
        nextTeamName !== tm.teamName
      ) {
        migrated = true;
      }
      cleanTeams[k] = {
        ...tm,
        teamName: nextTeamName,
        player1Name: p1Mapped,
        player2Name: p2Mapped,
      };
    }

    for (const [, pl] of Object.entries(incoming.players || {})) {
      if (!pl || typeof pl !== 'object' || !pl.name) continue;
      if (isLegacyBotName(pl.name)) {
        migrated = true;
        continue;
      }
      const mappedProfile = baseToEffective.get(pl.name.trim().toLowerCase());
      const resolvedName = mappedProfile?.name ?? pl.name;
      if (!validBotNames.has(resolvedName.toLowerCase())) {
        migrated = true;
        continue;
      }
      if (resolvedName !== pl.name) {
        migrated = true;
      }
      cleanPlayers[resolvedName] = {
        ...pl,
        name: resolvedName,
        isHuman: false,
        gender: mappedProfile?.gender ?? pl.gender,
        skillLevel: mappedProfile?.skillLevel ?? pl.skillLevel,
      };
    }

    nextStore[leagueId] = {
      leagueId,
      teams: cleanTeams,
      players: cleanPlayers,
    };
  }

  const incomingMain = rawStore.ai_bot_training ?? rawStore.ai_bot_league;
  const incomingMainHadEntries = Boolean(
    incomingMain &&
      (Object.keys(incomingMain.players || {}).length > 0 ||
        Object.keys(incomingMain.teams || {}).length > 0)
  );
  const incomingMainHadLegacy =
    incomingMain &&
    (Object.keys(incomingMain.players || {}).some((n) => isLegacyBotName(n)) ||
      Object.values(incomingMain.teams || {}).some(
        (t) =>
          isLegacyBotName(t?.player1Name) ||
          isLegacyBotName(t?.player2Name) ||
          isLegacyNoveltyBotTeamName(t?.teamName ?? '')
      ));

  if (
    !incomingMain ||
    incomingMainHadLegacy ||
    hasFlatBuggedSimulationData(incomingMain) ||
    (incomingMainHadEntries && Object.keys(nextStore.ai_bot_training.players).length === 0)
  ) {
    nextStore.ai_bot_training = { leagueId: 'ai_bot_training', teams: {}, players: {} };
    migrated = true;
  }

  const incomingBalanced = rawStore.balanced_teams;
  const incomingBalancedHadEntries = Boolean(
    incomingBalanced &&
      (Object.keys(incomingBalanced.players || {}).length > 0 ||
        Object.keys(incomingBalanced.teams || {}).length > 0)
  );
  if (
    incomingBalanced === undefined ||
    incomingMainHadLegacy ||
    (incomingBalancedHadEntries && Object.keys(nextStore.balanced_teams.players).length === 0)
  ) {
    nextStore.balanced_teams = { leagueId: 'balanced_teams', teams: {}, players: {} };
    migrated = true;
  }

  const incomingAllCombos = rawStore.all_combos;
  const incomingAllCombosHadEntries = Boolean(
    incomingAllCombos &&
      (Object.keys(incomingAllCombos.players || {}).length > 0 ||
        Object.keys(incomingAllCombos.teams || {}).length > 0)
  );

  if (
    incomingAllCombos === undefined ||
    incomingMainHadLegacy ||
    (incomingAllCombosHadEntries && Object.keys(nextStore.all_combos.players).length === 0)
  ) {
    nextStore.all_combos = { leagueId: 'all_combos', teams: {}, players: {} };
    migrated = true;
  }

  return { store: nextStore, migrated };
}

export function saveAiTrainingStore(store: AiTrainingStore): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_AI_TRAINING_KEY, JSON.stringify(store));
    }
  } catch {
    // quota
  }
}

export function loadAiTrainingStore(): AiTrainingStore {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_AI_TRAINING_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AiTrainingStore>;
        const { store, migrated } = sanitizeAiTrainingStore(parsed);
        if (migrated) saveAiTrainingStore(store);
        return store;
      }
      // One-time migration from legacy combined key (importing ONLY the bot training league)
      const legacyRaw = localStorage.getItem(LEGACY_COMBINED_STANDINGS_KEY);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw) as { ai_bot_league?: LeagueStats<string> };
        const { store } = sanitizeAiTrainingStore({
          ai_bot_training: legacyParsed.ai_bot_league
            ? { ...legacyParsed.ai_bot_league, leagueId: 'ai_bot_training' }
            : undefined,
        });
        saveAiTrainingStore(store);
        return store;
      }
    }
  } catch {
    // fallback
  }
  const defaults = createDefaultAiTrainingStore();
  saveAiTrainingStore(defaults);
  return defaults;
}

export const MAX_BOT_SIM_COUNT = 9999;

/**
 * Strips non-digits and limits input to 4 digits (0..9999) while preserving an empty string
 * so users on mobile/desktop can freely clear the field before typing a new number.
 */
export function sanitizeBotSimCountDraft(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 4);
}

/**
 * Parses a bot simulator input draft into a valid count in [1, 9999], or null while empty/zero.
 */
export function parseBotSimCountDraft(draft: string): number | null {
  const digits = sanitizeBotSimCountDraft(draft);
  if (!digits) return null;
  const parsed = parseInt(digits, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return null;
  return Math.min(MAX_BOT_SIM_COUNT, parsed);
}

export function runBotTrainingSimulationOnStore(
  inputStore: AiTrainingStore,
  numGames = 1,
  simulateTierSparring = false,
  onBotWin?: (skill: BotSkillLevel) => void,
  rng: () => number = Math.random
): AiTrainingStore {
  const { store } = sanitizeAiTrainingStore(inputStore);
  const teamPairs = getActiveBotLeagueTeamPairs();
  const totalRuns = Math.max(1, Math.min(MAX_BOT_SIM_COUNT, Math.floor(numGames) || 1));

  for (let roundIdx = 0; roundIdx < totalRuns; roundIdx++) {
    const scheduleOffset = (roundIdx % 7) * 4;
    for (let m = 0; m < 4; m++) {
      const [idxA, idxB] = EIGHT_TEAM_SCHEDULE[scheduleOffset + m];
      simulateHeadToHeadMatch(
        store.ai_bot_training,
        teamPairs[idxA],
        teamPairs[idxB],
        rng,
        onBotWin
      );
    }
  }

  if (simulateTierSparring) {
    const tierPairs: {
      league: LeagueStats<TrainingLeagueId>;
      a: BotLeagueTeamPair;
      b: BotLeagueTeamPair;
    }[] = [
      { league: store.guru, a: teamPairs[0], b: teamPairs[1] },
      { league: store.expert, a: teamPairs[2], b: teamPairs[3] },
      { league: store.intermediate, a: teamPairs[4], b: teamPairs[5] },
      { league: store.beginner, a: teamPairs[6], b: teamPairs[7] },
    ];
    for (const tier of tierPairs) {
      for (let g = 0; g < totalRuns; g++) {
        simulateHeadToHeadMatch(tier.league, tier.a, tier.b, rng);
      }
    }
  }

  return store;
}

/**
 * Simulates full Rimouski matches across the 8 Balanced Mixed-Skill Bot Teams
 * (4 Guru + Beginner & 4 Expert + Intermediate, 1 Male + 1 Female each) using the
 * exact 7-round Berger circle-method schedule so every team & teammate plays equal GP.
 */
export function runBalancedTeamsSimulationOnStore(
  inputStore: AiTrainingStore,
  numGames = 1,
  onBotWin?: (skill: BotSkillLevel) => void,
  rng: () => number = Math.random
): AiTrainingStore {
  const { store } = sanitizeAiTrainingStore(inputStore);
  const teamPairs = getBalancedBotLeagueTeamPairs();
  const totalRuns = Math.max(1, Math.min(MAX_BOT_SIM_COUNT, Math.floor(numGames) || 1));

  for (let roundIdx = 0; roundIdx < totalRuns; roundIdx++) {
    const scheduleOffset = (roundIdx % 7) * 4;
    for (let m = 0; m < 4; m++) {
      const [idxA, idxB] = EIGHT_TEAM_SCHEDULE[scheduleOffset + m];
      simulateHeadToHeadMatch(
        store.balanced_teams,
        teamPairs[idxA],
        teamPairs[idxB],
        rng,
        onBotWin
      );
    }
  }

  return store;
}

export type ComboMatchmakingMode = 'random' | 'balanced';

/**
 * Runs an All-Combos Mixed Teams simulation across all 120 unique 2-player pairings
 * of the 16 AI bots (spanning all 10 skill-level combinations from Guru + Guru down to
 * Beginner + Beginner). Each cycle executes 15 perfect-matching rounds × 4 matches = 60
 * matches so every combo team plays exactly 1 match per cycle and every bot plays 15 matches
 * per cycle (zero self-matches).
 *
 * When `options.matchmaking === 'balanced'`, the 8 disjoint teams in each round are sorted by
 * combined team rating (with light tie jitter) and paired against closest-strength opponents
 * (#1 vs #2, #3 vs #4, #5 vs #6, #7 vs #8) instead of random cross-tier blowouts.
 */
export function runAllCombosSimulationOnStore(
  inputStore: AiTrainingStore,
  matchesPerComboTeam = 25,
  onBotWin?: (skill: BotSkillLevel) => void,
  rng: () => number = Math.random,
  options?: { matchmaking?: ComboMatchmakingMode }
): AiTrainingStore {
  const { store } = sanitizeAiTrainingStore(inputStore);
  const effectiveProfiles = getEffectiveDefaultProfiles();
  const totalCycles = Math.max(
    1,
    Math.min(MAX_BOT_SIM_COUNT, Math.floor(matchesPerComboTeam) || 1)
  );
  const matchmaking: ComboMatchmakingMode = options?.matchmaking ?? 'random';

  // Pre-build the 120 BotLeagueTeamPair descriptors keyed by "minSlot_maxSlot"
  const pairLookup = new Map<string, BotLeagueTeamPair>();
  for (let i = 0; i < effectiveProfiles.length; i++) {
    for (let j = i + 1; j < effectiveProfiles.length; j++) {
      const p1 = effectiveProfiles[i];
      const p2 = effectiveProfiles[j];
      pairLookup.set(`${i}_${j}`, {
        teamId: `combo_${p1.slotIndex}_${p2.slotIndex}`,
        teamName: getSkillComboLabel(p1.skillLevel, p2.skillLevel),
        p1,
        p2,
        targetLeague: 'all_combos',
      });
    }
  }

  for (let cycle = 0; cycle < totalCycles; cycle++) {
    for (let r = 0; r < ALL_COMBO_PAIRING_ROUNDS.length; r++) {
      const roundPairs = ALL_COMBO_PAIRING_ROUNDS[r];
      const order = [0, 1, 2, 3, 4, 5, 6, 7];

      if (matchmaking === 'balanced') {
        const ratings = roundPairs.map(([a, b]) => {
          const rA = BOT_TRAITS_BY_SLOT[a]?.skillRating ?? 0.55;
          const rB = BOT_TRAITS_BY_SLOT[b]?.skillRating ?? 0.55;
          return rA + rB + (rng() - 0.5) * 0.04;
        });
        order.sort((i, j) => ratings[j] - ratings[i]);
      } else {
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const tmp = order[i];
          order[i] = order[j];
          order[j] = tmp;
        }
      }

      for (let m = 0; m < 4; m++) {
        const [a1, a2] = roundPairs[order[m * 2]];
        const [b1, b2] = roundPairs[order[m * 2 + 1]];
        const teamA = pairLookup.get(`${Math.min(a1, a2)}_${Math.max(a1, a2)}`);
        const teamB = pairLookup.get(`${Math.min(b1, b2)}_${Math.max(b1, b2)}`);
        if (teamA && teamB) {
          simulateHeadToHeadMatch(store.all_combos, teamA, teamB, rng, onBotWin);
        }
      }
    }
  }

  return store;
}

/* ============================================================================
 * 2. HUMAN VS AI STANDINGS STORE (Real Human-Played Matches Only)
 * ========================================================================== */

export function createEmptyHumanStandingsStore(): HumanStandingsStore {
  return {
    beginner: { leagueId: 'beginner', teams: {}, players: {} },
    intermediate: { leagueId: 'intermediate', teams: {}, players: {} },
    expert: { leagueId: 'expert', teams: {}, players: {} },
    guru: { leagueId: 'guru', teams: {}, players: {} },
    mixed: { leagueId: 'mixed', teams: {}, players: {} },
    multiplayer: { leagueId: 'multiplayer', teams: {}, players: {} },
  };
}

/**
 * Classifies a Human vs AI match strictly by the Opposing AI Team's skill level:
 * - 2 Guru opponents -> 'guru'
 * - 2 Expert opponents -> 'expert'
 * - 2 Intermediate opponents -> 'intermediate'
 * - 2 Beginner opponents -> 'beginner'
 * - Opponents from different skill tiers -> 'mixed'
 */
export function classifyOpponentLeague(
  opponents: readonly Pick<Player, 'name' | 'skillLevel' | 'isHuman'>[],
  customPlayers: readonly SavedCustomPlayer[] = []
): HumanLeagueId {
  if (!opponents.length) return 'mixed';
  const skills = opponents.map((p) => resolvePlayerSkill(p, customPlayers));
  const first = skills[0];
  const allSame = skills.every((s) => s === first);
  if (!allSame) return 'mixed';
  if (first === 'guru' || first === 'expert' || first === 'intermediate' || first === 'beginner') {
    return first;
  }
  return 'mixed';
}

function normalizeTeamKey(teamName: string, p1: string, p2: string): string {
  return `${teamName.trim().toLowerCase()}__${p1.trim().toLowerCase()}__${p2.trim().toLowerCase()}`;
}

export function parseTeamDisplayName(
  teamNameStr: string,
  defaultP1 = 'Player 1',
  defaultP2 = 'Player 2'
): { teamName: string; player1: string; player2: string } {
  if (!teamNameStr) return { teamName: 'Team', player1: defaultP1, player2: defaultP2 };
  const match = teamNameStr.match(/^(.*?)\((.*?)\s*&\s*(.*?)\)$/);
  if (match) {
    return {
      teamName: match[1].trim(),
      player1: match[2].trim(),
      player2: match[3].trim(),
    };
  }
  return {
    teamName: teamNameStr.trim(),
    player1: defaultP1,
    player2: defaultP2,
  };
}

/**
 * Records a real completed Human vs AI 4-round match strictly into the Human Standings
 * store under the league matching the opposing AI team's difficulty tier.
 * Never writes into the Admin AI Bot Training store.
 */
export function recordHumanMatchOnStore(
  inputStore: HumanStandingsStore,
  game: GameState,
  customPlayers: readonly SavedCustomPlayer[] = [],
  options?: { isMultiplayer?: boolean }
): { store: HumanStandingsStore; leagueId: HumanLeagueId } {
  const { store } = sanitizeHumanStandingsStore(inputStore);
  if (game.status !== 'GAME_OVER') {
    return { store, leagueId: options?.isMultiplayer ? 'multiplayer' : 'mixed' };
  }

  const t1Players = game.players.filter((p) => p.teamId === 'team1');
  const t2Players = game.players.filter((p) => p.teamId === 'team2');
  const humanCount = game.players.filter((p) => p.isHuman).length;

  const leagueId: HumanLeagueId =
    options?.isMultiplayer || humanCount >= 2
      ? 'multiplayer'
      : classifyOpponentLeague(t2Players, customPlayers);
  const league = store[leagueId];

  const t1Score = game.teamScores.team1;
  const t2Score = game.teamScores.team2;
  const winningTeamId: 'team1' | 'team2' = t1Score >= t2Score ? 'team1' : 'team2';

  const t1p1 = t1Players[0]?.name ?? 'Player 1';
  const t1p2 = t1Players[1]?.name ?? 'Partner';
  const t2p1 = t2Players[0]?.name ?? 'Opponent 1';
  const t2p2 = t2Players[1]?.name ?? 'Opponent 2';

  const t1ResolvedRaw = resolveTeamDisplayName(game.teamNames?.team1, t1Players[0], t1Players[1]);
  const t2ResolvedRaw = resolveTeamDisplayName(game.teamNames?.team2, t2Players[0], t2Players[1]);
  const t1NameClean = parseTeamDisplayName(t1ResolvedRaw || `${t1p1} & ${t1p2}`, t1p1, t1p2).teamName;
  const t2NameClean = parseTeamDisplayName(t2ResolvedRaw || `${t2p1} & ${t2p2}`, t2p1, t2p2).teamName;

  const roundsPlayed = Math.max(1, game.roundHistory.length);
  const isOvertime = roundsPlayed > 4;

  const updateTeamRecord = (
    tId: 'team1' | 'team2',
    cleanName: string,
    p1: string,
    p2: string,
    teamPlayers: readonly Player[]
  ) => {
    const key = normalizeTeamKey(cleanName, p1, p2);
    if (!league.teams[key]) {
      league.teams[key] = createEmptyTeamRecord(cleanName, p1, p2);
    }
    const tRec = league.teams[key];
    tRec.teamName = cleanName;
    tRec.player1Name = p1;
    tRec.player2Name = p2;
    tRec.matchesPlayed += 1;
    if (winningTeamId === tId) {
      tRec.matchesWon += 1;
      if (isOvertime) tRec.matchesOTWon = (tRec.matchesOTWon ?? 0) + 1;
    } else if (isOvertime) {
      tRec.matchesOTLost = (tRec.matchesOTLost ?? 0) + 1;
    }
    tRec.roundsPlayed += roundsPlayed;
    tRec.totalPoints += tId === 'team1' ? t1Score : t2Score;

    let tRoundsWon = 0;
    let tPure = 0;
    let tImpure = 0;
    let tFootB = 0;
    let tCut22 = 0;
    let tRoundsOut = 0;
    let tFootOpen = 0;
    const hasPerRoundCut22 = game.roundHistory.some((rh) => Array.isArray(rh.cut22Players));
    const hasPerRoundFootOpen = game.roundHistory.some((rh) => Array.isArray(rh.footOpenedPlayers));
    const teamNameSet = new Set(teamPlayers.map((p) => p.name.toLowerCase()));

    for (const rh of game.roundHistory) {
      if (rh.winnerTeamId === tId) tRoundsWon += 1;
      const tBr = rh[tId];
      if (tBr) {
        tPure += tBr.pureCount;
        tImpure += tBr.impureCount;
        tFootB += tBr.bonusCount;
        if (hasPerRoundCut22) {
          tCut22 += tBr.bonusCount;
        }
      }
      if (hasPerRoundFootOpen && Array.isArray(rh.footOpenedPlayers)) {
        for (const fn of rh.footOpenedPlayers) {
          if (teamNameSet.has(fn.toLowerCase())) tFootOpen += 1;
        }
      }
      const playerOut = game.players.find(
        (p) => rh.wentOutPlayerName && p.name.toLowerCase() === rh.wentOutPlayerName.toLowerCase()
      );
      if (playerOut && playerOut.teamId === tId) {
        tRoundsOut += 1;
      }
    }

    for (const p of teamPlayers) {
      if (!hasPerRoundFootOpen && p.inFoot) tFootOpen += 1;
      if (!hasPerRoundCut22 && game.cutResults) {
        const cMatch = game.cutResults.find(
          (c) => c.playerName.toLowerCase() === p.name.toLowerCase()
        );
        if (cMatch && cMatch.bonusEarned) tCut22 += 1;
      }
    }

    tRec.roundsWon += tRoundsWon;
    tRec.canastasPure += tPure;
    tRec.canastasImpure += tImpure;
    tRec.footBonuses += tFootB;
    tRec.firstCanastaOpens += tPure + tImpure > 0 ? 1 : 0;
    tRec.lastCanastaCloses += tRoundsOut;
    tRec.roundsEndedCount += tRoundsOut;
    tRec.footOpensCount += Math.max(tFootOpen, tFootB);
    tRec.cut22Count += tCut22;
  };

  updateTeamRecord('team1', t1NameClean, t1p1, t1p2, t1Players);
  updateTeamRecord('team2', t2NameClean, t2p1, t2p2, t2Players);

  const hasAnyRoundCut22 = game.roundHistory.some((rh) => Array.isArray(rh.cut22Players));
  const hasAnyRoundFootOpen = game.roundHistory.some((rh) => Array.isArray(rh.footOpenedPlayers));

  for (const p of game.players) {
    const pName = p.name;
    const pNameNorm = pName.toLowerCase();
    const skill = resolvePlayerSkill(p, customPlayers);
    const gender = resolvePlayerGender(p, customPlayers);

    if (!league.players[pName]) {
      league.players[pName] = createEmptyPlayerRecord(pName, gender, skill, Boolean(p.isHuman));
    }

    const pRec = league.players[pName];
    pRec.gender = gender;
    pRec.skillLevel = skill;
    if (p.isHuman) pRec.isHuman = true;
    pRec.matchesPlayed += 1;
    if (winningTeamId === p.teamId) {
      pRec.matchesWon += 1;
      if (isOvertime) pRec.matchesOTWon = (pRec.matchesOTWon ?? 0) + 1;
    } else if (isOvertime) {
      pRec.matchesOTLost = (pRec.matchesOTLost ?? 0) + 1;
    }
    pRec.roundsPlayed += roundsPlayed;

    let roundsWonCount = 0;
    let roundsEndedCount = 0;
    let pureSum = 0;
    let impureSum = 0;
    let footBonusSum = 0;
    let scoreSum = 0;
    let playerCut22Sum = 0;
    let playerFootOpenSum = 0;

    for (const rh of game.roundHistory) {
      if (rh.winnerTeamId === p.teamId) roundsWonCount += 1;
      if (rh.wentOutPlayerName && rh.wentOutPlayerName.toLowerCase() === pNameNorm) {
        roundsEndedCount += 1;
      }
      if (Array.isArray(rh.cut22Players) && rh.cut22Players.some((n) => n.toLowerCase() === pNameNorm)) {
        playerCut22Sum += 1;
      }
      if (
        Array.isArray(rh.footOpenedPlayers) &&
        rh.footOpenedPlayers.some((n) => n.toLowerCase() === pNameNorm)
      ) {
        playerFootOpenSum += 1;
      }
      const tBr = rh[p.teamId];
      if (tBr) {
        pureSum += tBr.pureCount;
        impureSum += tBr.impureCount;
        footBonusSum += tBr.bonusCount;
        scoreSum += tBr.roundTotal;
      }
    }

    const footOpenInc = hasAnyRoundFootOpen ? playerFootOpenSum : p.inFoot ? 1 : 0;
    pRec.roundsWon += roundsWonCount;
    pRec.roundsEndedCount += roundsEndedCount;
    pRec.canastasPure += pureSum;
    pRec.canastasImpure += impureSum;
    pRec.footBonuses += footBonusSum;
    pRec.totalPoints += scoreSum;
    pRec.firstCanastaOpens += pureSum + impureSum > 0 ? 1 : 0;
    pRec.lastCanastaCloses += roundsEndedCount;
    pRec.footOpensCount += Math.max(footOpenInc, footBonusSum);

    if (hasAnyRoundCut22) {
      pRec.cut22Count += playerCut22Sum;
    } else if (game.cutResults) {
      const cutMatch = game.cutResults.find(
        (c) => c.playerName.toLowerCase() === pNameNorm
      );
      if (cutMatch && cutMatch.bonusEarned) {
        pRec.cut22Count += 1;
      }
    }
  }

  return { store, leagueId };
}

/**
 * Applies a finished multiplayer match directly onto a single Multiplayer LeagueStats
 * object (used for persistent shared Firestore tournaments across sessions).
 */
export function recordMultiplayerMatchOnLeagueStats(
  inputLeague: LeagueStats<'multiplayer'> | null | undefined,
  game: GameState,
  customPlayers: readonly SavedCustomPlayer[] = []
): LeagueStats<'multiplayer'> {
  const baseStore = createEmptyHumanStandingsStore();
  if (inputLeague && typeof inputLeague === 'object') {
    baseStore.multiplayer = {
      leagueId: 'multiplayer',
      teams: JSON.parse(JSON.stringify(inputLeague.teams || {})),
      players: JSON.parse(JSON.stringify(inputLeague.players || {})),
    };
  }
  const { store } = recordHumanMatchOnStore(baseStore, game, customPlayers, {
    isMultiplayer: true,
  });
  return store.multiplayer as LeagueStats<'multiplayer'>;
}

export function sanitizeHumanStandingsStore(
  rawStore: Partial<HumanStandingsStore> | null | undefined
): {
  store: HumanStandingsStore;
  migrated: boolean;
} {
  const nextStore = createEmptyHumanStandingsStore();
  if (!rawStore || typeof rawStore !== 'object') {
    return { store: nextStore, migrated: true };
  }

  let migrated = false;
  const effectiveProfiles = getEffectiveDefaultProfiles();
  const baseToEffective = new Map<string, DefaultPlayerProfile>();
  for (let i = 0; i < FIXED_DEFAULT_PROFILES.length; i++) {
    baseToEffective.set(FIXED_DEFAULT_PROFILES[i].name.toLowerCase(), effectiveProfiles[i]);
    baseToEffective.set(effectiveProfiles[i].name.toLowerCase(), effectiveProfiles[i]);
  }

  for (const leagueId of HUMAN_LEAGUE_IDS) {
    const incoming = rawStore[leagueId];
    if (!incoming || typeof incoming !== 'object') {
      migrated = true;
      continue;
    }

    // Never allow old simulated bot-only leagues to pollute Human Standings
    if (hasFlatBuggedSimulationData(incoming)) {
      migrated = true;
      continue;
    }

    const cleanTeams: Record<string, TeamStatRecord> = {};
    const cleanPlayers: Record<string, PlayerStatRecord> = {};

    for (const [k, tm] of Object.entries(incoming.teams || {})) {
      if (!tm || typeof tm !== 'object') continue;
      if (
        isLegacyBotName(tm.player1Name) ||
        isLegacyBotName(tm.player2Name) ||
        hasLegacyNoveltyTeamReference(tm.teamName)
      ) {
        migrated = true;
        continue;
      }
      const p1Mapped = tm.player1Name
        ? baseToEffective.get(tm.player1Name.trim().toLowerCase())?.name ?? tm.player1Name
        : tm.player1Name;
      const p2Mapped = tm.player2Name
        ? baseToEffective.get(tm.player2Name.trim().toLowerCase())?.name ?? tm.player2Name
        : tm.player2Name;
      if (p1Mapped !== tm.player1Name || p2Mapped !== tm.player2Name) {
        migrated = true;
      }
      cleanTeams[k] = { ...tm, player1Name: p1Mapped, player2Name: p2Mapped };
    }

    for (const [, pl] of Object.entries(incoming.players || {})) {
      if (!pl || typeof pl !== 'object' || !pl.name) continue;
      if (isLegacyBotName(pl.name)) {
        migrated = true;
        continue;
      }
      const mappedProfile = baseToEffective.get(pl.name.trim().toLowerCase());
      const resolvedName = mappedProfile?.name ?? pl.name;
      if (resolvedName !== pl.name) {
        migrated = true;
      }
      cleanPlayers[resolvedName] = {
        ...pl,
        name: resolvedName,
        isHuman: mappedProfile ? false : pl.isHuman ?? true,
        gender: mappedProfile?.gender ?? pl.gender,
        skillLevel: mappedProfile?.skillLevel ?? pl.skillLevel,
      };
    }

    nextStore[leagueId] = {
      leagueId,
      teams: cleanTeams,
      players: cleanPlayers,
    };
  }

  return { store: nextStore, migrated };
}

export function saveHumanStandingsStore(store: HumanStandingsStore): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_HUMAN_STANDINGS_KEY, JSON.stringify(store));
    }
  } catch {
    // quota
  }
}

export function loadHumanStandingsStore(): HumanStandingsStore {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_HUMAN_STANDINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<HumanStandingsStore>;
        const { store, migrated } = sanitizeHumanStandingsStore(parsed);
        if (migrated) saveHumanStandingsStore(store);
        return store;
      }
    }
  } catch {
    // fallback
  }
  return createEmptyHumanStandingsStore();
}

export interface HumanVsAiTierRow {
  leagueId: HumanLeagueId | 'overall';
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  matchesRegWon: number;
  matchesOTWon: number;
  matchesRegLost: number;
  matchesOTLost: number;
  hockeyPts: number;
  winRate: number;
  roundsPlayed: number;
  roundsWon: number;
  roundWinRate: number;
  avgPointsPerMatch: number;
  canastasPure: number;
  canastasImpure: number;
  firstCanastaOpens: number;
  lastCanastaCloses: number;
  footOpensCount: number;
  footBonuses: number;
  cut22Count: number;
  roundsEndedCount: number;
  totalPoints: number;
}

export interface HumanVsAiComparison {
  humanName: string;
  tiers: HumanVsAiTierRow[];
  overall: HumanVsAiTierRow;
}

export function listHumanPlayersInStore(store: HumanStandingsStore): string[] {
  const effectiveBotNames = new Set(
    getEffectiveDefaultProfiles().map((p) => p.name.trim().toLowerCase())
  );
  const found = new Map<string, string>();

  for (const leagueId of HUMAN_LEAGUE_IDS) {
    const league = store[leagueId];
    if (!league) continue;
    for (const pl of Object.values(league.players)) {
      const norm = pl.name.trim().toLowerCase();
      if (pl.isHuman || !effectiveBotNames.has(norm)) {
        if (!found.has(norm)) found.set(norm, pl.name);
      }
    }
  }

  return Array.from(found.values()).sort((a, b) => a.localeCompare(b));
}

export function computeHumanVsAiComparison(
  store: HumanStandingsStore,
  humanName: string
): HumanVsAiComparison {
  const targetNorm = humanName.trim().toLowerCase();

  const makeRow = (
    leagueId: HumanLeagueId | 'overall',
    rec?: PlayerStatRecord
  ): HumanVsAiTierRow => {
    const matchesPlayed = rec?.matchesPlayed ?? 0;
    const matchesWon = rec?.matchesWon ?? 0;
    const hockey = getHockeyStandingStats({
      matchesPlayed,
      matchesWon,
      matchesOTWon: rec?.matchesOTWon,
      matchesOTLost: rec?.matchesOTLost,
    });
    const roundsPlayed = rec?.roundsPlayed ?? 0;
    const roundsWon = rec?.roundsWon ?? 0;
    const totalPoints = rec?.totalPoints ?? 0;
    return {
      leagueId,
      matchesPlayed,
      matchesWon,
      matchesLost: Math.max(0, matchesPlayed - matchesWon),
      matchesRegWon: hockey.w,
      matchesOTWon: hockey.otw,
      matchesRegLost: hockey.l,
      matchesOTLost: hockey.otl,
      hockeyPts: hockey.pts,
      winRate: hockey.winRate,
      roundsPlayed,
      roundsWon,
      roundWinRate: roundsPlayed > 0 ? Math.round((roundsWon / roundsPlayed) * 100) : 0,
      avgPointsPerMatch: matchesPlayed > 0 ? Math.round(totalPoints / matchesPlayed) : 0,
      canastasPure: rec?.canastasPure ?? 0,
      canastasImpure: rec?.canastasImpure ?? 0,
      firstCanastaOpens: rec?.firstCanastaOpens ?? 0,
      lastCanastaCloses: rec?.lastCanastaCloses ?? 0,
      footOpensCount: rec?.footOpensCount ?? 0,
      footBonuses: rec?.footBonuses ?? 0,
      cut22Count: rec?.cut22Count ?? 0,
      roundsEndedCount: rec?.roundsEndedCount ?? 0,
      totalPoints,
    };
  };

  const tiers: HumanVsAiTierRow[] = HUMAN_LEAGUE_IDS.map((leagueId) => {
    const league = store[leagueId];
    const match = league
      ? Object.values(league.players).find((p) => p.name.trim().toLowerCase() === targetNorm)
      : undefined;
    return makeRow(leagueId, match);
  });

  const sumMatches = tiers.reduce((acc, r) => acc + r.matchesPlayed, 0);
  const sumWon = tiers.reduce((acc, r) => acc + r.matchesWon, 0);
  const sumOTWon = tiers.reduce((acc, r) => acc + r.matchesOTWon, 0);
  const sumOTLost = tiers.reduce((acc, r) => acc + r.matchesOTLost, 0);
  const overallHockey = getHockeyStandingStats({
    matchesPlayed: sumMatches,
    matchesWon: sumWon,
    matchesOTWon: sumOTWon,
    matchesOTLost: sumOTLost,
  });
  const sumRounds = tiers.reduce((acc, r) => acc + r.roundsPlayed, 0);
  const sumRoundsWon = tiers.reduce((acc, r) => acc + r.roundsWon, 0);
  const sumPoints = tiers.reduce((acc, r) => acc + r.totalPoints, 0);

  const overall: HumanVsAiTierRow = {
    leagueId: 'overall',
    matchesPlayed: sumMatches,
    matchesWon: sumWon,
    matchesLost: Math.max(0, sumMatches - sumWon),
    matchesRegWon: overallHockey.w,
    matchesOTWon: overallHockey.otw,
    matchesRegLost: overallHockey.l,
    matchesOTLost: overallHockey.otl,
    hockeyPts: overallHockey.pts,
    winRate: overallHockey.winRate,
    roundsPlayed: sumRounds,
    roundsWon: sumRoundsWon,
    roundWinRate: sumRounds > 0 ? Math.round((sumRoundsWon / sumRounds) * 100) : 0,
    avgPointsPerMatch: sumMatches > 0 ? Math.round(sumPoints / sumMatches) : 0,
    canastasPure: tiers.reduce((acc, r) => acc + r.canastasPure, 0),
    canastasImpure: tiers.reduce((acc, r) => acc + r.canastasImpure, 0),
    firstCanastaOpens: tiers.reduce((acc, r) => acc + r.firstCanastaOpens, 0),
    lastCanastaCloses: tiers.reduce((acc, r) => acc + r.lastCanastaCloses, 0),
    footOpensCount: tiers.reduce((acc, r) => acc + r.footOpensCount, 0),
    footBonuses: tiers.reduce((acc, r) => acc + r.footBonuses, 0),
    cut22Count: tiers.reduce((acc, r) => acc + r.cut22Count, 0),
    roundsEndedCount: tiers.reduce((acc, r) => acc + r.roundsEndedCount, 0),
    totalPoints: sumPoints,
  };

  return { humanName, tiers, overall };
}

function renameInLeagueRecord<TId extends string>(
  league: LeagueStats<TId>,
  prevNorm: string,
  nextClean: string
): boolean {
  let changed = false;
  for (const tm of Object.values(league.teams)) {
    if (tm.player1Name && tm.player1Name.trim().toLowerCase() === prevNorm) {
      tm.player1Name = nextClean;
      changed = true;
    }
    if (tm.player2Name && tm.player2Name.trim().toLowerCase() === prevNorm) {
      tm.player2Name = nextClean;
      changed = true;
    }
  }
  const matchedKey = Object.keys(league.players).find(
    (k) => k.trim().toLowerCase() === prevNorm
  );
  if (matchedKey) {
    const rec = league.players[matchedKey];
    delete league.players[matchedKey];
    league.players[nextClean] = { ...rec, name: nextClean };
    changed = true;
  }
  return changed;
}

/** Updates a renamed bot or human player across both isolated stores cleanly */
export function renamePlayerInStandingsStore(previousName: string, updatedName: string): void {
  const prevNorm = previousName.trim().toLowerCase();
  const nextClean = updatedName.trim();
  if (!prevNorm || !nextClean || prevNorm === nextClean.toLowerCase()) return;

  const trainingStore = loadAiTrainingStore();
  let trainingChanged = false;
  for (const id of TRAINING_LEAGUE_IDS) {
    if (renameInLeagueRecord(trainingStore[id], prevNorm, nextClean)) {
      trainingChanged = true;
    }
  }
  if (trainingChanged) saveAiTrainingStore(trainingStore);

  const humanStore = loadHumanStandingsStore();
  let humanChanged = false;
  for (const id of HUMAN_LEAGUE_IDS) {
    if (renameInLeagueRecord(humanStore[id], prevNorm, nextClean)) {
      humanChanged = true;
    }
  }
  if (humanChanged) saveHumanStandingsStore(humanStore);
}
