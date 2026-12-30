import { Language, TeamId } from '../types/canasta';
import { PlayerRosterEntry } from '../data/players';
import {
  buildCombinedPairTeamName,
  findBuiltinBotTeamByMembers,
} from '../data/savedTeams';
import { resolveEffectiveHumanName } from './humanSetup';

export interface QuickGameSetupResult {
  humanName: string;
  /** Table bot order: [opp1 (West/seat 1), partner (North/seat 2), opp2 (East/seat 3)] */
  bots: [string, string, string];
  teamNames: Record<TeamId, string>;
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Builds a ready-to-play Quick Game configuration without touching saved setup:
 * - Picks 3 distinct random AI bots (never duplicating the human player or human profiles when enough AI bots exist)
 * - Pairs 1 random bot with the human on Team 1 with a default "<Human> & <Partner>" team name
 * - Pairs the other 2 random bots as the opposing Team 2 with their default "<Bot1> & <Bot2>" team name
 */
export function buildQuickGameSetup(params: {
  humanName?: string | null;
  roster: readonly PlayerRosterEntry[];
  lang: Language;
  rng?: () => number;
}): QuickGameSetupResult {
  const { roster, rng = Math.random } = params;
  const cleanHumanName = resolveEffectiveHumanName(params.humanName);
  const humanNorm = cleanHumanName.toLowerCase();

  const dedupeByName = (entries: readonly PlayerRosterEntry[]): string[] => {
    const seen = new Set<string>([humanNorm]);
    const out: string[] = [];
    for (const entry of entries) {
      const name = entry.name.trim();
      const norm = name.toLowerCase();
      if (!name || seen.has(norm)) continue;
      seen.add(norm);
      out.push(name);
    }
    return out;
  };

  // Prefer AI bot profiles (exclude human-tagged custom profiles first)
  const aiOnlyPool = dedupeByName(roster.filter((entry) => !entry.isHumanProfile));
  const fullPool = aiOnlyPool.length >= 3 ? aiOnlyPool : dedupeByName(roster);
  const shuffled = shuffleWithRng(fullPool, rng);

  const opp1 = shuffled[0] ?? 'Jim';
  const partner = shuffled[1] ?? 'Dolly';
  const opp2 = shuffled[2] ?? 'Janis';

  const team1Name = buildCombinedPairTeamName(cleanHumanName, partner);
  const builtinBotPair = findBuiltinBotTeamByMembers(opp1, opp2);
  const team2Name = builtinBotPair?.name ?? buildCombinedPairTeamName(opp1, opp2);

  return {
    humanName: cleanHumanName,
    bots: [opp1, partner, opp2],
    teamNames: {
      team1: team1Name,
      team2: team2Name,
    },
  };
}
