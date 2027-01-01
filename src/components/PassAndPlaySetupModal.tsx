import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  HumanPlayerSetup,
  Language,
  PlayerGender,
  SavedCustomPlayer,
  TeamId,
} from '../types/canasta';
import {
  DEFAULT_PLAYER_PROFILES,
  getDefaultAvatarIdForPlayer,
  getDefaultProfileByName,
  getSavedPhotoForName,
} from '../data/players';
import {
  getEffectiveBuiltinBotTeams,
  resolveBotPairTeamName,
  SavedTeamName,
} from '../data/savedTeams';
import {
  PassAndPlayMatchConfig,
  PassAndPlaySeatConfig,
  validatePassAndPlaySeats,
} from '../data/passAndPlay';
import { PlayerAvatar } from './PlayerAvatar';

export interface PassAndPlayPresetMatch {
  team1Name: string;
  team2Name: string;
  team1Players?: readonly string[];
  team2Players?: readonly string[];
  team1IsHuman?: boolean;
  team2IsHuman?: boolean;
  bannerLabel?: string;
}

interface PassAndPlaySetupModalProps {
  open: boolean;
  lang: Language;
  humanSetup: HumanPlayerSetup;
  customPlayers: SavedCustomPlayer[];
  savedTeams: SavedTeamName[];
  savedPlayerPhotos: Record<string, string>;
  presetMatch?: PassAndPlayPresetMatch | null;
  onClose: () => void;
  onStartMatch: (config: PassAndPlayMatchConfig) => void;
}

function buildSeatFromName(params: {
  seatIndex: 0 | 1 | 2 | 3;
  name: string;
  isHuman: boolean;
  customPlayers: readonly SavedCustomPlayer[];
  savedPhotos: Record<string, string>;
  humanSetup?: HumanPlayerSetup;
}): PassAndPlaySeatConfig {
  const { seatIndex, name, isHuman, customPlayers, savedPhotos, humanSetup } = params;
  const cleanName = name.trim();
  const teamId: TeamId = seatIndex % 2 === 0 ? 'team1' : 'team2';

  if (
    isHuman &&
    humanSetup &&
    cleanName.toLowerCase() === humanSetup.name.trim().toLowerCase()
  ) {
    const photo =
      humanSetup.avatarId === 'custom'
        ? humanSetup.customAvatarDataUrl ?? getSavedPhotoForName(savedPhotos, cleanName)
        : getSavedPhotoForName(savedPhotos, cleanName);
    return {
      seatIndex,
      teamId,
      isHuman: true,
      name: cleanName || humanSetup.name,
      gender: humanSetup.gender,
      avatarId: photo ? 'custom' : humanSetup.avatarId,
      customAvatarDataUrl: photo,
    };
  }

  const prof = getDefaultProfileByName(cleanName, customPlayers);
  const gender: PlayerGender = prof?.gender ?? 'male';
  const skillLevel = prof?.skillLevel ?? 'intermediate';
  const photo = getSavedPhotoForName(savedPhotos, cleanName);
  const avatarId = photo
    ? 'custom'
    : prof?.defaultAvatarId ??
      getDefaultAvatarIdForPlayer(cleanName || `Player ${seatIndex + 1}`, gender, customPlayers, skillLevel);

  return {
    seatIndex,
    teamId,
    isHuman,
    name: cleanName || DEFAULT_PLAYER_PROFILES[seatIndex]?.name || `Player ${seatIndex + 1}`,
    gender,
    avatarId,
    customAvatarDataUrl: photo,
    skillLevel: isHuman ? undefined : skillLevel,
  };
}

export const PassAndPlaySetupModal: React.FC<PassAndPlaySetupModalProps> = ({
  open,
  lang,
  humanSetup,
  customPlayers,
  savedTeams,
  savedPlayerPhotos,
  presetMatch,
  onClose,
  onStartMatch,
}) => {
  const fr = lang === 'fr';

  const humanProfiles = useMemo(() => {
    const map = new Map<string, { name: string; gender: PlayerGender; avatarId: string }>();
    const mainName = humanSetup.name.trim() || DEFAULT_PLAYER_PROFILES[0].name;
    map.set(mainName.toLowerCase(), {
      name: mainName,
      gender: humanSetup.gender,
      avatarId: humanSetup.avatarId,
    });
    for (const cp of customPlayers) {
      if (!cp.isHumanProfile) continue;
      const key = cp.name.trim().toLowerCase();
      if (!key || map.has(key)) continue;
      map.set(key, {
        name: cp.name.trim(),
        gender: cp.gender,
        avatarId: cp.defaultAvatarId,
      });
    }
    return Array.from(map.values());
  }, [humanSetup, customPlayers]);

  const botProfiles = useMemo(() => {
    const customBots = customPlayers.filter((cp) => !cp.isHumanProfile);
    return [...DEFAULT_PLAYER_PROFILES, ...customBots];
  }, [customPlayers]);

  const humanTeams = useMemo(
    () => savedTeams.filter((t) => t.category === 'human'),
    [savedTeams]
  );

  const botTeams = useMemo(() => {
    const savedBots = savedTeams.filter((t) => t.category === 'bot');
    const existingNames = new Set(savedBots.map((t) => t.name.toLowerCase()));
    const builtins: SavedTeamName[] = getEffectiveBuiltinBotTeams()
      .filter((bt) => !existingNames.has(bt.name.toLowerCase()))
      .map((bt) => ({
        id: `builtin_${bt.id}`,
        name: bt.name,
        category: 'bot' as const,
        memberNames: [...bt.memberNames],
      }));
    return [...savedBots, ...builtins];
  }, [savedTeams]);

  const allTeamOptions = useMemo(
    () => [...humanTeams, ...botTeams],
    [humanTeams, botTeams]
  );

  const [team1Name, setTeam1Name] = useState('Team 1');
  const [team2Name, setTeam2Name] = useState('Team 2');
  const [seats, setSeats] = useState<PassAndPlayMatchConfig['seats']>(() => [
    buildSeatFromName({
      seatIndex: 0,
      name: humanSetup.name.trim() || DEFAULT_PLAYER_PROFILES[0].name,
      isHuman: true,
      customPlayers,
      savedPhotos: savedPlayerPhotos,
      humanSetup,
    }),
    buildSeatFromName({
      seatIndex: 1,
      name: DEFAULT_PLAYER_PROFILES[1]?.name || 'Jim',
      isHuman: false,
      customPlayers,
      savedPhotos: savedPlayerPhotos,
    }),
    buildSeatFromName({
      seatIndex: 2,
      name: humanProfiles[1]?.name || (fr ? 'Joueur 2' : 'Player 2'),
      isHuman: true,
      customPlayers,
      savedPhotos: savedPlayerPhotos,
    }),
    buildSeatFromName({
      seatIndex: 3,
      name: DEFAULT_PLAYER_PROFILES[2]?.name || 'Janis',
      isHuman: false,
      customPlayers,
      savedPhotos: savedPlayerPhotos,
    }),
  ]);

  useEffect(() => {
    if (!open) return;

    const usedNames = new Set<string>();
    const pickUnique = (preferred: string | undefined, fallbackPool: string[], fallbackPrefix: string): string => {
      if (preferred && preferred.trim() && !usedNames.has(preferred.trim().toLowerCase())) {
        usedNames.add(preferred.trim().toLowerCase());
        return preferred.trim();
      }
      for (const candidate of fallbackPool) {
        if (candidate && !usedNames.has(candidate.toLowerCase())) {
          usedNames.add(candidate.toLowerCase());
          return candidate;
        }
      }
      let n = 1;
      while (usedNames.has(`${fallbackPrefix} ${n}`.toLowerCase())) n += 1;
      const gen = `${fallbackPrefix} ${n}`;
      usedNames.add(gen.toLowerCase());
      return gen;
    };

    const humanNamesPool = humanProfiles.map((p) => p.name);
    const botNamesPool = botProfiles.map((p) => p.name);

    if (presetMatch) {
      const t1Human = presetMatch.team1IsHuman ?? true;
      const t2Human =
        presetMatch.team2IsHuman ??
        Boolean(
          presetMatch.team2Players?.some((name) =>
            humanNamesPool.some((h) => h.toLowerCase() === name.trim().toLowerCase())
          )
        );
      const s0Name = pickUnique(
        presetMatch.team1Players?.[0],
        t1Human ? humanNamesPool : botNamesPool,
        fr ? 'Joueur' : 'Player'
      );
      const s2Name = pickUnique(
        presetMatch.team1Players?.[1],
        t1Human ? humanNamesPool : botNamesPool,
        fr ? 'Joueur' : 'Player'
      );
      const s1Name = pickUnique(
        presetMatch.team2Players?.[0],
        t2Human ? humanNamesPool : botNamesPool,
        fr ? 'Joueur' : 'Player'
      );
      const s3Name = pickUnique(
        presetMatch.team2Players?.[1],
        t2Human ? humanNamesPool : botNamesPool,
        fr ? 'Joueur' : 'Player'
      );

      // Ensure at least 2 humans in Pass & Play
      let seat0Human = t1Human;
      let seat2Human = t1Human;
      let seat1Human = t2Human;
      let seat3Human = t2Human;
      const hCount = [seat0Human, seat1Human, seat2Human, seat3Human].filter(Boolean).length;
      if (hCount < 2) {
        seat0Human = true;
        seat2Human = true;
      }

      setTeam1Name(presetMatch.team1Name || `${s0Name} & ${s2Name}`);
      setTeam2Name(presetMatch.team2Name || `${s1Name} & ${s3Name}`);
      setSeats([
        buildSeatFromName({ seatIndex: 0, name: s0Name, isHuman: seat0Human, customPlayers, savedPhotos: savedPlayerPhotos, humanSetup }),
        buildSeatFromName({ seatIndex: 1, name: s1Name, isHuman: seat1Human, customPlayers, savedPhotos: savedPlayerPhotos, humanSetup }),
        buildSeatFromName({ seatIndex: 2, name: s2Name, isHuman: seat2Human, customPlayers, savedPhotos: savedPlayerPhotos, humanSetup }),
        buildSeatFromName({ seatIndex: 3, name: s3Name, isHuman: seat3Human, customPlayers, savedPhotos: savedPlayerPhotos, humanSetup }),
      ]);
      return;
    }

    // Default: use first saved Human Team for Team 1, and second saved Human Team (if any) or first Bot Team for Team 2
    const defaultT1 = humanTeams[0];
    const defaultT2 = humanTeams[1] ?? botTeams[0];
    const t2IsHuman = Boolean(humanTeams[1]);

    const s0Name = pickUnique(defaultT1?.memberNames?.[0] ?? humanSetup.name, humanNamesPool, fr ? 'Joueur' : 'Player');
    const s2Name = pickUnique(defaultT1?.memberNames?.[1], humanNamesPool, fr ? 'Joueur' : 'Player');
    const s1Name = pickUnique(
      defaultT2?.memberNames?.[0],
      t2IsHuman ? humanNamesPool : botNamesPool,
      fr ? 'Joueur' : 'Player'
    );
    const s3Name = pickUnique(
      defaultT2?.memberNames?.[1],
      t2IsHuman ? humanNamesPool : botNamesPool,
      fr ? 'Joueur' : 'Player'
    );

    setTeam1Name(defaultT1?.name || `${s0Name} & ${s2Name}`);
    setTeam2Name(defaultT2?.name || `${s1Name} & ${s3Name}`);
    setSeats([
      buildSeatFromName({ seatIndex: 0, name: s0Name, isHuman: true, customPlayers, savedPhotos: savedPlayerPhotos, humanSetup }),
      buildSeatFromName({ seatIndex: 1, name: s1Name, isHuman: t2IsHuman, customPlayers, savedPhotos: savedPlayerPhotos, humanSetup }),
      buildSeatFromName({ seatIndex: 2, name: s2Name, isHuman: true, customPlayers, savedPhotos: savedPlayerPhotos, humanSetup }),
      buildSeatFromName({ seatIndex: 3, name: s3Name, isHuman: t2IsHuman, customPlayers, savedPhotos: savedPlayerPhotos, humanSetup }),
    ]);
  }, [open, presetMatch, humanTeams, botTeams, humanProfiles, botProfiles, humanSetup, customPlayers, savedPlayerPhotos, fr]);

  if (!open) return null;

  const humanCount = seats.filter((s) => s.isHuman).length;
  const validation = validatePassAndPlaySeats(seats);

  const applyTeamToSide = (side: 'team1' | 'team2', teamId: string) => {
    const found = allTeamOptions.find((t) => t.id === teamId);
    if (!found) return;
    const isHumanTeam = found.category === 'human';
    const indices: [0 | 1 | 2 | 3, 0 | 1 | 2 | 3] = side === 'team1' ? [0, 2] : [1, 3];
    if (side === 'team1') setTeam1Name(found.name);
    else setTeam2Name(found.name);

    setSeats((prev) => {
      const next = [...prev] as PassAndPlayMatchConfig['seats'];
      const members = found.memberNames ?? [];
      if (members[0]) {
        next[indices[0]] = buildSeatFromName({
          seatIndex: indices[0],
          name: members[0],
          isHuman: isHumanTeam,
          customPlayers,
          savedPhotos: savedPlayerPhotos,
          humanSetup,
        });
      }
      if (members[1]) {
        next[indices[1]] = buildSeatFromName({
          seatIndex: indices[1],
          name: members[1],
          isHuman: isHumanTeam,
          customPlayers,
          savedPhotos: savedPlayerPhotos,
          humanSetup,
        });
      }
      return next;
    });
  };

  const updateSeatMode = (seatIndex: 0 | 1 | 2 | 3, nextIsHuman: boolean) => {
    setSeats((prev) => {
      const next = [...prev] as PassAndPlayMatchConfig['seats'];
      const otherNames = new Set(
        prev.filter((_, idx) => idx !== seatIndex).map((s) => s.name.trim().toLowerCase())
      );
      const pool = nextIsHuman ? humanProfiles.map((p) => p.name) : botProfiles.map((p) => p.name);
      const currentName = prev[seatIndex].name.trim();
      const currentMatchesPool = pool.some((n) => n.toLowerCase() === currentName.toLowerCase());
      const nextName =
        currentMatchesPool && !otherNames.has(currentName.toLowerCase())
          ? currentName
          : pool.find((n) => !otherNames.has(n.toLowerCase())) ||
            (nextIsHuman ? `${fr ? 'Joueur' : 'Player'} ${seatIndex + 1}` : DEFAULT_PLAYER_PROFILES[seatIndex].name);

      next[seatIndex] = buildSeatFromName({
        seatIndex,
        name: nextName,
        isHuman: nextIsHuman,
        customPlayers,
        savedPhotos: savedPlayerPhotos,
        humanSetup,
      });
      if (!next[0].isHuman && !next[2].isHuman) {
        setTeam1Name(resolveBotPairTeamName(next[0].name, next[2].name));
      }
      if (!next[1].isHuman && !next[3].isHuman) {
        setTeam2Name(resolveBotPairTeamName(next[1].name, next[3].name));
      }
      return next;
    });
  };

  const updateSeatName = (seatIndex: 0 | 1 | 2 | 3, nextName: string) => {
    setSeats((prev) => {
      const next = [...prev] as PassAndPlayMatchConfig['seats'];
      next[seatIndex] = buildSeatFromName({
        seatIndex,
        name: nextName,
        isHuman: prev[seatIndex].isHuman,
        customPlayers,
        savedPhotos: savedPlayerPhotos,
        humanSetup,
      });
      if (!next[0].isHuman && !next[2].isHuman) {
        setTeam1Name(resolveBotPairTeamName(next[0].name, next[2].name));
      }
      if (!next[1].isHuman && !next[3].isHuman) {
        setTeam2Name(resolveBotPairTeamName(next[1].name, next[3].name));
      }
      return next;
    });
  };

  const handleSwitchPartners = () => {
    setSeats((prev) => {
      const s0 = prev[0];
      const s1 = { ...prev[2], seatIndex: 1 as const, teamId: 'team2' as const };
      const s2 = { ...prev[3], seatIndex: 2 as const, teamId: 'team1' as const };
      const s3 = { ...prev[1], seatIndex: 3 as const, teamId: 'team2' as const };
      setTeam1Name(
        !s0.isHuman && !s2.isHuman ? resolveBotPairTeamName(s0.name, s2.name) : `${s0.name} & ${s2.name}`
      );
      setTeam2Name(
        !s1.isHuman && !s3.isHuman ? resolveBotPairTeamName(s1.name, s3.name) : `${s1.name} & ${s3.name}`
      );
      return [s0, s1, s2, s3];
    });
  };

  const renderSeatEditor = (seatIndex: 0 | 1 | 2 | 3, accent: 'orange' | 'purple') => {
    const seat = seats[seatIndex];
    const pool = seat.isHuman ? humanProfiles : botProfiles;
    const isCustomTyped = !pool.some((p) => p.name.toLowerCase() === seat.name.trim().toLowerCase());

    const previewPlayer = {
      id: `preview_${seatIndex}`,
      name: seat.name,
      gender: seat.gender,
      avatarId: seat.avatarId || getDefaultAvatarIdForPlayer(seat.name, seat.gender, customPlayers),
      customAvatarDataUrl: seat.customAvatarDataUrl,
      teamId: seat.teamId,
      isHuman: seat.isHuman,
      skillLevel: seat.skillLevel,
      hand: [],
      foot: [],
      personalDeck: [],
      inFoot: false,
      hasOpened: false,
      bonusEarned: false,
    };

    return (
      <div
        key={seatIndex}
        className={`rounded-xl p-2.5 border space-y-2 ${
          accent === 'orange'
            ? 'bg-orange-500/10 border-orange-400/35'
            : 'bg-purple-500/10 border-purple-400/35'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <PlayerAvatar player={previewPlayer} size="xs" />
            <span className="text-[11px] font-extrabold text-slate-300">
              {seatIndex === 0
                ? fr ? 'Siège 1' : 'Seat 1'
                : seatIndex === 2
                  ? fr ? 'Partenaire' : 'Partner'
                  : seatIndex === 1
                    ? fr ? 'Adversaire 1' : 'Opponent 1'
                    : fr ? 'Adversaire 2' : 'Opponent 2'}
            </span>
          </div>

          <div className="inline-flex rounded-lg bg-slate-950 border border-white/15 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => updateSeatMode(seatIndex, true)}
              className={`min-h-[28px] px-2 rounded-md text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors ${
                seat.isHuman ? 'bg-emerald-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <User className="w-3 h-3" />
              <span>{fr ? 'Humain' : 'Human'}</span>
            </button>
            <button
              type="button"
              onClick={() => updateSeatMode(seatIndex, false)}
              className={`min-h-[28px] px-2 rounded-md text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors ${
                !seat.isHuman ? 'bg-purple-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Bot className="w-3 h-3" />
              <span>Bot</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={isCustomTyped ? '__custom__' : seat.name}
            onChange={(e) => {
              if (e.target.value !== '__custom__') {
                updateSeatName(seatIndex, e.target.value);
              }
            }}
            aria-label={`Select player for seat ${seatIndex + 1}`}
            className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-lg bg-slate-950 border border-white/15 text-xs font-bold text-white cursor-pointer"
          >
            {isCustomTyped && (
              <option value="__custom__" className="bg-slate-950 text-amber-200">
                {seat.name || (fr ? 'Nom personnalisé' : 'Custom name')}
              </option>
            )}
            {pool.map((p) => (
              <option key={p.name} value={p.name} className="bg-slate-950 text-white">
                {p.name}
              </option>
            ))}
          </select>

          {seat.isHuman && (
            <input
              type="text"
              value={seat.name}
              maxLength={18}
              onChange={(e) => updateSeatName(seatIndex, e.target.value)}
              placeholder={fr ? 'Prénom...' : 'Name...'}
              aria-label={`Edit name for seat ${seatIndex + 1}`}
              className="w-28 sm:w-32 min-h-[36px] px-2.5 rounded-lg bg-slate-950 border border-white/15 text-xs font-bold text-white placeholder:text-slate-500"
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)]"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={fr ? 'Passer et Jouer Hors Ligne' : 'Offline Pass & Play'}
        className="w-full max-w-xl max-h-full rounded-2xl bg-slate-900 border border-emerald-400/35 shadow-2xl flex flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 bg-slate-950/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/45 flex items-center justify-center text-amber-300 shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-white truncate">
                {fr ? 'Passer & Jouer · Hors Ligne' : 'Pass & Play · Offline'}
              </h2>
              <p className="text-[11px] text-emerald-200/85 truncate flex items-center gap-1">
                <WifiOff className="w-3 h-3 shrink-0 text-amber-300" />
                <span>
                  {fr
                    ? '1 appareil · 2 à 4 humains · Aucun Wi-Fi requis'
                    : '1 device · 2–4 humans · Works in Airplane Mode'}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={fr ? 'Fermer' : 'Close'}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {presetMatch?.bannerLabel && (
            <div className="rounded-xl bg-amber-400/15 border border-amber-400/45 px-3 py-2 text-xs font-extrabold text-amber-200 flex items-center gap-2">
              <Users className="w-4 h-4 shrink-0" />
              <span>{presetMatch.bannerLabel}</span>
            </div>
          )}

          {/* Privacy explanation banner */}
          <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/25 px-3 py-2.5 text-xs text-emerald-100/90 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              {fr
                ? 'Un écran de confidentialité masque automatiquement les cartes entre chaque tour afin que personne ne voie la main d’un autre joueur en passant le téléphone ou l’iPad.'
                : 'A full-screen privacy shield hides cards between turns so nobody peeks while passing the phone or iPad. Stats and Canasta Cup standings still save locally.'}
            </p>
          </div>

          {/* Team 1 Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-extrabold text-orange-300">
                {fr ? 'Équipe 1' : 'Team 1'}
              </label>
              {allTeamOptions.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) applyTeamToSide('team1', e.target.value);
                    e.target.value = '';
                  }}
                  aria-label={fr ? 'Charger une équipe sauvegardée pour Équipe 1' : 'Load saved team for Team 1'}
                  className="min-h-[32px] max-w-[210px] px-2.5 rounded-lg bg-slate-950 border border-orange-400/35 text-[11px] font-bold text-orange-200 cursor-pointer"
                >
                  <option value="" className="bg-slate-950">
                    {fr ? 'Charger une équipe...' : 'Load saved team...'}
                  </option>
                  {humanTeams.length > 0 && (
                    <optgroup label={fr ? 'Équipes Humaines' : 'Human Teams'}>
                      {humanTeams.map((t) => (
                        <option key={t.id} value={t.id} className="bg-slate-950 text-white">
                          {t.name} {t.memberNames?.length ? `(${t.memberNames.join(' & ')})` : ''}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {botTeams.length > 0 && (
                    <optgroup label={fr ? 'Équipes Bot' : 'Bot Teams'}>
                      {botTeams.map((t) => (
                        <option key={t.id} value={t.id} className="bg-slate-950 text-white">
                          {t.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              )}
            </div>
            <input
              type="text"
              value={team1Name}
              maxLength={28}
              onChange={(e) => setTeam1Name(e.target.value)}
              placeholder={fr ? 'Nom de l’équipe 1' : 'Team 1 name'}
              className="w-full min-h-[38px] px-3 rounded-xl bg-slate-950 border border-orange-400/40 text-sm font-extrabold text-orange-100 placeholder:text-slate-500"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {renderSeatEditor(0, 'orange')}
              {renderSeatEditor(2, 'orange')}
            </div>
          </div>

          {/* Switch Partners Action */}
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-semibold text-slate-400">
              {fr
                ? `${humanCount} humain${humanCount > 1 ? 's' : ''} · ${4 - humanCount} bot${4 - humanCount > 1 ? 's' : ''}`
                : `${humanCount} human${humanCount > 1 ? 's' : ''} · ${4 - humanCount} bot${4 - humanCount > 1 ? 's' : ''}`}
            </div>
            <button
              type="button"
              onClick={handleSwitchPartners}
              className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-100 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
              <span>{fr ? 'Changer de partenaires' : 'Switch Partners'}</span>
            </button>
          </div>

          {/* Team 2 Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-extrabold text-purple-300">
                {fr ? 'Équipe 2' : 'Team 2'}
              </label>
              {allTeamOptions.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) applyTeamToSide('team2', e.target.value);
                    e.target.value = '';
                  }}
                  aria-label={fr ? 'Charger une équipe sauvegardée pour Équipe 2' : 'Load saved team for Team 2'}
                  className="min-h-[32px] max-w-[210px] px-2.5 rounded-lg bg-slate-950 border border-purple-400/35 text-[11px] font-bold text-purple-200 cursor-pointer"
                >
                  <option value="" className="bg-slate-950">
                    {fr ? 'Charger une équipe...' : 'Load saved team...'}
                  </option>
                  {humanTeams.length > 0 && (
                    <optgroup label={fr ? 'Équipes Humaines' : 'Human Teams'}>
                      {humanTeams.map((t) => (
                        <option key={t.id} value={t.id} className="bg-slate-950 text-white">
                          {t.name} {t.memberNames?.length ? `(${t.memberNames.join(' & ')})` : ''}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {botTeams.length > 0 && (
                    <optgroup label={fr ? 'Équipes Bot' : 'Bot Teams'}>
                      {botTeams.map((t) => (
                        <option key={t.id} value={t.id} className="bg-slate-950 text-white">
                          {t.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              )}
            </div>
            <input
              type="text"
              value={team2Name}
              maxLength={28}
              onChange={(e) => setTeam2Name(e.target.value)}
              placeholder={fr ? 'Nom de l’équipe 2' : 'Team 2 name'}
              className="w-full min-h-[38px] px-3 rounded-xl bg-slate-950 border border-purple-400/40 text-sm font-extrabold text-purple-100 placeholder:text-slate-500"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {renderSeatEditor(1, 'purple')}
              {renderSeatEditor(3, 'purple')}
            </div>
          </div>

          {!validation.ok && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 px-3 py-2 text-xs font-bold text-rose-200">
              {validation.reason === 'NEED_TWO_HUMANS'
                ? fr
                  ? 'Sélectionnez au moins 2 joueurs Humains pour le mode Passer & Jouer.'
                  : 'Select at least 2 Human players for Pass & Play mode.'
                : validation.reason === 'EMPTY_NAME'
                  ? fr
                    ? 'Chaque joueur doit avoir un nom.'
                    : 'Every player must have a name.'
                  : fr
                    ? `Le joueur « ${validation.duplicateName} » ne peut pas être assis à deux places en même temps.`
                    : `"${validation.duplicateName}" cannot be seated in two chairs at the same time.`}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-4 py-3 border-t border-white/10 bg-slate-950/80 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer"
          >
            {fr ? 'Annuler' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={!validation.ok}
            onClick={() => {
              if (!validation.ok) return;
              onStartMatch({
                seats,
                teamNames: {
                  team1: team1Name.trim() || `${seats[0].name} & ${seats[2].name}`,
                  team2: team2Name.trim() || `${seats[1].name} & ${seats[3].name}`,
                },
              });
            }}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-sm font-extrabold flex items-center gap-2 cursor-pointer shadow-lg"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{fr ? 'Démarrer Hors Ligne' : 'Start Pass & Play'}</span>
          </button>
        </div>
      </section>
    </div>
  );
};
