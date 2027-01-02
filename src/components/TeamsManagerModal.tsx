import React, { useMemo, useState } from 'react';
import {
  Bot,
  Camera,
  Check,
  Cloud,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Shuffle,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  BotSkillLevel,
  HumanPlayerSetup,
  Language,
  PlayerGender,
  SavedCustomPlayer,
  TeamId,
} from '../types/canasta';
import {
  FIXED_DEFAULT_PROFILES,
  PlayerRosterEntry,
  getDefaultProfileByName,
  getPlayerNameColorOnLightClass,
  getSavedPhotoForName,
  getSkillBadgeOnLightClasses,
} from '../data/players';
import {
  BUILTIN_BOT_TEAM_PRESETS,
  SavedTeamCategory,
  SavedTeamName,
  buildCombinedPairTeamName,
  findSavedTeamByName,
  getAll120BotTeamCombinations,
  getAllBotTeamNameOptions,
  getEffectiveBalancedBotTeams,
  getEffectiveBuiltinBotTeams,
  getSavedBotTeamNames,
  getSavedHumanTeamNames,
  resolveBotPairTeamName,
  suggestDefaultTeamName,
  validateTableLineupNoDuplicates,
} from '../data/savedTeams';
import { SKILL_COMBO_ORDER } from '../data/botLeague';
import { PlayerAvatar } from './PlayerAvatar';
import { COPY } from '../i18n/translations';

export interface TeamsManagerModalProps {
  open: boolean;
  lang: Language;
  initialTab?: 'roster' | 'soloTable';
  cloudUser: { email?: string | null; displayName?: string | null } | null;
  cloudSyncing: boolean;
  onSignInCloud: () => void;
  humanSetup: HumanPlayerSetup;
  teamNamesSetup: Record<TeamId, string>;
  selectedBots: [string, string, string];
  customPlayers: readonly SavedCustomPlayer[];
  savedTeamNames: readonly SavedTeamName[];
  availableRoster: readonly PlayerRosterEntry[];
  savedPlayerPhotos: Record<string, string>;
  teamNameFeedback: string | null;
  onClearFeedback: () => void;
  onChangeTeam1Name: (name: string) => void;
  onSaveHumanTeamFromTable: (rawName: string) => void;
  onSaveBotTeamFromTable: (rawName: string) => void;
  onSelectSavedTeamForTable: (teamName: string, category: SavedTeamCategory) => void;
  onCreateTeam: (
    name: string,
    category: SavedTeamCategory,
    memberNames: readonly string[]
  ) => boolean;
  onUpdateTeamById: (
    teamId: string,
    newName: string,
    memberNames: readonly string[]
  ) => boolean;
  onDeleteTeam: (teamId: string) => void;
  onAddPlayer: (
    name: string,
    gender: PlayerGender,
    avatarId: string,
    skillLevel: BotSkillLevel,
    isHumanProfile: boolean
  ) => boolean;
  onUpdatePlayer: (
    playerId: string,
    updates: {
      name: string;
      gender: PlayerGender;
      defaultAvatarId: string;
      skillLevel: BotSkillLevel;
    }
  ) => boolean;
  onDeletePlayer: (playerId: string) => void;
  onSelectHumanPlayAs: (name: string) => void;
  onSelectSeatBot: (seatSlot: 0 | 1 | 2, name: string) => void;
  onMoveBotToPartner: (seatSlot: 0 | 2) => void;
  onCyclePartners: () => void;
  onRandomizeBots: () => void;
  onUploadPhoto: (playerName: string, e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetPhoto: (playerName: string) => void;
  onOpenAvatarManager: () => void;
  onHostMatchWithTeams: (team1: SavedTeamName, team2: SavedTeamName) => void;
  onPassAndPlayWithTeams?: (team1: SavedTeamName, team2: SavedTeamName) => void;
  onClose: () => void;
}

export const TeamsManagerModal: React.FC<TeamsManagerModalProps> = ({
  open,
  lang,
  initialTab = 'roster',
  cloudUser,
  cloudSyncing,
  onSignInCloud,
  humanSetup,
  teamNamesSetup,
  selectedBots,
  customPlayers,
  savedTeamNames,
  availableRoster,
  savedPlayerPhotos,
  teamNameFeedback,
  onClearFeedback,
  onChangeTeam1Name,
  onSaveHumanTeamFromTable,
  onSaveBotTeamFromTable,
  onSelectSavedTeamForTable,
  onCreateTeam,
  onUpdateTeamById,
  onDeleteTeam,
  onAddPlayer,
  onUpdatePlayer,
  onDeletePlayer,
  onSelectHumanPlayAs,
  onSelectSeatBot,
  onMoveBotToPartner,
  onCyclePartners,
  onRandomizeBots,
  onUploadPhoto,
  onResetPhoto,
  onOpenAvatarManager,
  onHostMatchWithTeams,
  onPassAndPlayWithTeams,
  onClose,
}) => {
  const fr = lang === 'fr';
  const t = COPY[lang];
  const formatSkillLabel = (skill: BotSkillLevel): string =>
    skill === 'guru'
      ? t.skillGuru
      : skill === 'expert'
        ? t.skillExpert
        : skill === 'intermediate'
          ? t.skillIntermediate
          : t.skillBeginner;

  const [tab, setTab] = useState<'roster' | 'soloTable'>(initialTab);
  const [localNotice, setLocalNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Team Editor State
  const [teamEditorOpen, setTeamEditorOpen] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamDraftName, setTeamDraftName] = useState('');
  const [teamNameManuallyEdited, setTeamNameManuallyEdited] = useState(false);
  const [teamDraftCategory, setTeamDraftCategory] = useState<SavedTeamCategory>('human');
  const [teamDraftP1, setTeamDraftP1] = useState('');
  const [teamDraftP2, setTeamDraftP2] = useState('');

  // Quick Inline Add Human Player inside Team Editor
  const [quickPlayerName, setQuickPlayerName] = useState('');
  const [quickPlayerGender, setQuickPlayerGender] = useState<PlayerGender>('female');

  // Player Editor State
  const [playerEditorOpen, setPlayerEditorOpen] = useState(false);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [playerDraftName, setPlayerDraftName] = useState('');
  const [playerDraftGender, setPlayerDraftGender] = useState<PlayerGender>('female');
  const [playerDraftAvatar, setPlayerDraftAvatar] = useState<string>(
    FIXED_DEFAULT_PROFILES[1]?.defaultAvatarId || 'inter_female'
  );

  // Host Friends Match Quick Picker State
  const [hostMatchTeam1Id, setHostMatchTeam1Id] = useState<string | null>(null);
  const [hostMatchTeam2Id, setHostMatchTeam2Id] = useState<string>('');

  // Solo Table Draft
  const [newBotTeamDraft, setNewBotTeamDraft] = useState('');
  const [confirmDeleteTeamId, setConfirmDeleteTeamId] = useState<string | null>(null);
  const [confirmDeletePlayerId, setConfirmDeletePlayerId] = useState<string | null>(null);
  const [showAll120Combos, setShowAll120Combos] = useState<boolean>(false);
  const [botComboFilter, setBotComboFilter] = useState<'balanced8' | 'balanced32' | 'all' | string>('balanced8');
  const [botComboSearch, setBotComboSearch] = useState<string>('');

  const savedHumanTeams = useMemo(() => getSavedHumanTeamNames(savedTeamNames), [savedTeamNames]);
  const savedBotTeams = useMemo(() => getSavedBotTeamNames(savedTeamNames), [savedTeamNames]);
  const humanPlayers = useMemo(
    () => customPlayers.filter((p) => p.isHumanProfile),
    [customPlayers]
  );
  const botRoster = useMemo(() => {
    const humanNorms = new Set(humanPlayers.map((p) => p.name.trim().toLowerCase()));
    return availableRoster.filter((r) => !humanNorms.has(r.name.trim().toLowerCase()));
  }, [availableRoster, humanPlayers]);

  const allBotTeamOptions = useMemo(
    () => getAllBotTeamNameOptions(savedTeamNames),
    [savedTeamNames, availableRoster]
  );

  const effectiveBuiltinBotTeams = useMemo(
    () => getEffectiveBuiltinBotTeams(),
    [availableRoster]
  );

  const effectiveBalancedBotTeams = useMemo(
    () => getEffectiveBalancedBotTeams(),
    [availableRoster]
  );

  const all120BotCombos = useMemo(
    () => getAll120BotTeamCombinations(),
    [availableRoster]
  );

  const filteredBotCombos = useMemo(() => {
    let list =
      botComboFilter === 'balanced8'
        ? effectiveBalancedBotTeams
        : botComboFilter === 'balanced32'
          ? all120BotCombos.filter((c) => c.isBalanced)
          : botComboFilter === 'all'
            ? all120BotCombos
            : all120BotCombos.filter((c) => c.skillComboLabel === botComboFilter);
    const q = botComboSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.skillComboLabel.toLowerCase().includes(q)
      );
    }
    return list;
  }, [all120BotCombos, effectiveBalancedBotTeams, botComboFilter, botComboSearch]);

  const humanNameList = useMemo(() => {
    const names = humanPlayers.map((p) => p.name);
    const activeHuman = humanSetup.name.trim();
    if (activeHuman && !names.some((n) => n.toLowerCase() === activeHuman.toLowerCase())) {
      names.push(activeHuman);
    }
    return names;
  }, [humanPlayers, humanSetup.name]);

  const humanNameNormSet = useMemo(
    () => new Set(humanNameList.map((n) => n.trim().toLowerCase()).filter(Boolean)),
    [humanNameList]
  );

  const playerTeamsMap = useMemo(() => {
    const map = new Map<string, SavedTeamName[]>();
    for (const tm of savedTeamNames) {
      for (const member of tm.memberNames) {
        const key = member.trim().toLowerCase();
        const existing = map.get(key) ?? [];
        existing.push(tm);
        map.set(key, existing);
      }
    }
    return map;
  }, [savedTeamNames]);

  if (!open) return null;

  const flash = (kind: 'ok' | 'err', text: string) => {
    setLocalNotice({ kind, text });
    onClearFeedback();
  };

  const applyDraftPairChange = (nextP1: string, nextP2: string, forceAuto = false) => {
    setTeamDraftP1(nextP1);
    setTeamDraftP2(nextP2);
    if (!editingTeamId && (forceAuto || !teamNameManuallyEdited)) {
      const suggested = suggestDefaultTeamName([nextP1, nextP2], humanNameList);
      setTeamDraftName(suggested);
    }
  };

  const openNewTeamEditor = (defaultCategory: SavedTeamCategory = 'human') => {
    setEditingTeamId(null);
    setTeamNameManuallyEdited(false);
    setTeamDraftCategory(defaultCategory);
    if (defaultCategory === 'human') {
      const p1 = humanPlayers[0]?.name ?? '';
      const p2 = humanPlayers[1]?.name ?? '';
      setTeamDraftP1(p1);
      setTeamDraftP2(p2);
      setTeamDraftName(suggestDefaultTeamName([p1, p2], humanNameList));
    } else {
      const firstMaleBot = botRoster.find((b) => b.gender === 'male')?.name ?? botRoster[0]?.name ?? '';
      const firstFemaleBot =
        botRoster.find(
          (b) => b.gender === 'female' && b.name.toLowerCase() !== firstMaleBot.toLowerCase()
        )?.name ??
        botRoster[1]?.name ??
        '';
      setTeamDraftP1(firstMaleBot);
      setTeamDraftP2(firstFemaleBot);
      setTeamDraftName(suggestDefaultTeamName([firstMaleBot, firstFemaleBot], humanNameList));
    }
    setPlayerEditorOpen(false);
    setTeamEditorOpen(true);
    setLocalNotice(null);
  };

  const openEditTeamEditor = (team: SavedTeamName) => {
    setEditingTeamId(team.id);
    setTeamNameManuallyEdited(true);
    setTeamDraftName(team.name);
    setTeamDraftCategory(team.category);
    setTeamDraftP1(team.memberNames[0] ?? '');
    setTeamDraftP2(team.memberNames[1] ?? '');
    setPlayerEditorOpen(false);
    setTeamEditorOpen(true);
    setLocalNotice(null);
  };

  const openNewPlayerEditor = () => {
    setEditingPlayerId(null);
    setPlayerDraftName('');
    setPlayerDraftGender('female');
    setPlayerDraftAvatar(
      FIXED_DEFAULT_PROFILES.find((p) => p.gender === 'female')?.defaultAvatarId || 'inter_female'
    );
    setTeamEditorOpen(false);
    setPlayerEditorOpen(true);
    setLocalNotice(null);
  };

  const openEditPlayerEditor = (player: SavedCustomPlayer) => {
    setEditingPlayerId(player.id);
    setPlayerDraftName(player.name);
    setPlayerDraftGender(player.gender);
    setPlayerDraftAvatar(player.defaultAvatarId);
    setTeamEditorOpen(false);
    setPlayerEditorOpen(true);
    setLocalNotice(null);
  };

  const handleSaveTeamSubmit = () => {
    const cleanName = teamDraftName.trim();
    if (!cleanName) {
      flash('err', fr ? 'Entrez un nom d’équipe.' : 'Please enter a team name.');
      return;
    }
    const p1 = teamDraftP1.trim();
    const p2 = teamDraftP2.trim();
    if (p1 && p2 && p1.toLowerCase() === p2.toLowerCase()) {
      flash(
        'err',
        fr
          ? 'Un joueur ne peut pas occuper les deux places de la même équipe.'
          : 'A player cannot fill both slots on the same team.'
      );
      return;
    }
    const members = [p1, p2].filter(Boolean);
    const ok = editingTeamId
      ? onUpdateTeamById(editingTeamId, cleanName, members)
      : onCreateTeam(cleanName, teamDraftCategory, members);
    if (ok) {
      setTeamEditorOpen(false);
      setEditingTeamId(null);
      flash(
        'ok',
        editingTeamId
          ? fr
            ? `Équipe « ${cleanName} » mise à jour.`
            : `Updated team "${cleanName}".`
          : fr
            ? `Équipe « ${cleanName} » créée !`
            : `Created team "${cleanName}"!`
      );
    }
  };

  const handleQuickCreateHumanInsideTeam = () => {
    const clean = quickPlayerName.trim().slice(0, 18);
    if (!clean) return;
    const defaultAvatar =
      FIXED_DEFAULT_PROFILES.find((p) => p.gender === quickPlayerGender)?.defaultAvatarId ||
      (quickPlayerGender === 'female' ? 'inter_female' : 'inter_male');
    const created = onAddPlayer(clean, quickPlayerGender, defaultAvatar, 'intermediate', true);
    if (created) {
      const nextP1 = !teamDraftP1 ? clean : teamDraftP1;
      const nextP2 = !teamDraftP1 ? teamDraftP2 : clean;
      setTeamDraftP1(nextP1);
      setTeamDraftP2(nextP2);
      if (!editingTeamId && !teamNameManuallyEdited) {
        const nextHumans = [...humanNameList, clean];
        setTeamDraftName(suggestDefaultTeamName([nextP1, nextP2], nextHumans));
      }
      setQuickPlayerName('');
      flash(
        'ok',
        fr
          ? `Joueur humain « ${clean} » ajouté et assigné !`
          : `Human player "${clean}" added & assigned!`
      );
    } else {
      flash(
        'err',
        fr
          ? `Un joueur nommé « ${clean} » existe déjà.`
          : `A player named "${clean}" already exists.`
      );
    }
  };

  const handleSavePlayerSubmit = () => {
    const clean = playerDraftName.trim().slice(0, 18);
    if (!clean) {
      flash('err', fr ? 'Entrez un nom de joueur.' : 'Please enter a player name.');
      return;
    }
    const ok = editingPlayerId
      ? onUpdatePlayer(editingPlayerId, {
          name: clean,
          gender: playerDraftGender,
          defaultAvatarId: playerDraftAvatar,
          skillLevel: 'intermediate',
        })
      : onAddPlayer(clean, playerDraftGender, playerDraftAvatar, 'intermediate', true);
    if (ok) {
      setPlayerEditorOpen(false);
      setEditingPlayerId(null);
      flash(
        'ok',
        editingPlayerId
          ? fr
            ? `Joueur « ${clean} » mis à jour.`
            : `Updated player "${clean}".`
          : fr
            ? `Joueur humain « ${clean} » créé !`
            : `Created human player "${clean}"!`
      );
    } else {
      flash(
        'err',
        fr
          ? `Ce nom est déjà utilisé par un autre joueur.`
          : `That name is already used by another player.`
      );
    }
  };

  const renderAvatarForName = (name: string, teamId: TeamId = 'team1', size: 'xs' | 'sm' = 'sm') => {
    const prof = getDefaultProfileByName(name, customPlayers);
    const photo = getSavedPhotoForName(savedPlayerPhotos, name);
    return (
      <PlayerAvatar
        name={name}
        gender={prof?.gender}
        skillLevel={prof?.skillLevel}
        avatarId={photo ? 'custom' : prof?.defaultAvatarId}
        customAvatarDataUrl={photo}
        teamId={teamId}
        size={size}
      />
    );
  };

  const renderTeamCard = (team: SavedTeamName) => {
    const isHuman = team.category === 'human';
    const isDeleting = confirmDeleteTeamId === team.id;
    const isHostPickerOpen = hostMatchTeam1Id === team.id;
    const otherSavedTeams = savedTeamNames.filter((other) => other.id !== team.id);
    const selectedOpponent =
      otherSavedTeams.find((o) => o.id === hostMatchTeam2Id) ?? otherSavedTeams[0] ?? null;

    const dupCheck =
      isHostPickerOpen && selectedOpponent
        ? validateTableLineupNoDuplicates(team.memberNames, selectedOpponent.memberNames)
        : { ok: true, duplicateNames: [] as string[] };

    return (
      <div
        key={team.id}
        className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
          isHuman
            ? 'bg-orange-950/25 border-orange-400/35'
            : 'bg-purple-950/25 border-purple-400/35'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-white truncate">{team.name}</div>
            <div className="text-[11px] text-slate-300 mt-0.5">
              {isHuman ? (fr ? 'Équipe Humaine' : 'Human Team') : fr ? 'Équipe IA' : 'Bot Team'}
              {' · '}
              {team.memberNames.length}/2 {fr ? 'joueurs' : 'players'}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => openEditTeamEditor(team)}
              className="min-h-[34px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-100 inline-flex items-center gap-1 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-amber-300" />
              <span>{fr ? 'Modifier' : 'Edit'}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteTeamId(isDeleting ? null : team.id)}
              aria-label={fr ? `Supprimer ${team.name}` : `Delete ${team.name}`}
              className="min-h-[34px] min-w-[34px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 inline-flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Assigned 2-Player Roster */}
        {team.memberNames.length > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            {team.memberNames.map((memberName) => {
              const isHumanMember = humanPlayers.some(
                (hp) => hp.name.trim().toLowerCase() === memberName.trim().toLowerCase()
              );
              return (
                <div
                  key={`${team.id}_${memberName}`}
                  className="rounded-lg bg-slate-950/65 border border-white/10 px-2.5 py-2 flex items-center gap-2 min-w-0"
                >
                  {renderAvatarForName(memberName, isHuman ? 'team1' : 'team2', 'xs')}
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">{memberName}</div>
                    <div className="text-[10px] text-slate-400">
                      {isHumanMember ? (fr ? 'Humain' : 'Human') : 'AI Bot'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg bg-slate-950/45 border border-dashed border-white/15 px-3 py-2 text-[11px] text-slate-400">
            {fr
              ? 'Aucun joueur assigné — cliquez Modifier pour ajouter 2 joueurs.'
              : 'No players assigned yet — tap Edit to assign 2 players.'}
          </div>
        )}

        {/* Delete confirmation */}
        {isDeleting && (
          <div className="rounded-lg bg-rose-950/60 border border-rose-400/45 p-2.5 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-rose-100">
              {fr ? `Supprimer « ${team.name} » ?` : `Delete "${team.name}"?`}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteTeamId(null)}
                className="min-h-[32px] px-2.5 rounded-lg bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
              >
                {fr ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteTeam(team.id);
                  setConfirmDeleteTeamId(null);
                  flash('ok', fr ? `Équipe « ${team.name} » supprimée.` : `Deleted "${team.name}".`);
                }}
                className="min-h-[32px] px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-extrabold cursor-pointer"
              >
                {fr ? 'Supprimer' : 'Delete'}
              </button>
            </div>
          </div>
        )}

        {/* Quick Play / Host Friends Match Actions */}
        {isHuman && !isDeleting && (
          <div className="pt-1 border-t border-white/10 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  if (isHostPickerOpen) {
                    setHostMatchTeam1Id(null);
                  } else {
                    setHostMatchTeam1Id(team.id);
                    setHostMatchTeam2Id(otherSavedTeams[0]?.id ?? '');
                  }
                }}
                className="min-h-[36px] px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-100 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Wifi className="w-3.5 h-3.5 text-emerald-300" />
                <span>{fr ? 'Héberger avec Amis' : 'Host with Friends'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectSavedTeamForTable(team.name, 'human');
                  setTab('soloTable');
                }}
                className="min-h-[36px] px-3 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-bold cursor-pointer"
              >
                {fr ? 'Utiliser en Solo' : 'Use in Solo'}
              </button>
            </div>

            {isHostPickerOpen && (
              <div className="rounded-lg bg-slate-950/85 border border-emerald-400/35 p-2.5 space-y-2">
                {otherSavedTeams.length === 0 ? (
                  <p className="text-[11px] text-slate-300">
                    {fr
                      ? 'Créez une deuxième équipe (humaine ou IA) pour l’affronter directement, ou utilisez « Jouer avec Amis ».'
                      : 'Create a second team (Human or Bot) to challenge them directly, or open Play with Friends.'}
                  </p>
                ) : (
                  <>
                    <label className="block text-[11px] font-bold text-emerald-200">
                      {fr ? `Choisir l’équipe adverse contre ${team.name} :` : `Pick opponent team vs ${team.name}:`}
                    </label>
                    <select
                      value={selectedOpponent?.id ?? ''}
                      onChange={(e) => setHostMatchTeam2Id(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 rounded-lg bg-slate-900 border border-white/20 text-xs font-bold text-white cursor-pointer"
                    >
                      {otherSavedTeams.map((opp) => (
                        <option key={opp.id} value={opp.id} className="bg-slate-900 text-white">
                          {opp.name}
                          {opp.memberNames.length > 0 ? ` (${opp.memberNames.join(' & ')})` : ''} ·{' '}
                          {opp.category === 'human' ? (fr ? 'Humains' : 'Humans') : 'AI'}
                        </option>
                      ))}
                    </select>
                    {!dupCheck.ok && (
                      <div className="text-[11px] font-bold text-rose-300">
                        {fr
                          ? `Conflit : ${dupCheck.duplicateNames.join(', ')} est dans les deux équipes.`
                          : `Conflict: ${dupCheck.duplicateNames.join(', ')} is on both teams.`}
                      </div>
                    )}
                    <div className="flex items-center justify-end gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setHostMatchTeam1Id(null)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
                      >
                        {fr ? 'Annuler' : 'Cancel'}
                      </button>
                      {onPassAndPlayWithTeams && (
                        <button
                          type="button"
                          disabled={!selectedOpponent || !dupCheck.ok}
                          onClick={() => {
                            if (selectedOpponent && dupCheck.ok) {
                              onPassAndPlayWithTeams(team, selectedOpponent);
                            }
                          }}
                          className="min-h-[34px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>{fr ? 'Passer & Jouer (Hors ligne)' : 'Pass & Play (Offline)'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!selectedOpponent || !dupCheck.ok}
                        onClick={() => {
                          if (selectedOpponent && dupCheck.ok) {
                            onHostMatchWithTeams(team, selectedOpponent);
                          }
                        }}
                        className="min-h-[34px] px-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Wifi className="w-3.5 h-3.5" />
                        <span>{fr ? 'Ouvrir Salon Amis' : 'Open Friends Lobby'}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const activeBotTeamValue = allBotTeamOptions.includes(teamNamesSetup.team2)
    ? teamNamesSetup.team2
    : allBotTeamOptions[0] ?? BUILTIN_BOT_TEAM_PRESETS[0];
  const activeSavedHumanTeam = findSavedTeamByName(savedTeamNames, teamNamesSetup.team1, 'human');
  const activeSavedBotTeam = findSavedTeamByName(savedTeamNames, activeBotTeamValue, 'bot');

  const humanDisplayName = humanSetup.name.trim();
  const humanPhoto = humanDisplayName
    ? getSavedPhotoForName(savedPlayerPhotos, humanDisplayName) ??
      (humanSetup.avatarId === 'custom' ? humanSetup.customAvatarDataUrl : undefined)
    : undefined;
  const isInHumanCustom = humanPlayers.some(
    (p) => p.name.toLowerCase() === humanDisplayName.toLowerCase()
  );

  return (
    <div
      className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-sm flex items-center justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-4 sm:pt-[calc(env(safe-area-inset-top)+1rem)] sm:pb-[calc(env(safe-area-inset-bottom)+1rem)]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={fr ? 'Joueurs et Équipes' : 'Players & Teams'}
        className="w-full max-w-2xl max-h-full rounded-2xl bg-slate-900 border border-white/15 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 bg-slate-950/75 flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-amber-300 flex items-center gap-2">
              <Users className="w-4 h-4 text-orange-300 shrink-0" />
              <span>{fr ? 'Joueurs & Équipes' : 'Players & Teams'}</span>
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 leading-snug">
              {fr
                ? 'Créez vos joueurs humains, formez des équipes humaines ou IA, et lancez une partie Solo, entre Amis ou en Ligue.'
                : 'Create human players, build Human or Bot teams, and use them in Solo, Play with Friends, or Canasta Cup League.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
            aria-label={t.closeLabel}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="px-4 pt-3 pb-2 bg-slate-950/40 border-b border-white/10 shrink-0">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-white/10">
            <button
              type="button"
              onClick={() => setTab('roster')}
              className={`min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'roster'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {fr
                  ? `Équipes & Joueurs (${savedTeamNames.length})`
                  : `Teams & Players (${savedTeamNames.length})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab('soloTable')}
              className={`min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'soloTable'
                  ? 'bg-emerald-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Shuffle className="w-4 h-4 shrink-0" />
              <span className="truncate">{fr ? 'Table Solo (2 vs 2)' : 'Solo Table (2 vs 2)'}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {/* Cloud Sync Strip */}
          <div
            className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 flex-wrap ${
              cloudUser
                ? 'bg-emerald-950/35 border-emerald-400/35'
                : 'bg-sky-950/35 border-sky-400/35'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Cloud
                className={`w-4 h-4 shrink-0 ${cloudUser ? 'text-emerald-300' : 'text-sky-300'}`}
              />
              <span className="text-xs text-slate-200 leading-snug">
                {cloudUser
                  ? fr
                    ? 'Sauvegarde Cloud active — vos joueurs et équipes sont synchronisés.'
                    : 'Cloud Save active — your players and teams stay synced.'
                  : fr
                    ? 'Connectez-vous pour synchroniser vos joueurs et équipes.'
                    : 'Sign in with Google to sync your players and teams across devices.'}
              </span>
            </div>
            {!cloudUser && (
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={onSignInCloud}
                className="min-h-[32px] px-3 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0 disabled:opacity-60"
              >
                {fr ? 'Connexion Cloud' : 'Sign in to Save'}
              </button>
            )}
          </div>

          {(localNotice || teamNameFeedback) && (
            <div
              role="alert"
              className={`rounded-xl px-3 py-2 text-xs font-bold border ${
                localNotice?.kind === 'ok'
                  ? 'bg-emerald-950/60 border-emerald-400/45 text-emerald-100'
                  : 'bg-amber-950/70 border-amber-400/55 text-amber-100'
              }`}
            >
              {localNotice?.text ?? teamNameFeedback}
            </div>
          )}

          {tab === 'roster' ? (
            <div className="space-y-5">
              {/* How Friends Match on Their Phones */}
              <div className="rounded-xl bg-slate-950/65 border border-white/10 p-3 text-xs text-slate-300 leading-relaxed">
                <span className="font-extrabold text-emerald-300">
                  {fr ? 'Comment vos amis se connectent :' : 'How friends match on their phones:'}
                </span>{' '}
                {fr
                  ? 'Créez vos joueurs humains (ex. Johanne, Alain, Jolene) et vos équipes (ex. Rimouski Oceanic, Sherbrooke). Quand vous hébergez une partie, chaque ami n’a qu’à toucher son nom sur son téléphone (ou ouvrir son lien d’invitation personnel) — son nom et ses statistiques correspondent automatiquement.'
                  : 'Create your human players (e.g., Johanne, Alain, Jolene) and teams (e.g., Rimouski Oceanic, Sherbrooke). When you host a match, each friend simply taps their name on their phone (or opens their personal invite link) so their phone automatically matches your roster and standings.'}
              </div>

              {/* Primary Action Bar */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => openNewTeamEditor('human')}
                  className="min-h-[42px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
                >
                  <Plus className="w-4 h-4" />
                  <span>{fr ? 'Nouvelle Équipe' : 'New Team'}</span>
                </button>
                <button
                  type="button"
                  onClick={openNewPlayerEditor}
                  className="min-h-[42px] px-3.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-100 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-emerald-300" />
                  <span>{fr ? 'Nouveau Joueur Humain' : 'New Human Player'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAvatarManager();
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-sky-300" />
                  <span>{fr ? 'Photos & Noms IA' : 'Photos & Bot Names'}</span>
                </button>
              </div>

              {/* Inline Create / Edit Team Form */}
              {teamEditorOpen && (
                <div className="rounded-xl bg-slate-950 border border-amber-400/45 p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-amber-300">
                      {editingTeamId
                        ? fr
                          ? 'Modifier l’Équipe'
                          : 'Edit Team'
                        : fr
                          ? 'Créer une Équipe'
                          : 'Create New Team'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setTeamEditorOpen(false)}
                      className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                    >
                      {fr ? 'Fermer' : 'Cancel'}
                    </button>
                  </div>

                  {/* Team Name & Type */}
                  {(() => {
                    const p1Clean = teamDraftP1.trim();
                    const p2Clean = teamDraftP2.trim();
                    const p1Human = Boolean(p1Clean && humanNameNormSet.has(p1Clean.toLowerCase()));
                    const p2Human = Boolean(p2Clean && humanNameNormSet.has(p2Clean.toLowerCase()));
                    const isTwoHumans = Boolean(p1Clean && p2Clean && p1Human && p2Human);
                    const isHumanAndBot = Boolean(p1Clean && p2Clean && p1Human !== p2Human);
                    const isTwoBots = Boolean(p1Clean && p2Clean && !p1Human && !p2Human);
                    const suggestedPairName = suggestDefaultTeamName(
                      [p1Clean, p2Clean],
                      humanNameList
                    );

                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-200">
                            {fr ? 'Nom de l’équipe' : 'Team Name'}
                          </label>
                          <input
                            type="text"
                            maxLength={24}
                            value={teamDraftName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setTeamDraftName(val);
                              setTeamNameManuallyEdited(val.trim().length > 0);
                            }}
                            placeholder={
                              isTwoHumans
                                ? fr
                                  ? 'ex. Rimouski Oceanic'
                                  : 'e.g. Rimouski Oceanic'
                                : suggestedPairName ||
                                  (teamDraftCategory === 'bot'
                                    ? 'e.g. Jim & Janis'
                                    : fr
                                      ? 'ex. Sherbrooke'
                                      : 'e.g. Sherbrooke')
                            }
                            className="w-full min-h-[42px] px-3 rounded-xl bg-slate-900 border border-white/15 focus:border-amber-400 focus:outline-none text-sm font-bold text-white"
                          />
                          <p className="text-[11px] text-slate-400 leading-snug">
                            {isTwoHumans
                              ? fr
                                ? '2 joueurs humains : choisissez votre propre nom d’équipe distinctif.'
                                : '2 Human players: enter your own distinctive team name.'
                              : isHumanAndBot
                                ? fr
                                  ? 'Humain + Bot : nom suggéré automatiquement (modifiable).'
                                  : 'Human + Bot: defaults to Human & Bot name (editable).'
                                : isTwoBots
                                  ? fr
                                    ? '2 Bots : nom combiné automatiquement (ex. Jim & Janis).'
                                    : '2 Bots: defaults to Bot 1 & Bot 2 (e.g. Jim & Janis).'
                                  : fr
                                    ? 'Sélectionnez 2 joueurs ci-dessous.'
                                    : 'Pick 2 players below.'}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-200">
                            {fr ? 'Type d’équipe' : 'Team Type'}
                          </label>
                          {editingTeamId ? (
                            <div className="min-h-[42px] px-3 rounded-xl bg-slate-900/70 border border-white/10 flex items-center text-xs font-bold text-slate-300">
                              {teamDraftCategory === 'human'
                                ? fr
                                  ? 'Équipe Humaine (fixe)'
                                  : 'Human Team'
                                : fr
                                  ? 'Équipe Bot IA (fixe)'
                                  : 'Bot Team (AI)'}
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900 border border-white/15">
                              <button
                                type="button"
                                onClick={() => {
                                  setTeamDraftCategory('human');
                                  const nextP1 = humanPlayers[0]?.name ?? '';
                                  const nextP2 = humanPlayers[1]?.name ?? '';
                                  setTeamNameManuallyEdited(false);
                                  applyDraftPairChange(nextP1, nextP2, true);
                                }}
                                className={`min-h-[34px] rounded-lg text-xs font-extrabold cursor-pointer ${
                                  teamDraftCategory === 'human'
                                    ? 'bg-orange-500 text-white'
                                    : 'text-slate-300 hover:text-white'
                                }`}
                              >
                                {fr ? 'Humains' : 'Human Team'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTeamDraftCategory('bot');
                                  const firstMale =
                                    botRoster.find((b) => b.gender === 'male')?.name ??
                                    botRoster[0]?.name ??
                                    '';
                                  const firstFemale =
                                    botRoster.find(
                                      (b) =>
                                        b.gender === 'female' &&
                                        b.name.toLowerCase() !== firstMale.toLowerCase()
                                    )?.name ??
                                    botRoster[1]?.name ??
                                    '';
                                  setTeamNameManuallyEdited(false);
                                  applyDraftPairChange(firstMale, firstFemale, true);
                                }}
                                className={`min-h-[34px] rounded-lg text-xs font-extrabold cursor-pointer ${
                                  teamDraftCategory === 'bot'
                                    ? 'bg-purple-500 text-white'
                                    : 'text-slate-300 hover:text-white'
                                }`}
                              >
                                {fr ? 'Bots IA' : 'Bot Team'}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Player 1 & Player 2 Pickers */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        label: fr ? 'Joueur 1' : 'Player 1',
                        value: teamDraftP1,
                        otherValue: teamDraftP2,
                        onPick: (val: string) => applyDraftPairChange(val, teamDraftP2),
                      },
                      {
                        label: fr ? 'Joueur 2' : 'Player 2',
                        value: teamDraftP2,
                        otherValue: teamDraftP1,
                        onPick: (val: string) => applyDraftPairChange(teamDraftP1, val),
                      },
                    ].map((slot) => (
                      <div key={slot.label} className="space-y-1">
                        <label className="text-xs font-bold text-slate-200">{slot.label}</label>
                        <select
                          aria-label={slot.label}
                          value={slot.value}
                          onChange={(e) => slot.onPick(e.target.value)}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-slate-900 border border-white/15 focus:border-amber-400 focus:outline-none text-sm font-bold text-white cursor-pointer"
                        >
                          <option value="" className="bg-slate-900 text-slate-400">
                            {fr ? '— Choisir un joueur —' : '— Select player —'}
                          </option>
                          {humanPlayers.length > 0 && (
                            <optgroup label={fr ? 'Joueurs Humains' : 'Human Players'}>
                              {humanPlayers.map((hp) => {
                                const disabled =
                                  slot.otherValue.trim().toLowerCase() ===
                                  hp.name.trim().toLowerCase();
                                return (
                                  <option
                                    key={`hp_${hp.id}`}
                                    value={hp.name}
                                    disabled={disabled}
                                    className="bg-slate-900 text-white"
                                  >
                                    {hp.name} · {fr ? 'Humain' : 'Human'}
                                  </option>
                                );
                              })}
                            </optgroup>
                          )}
                          <optgroup label={fr ? 'Joueurs Bots IA' : 'AI Bot Players'}>
                            {botRoster.map((bot) => {
                              const disabled =
                                slot.otherValue.trim().toLowerCase() ===
                                bot.name.trim().toLowerCase();
                              return (
                                <option
                                  key={`bot_${bot.name}`}
                                  value={bot.name}
                                  disabled={disabled}
                                  className="bg-slate-900 text-white"
                                >
                                  {bot.name} · {formatSkillLabel(bot.skillLevel)}
                                </option>
                              );
                            })}
                          </optgroup>
                        </select>
                      </div>
                    ))}
                  </div>

                  {/* Quick-Add Human Player right inside the Team Editor */}
                  {teamDraftCategory === 'human' && (
                    <div className="rounded-xl bg-slate-900/80 border border-white/10 p-2.5 space-y-2">
                      <div className="text-[11px] font-bold text-emerald-300">
                        {fr
                          ? 'Manque un ami ? Ajoutez un joueur humain ici :'
                          : 'Missing a friend? Quick-add a human player here:'}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <input
                          type="text"
                          maxLength={18}
                          value={quickPlayerName}
                          onChange={(e) => setQuickPlayerName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleQuickCreateHumanInsideTeam();
                            }
                          }}
                          placeholder={fr ? 'ex. Johanne, Alain, Jolene...' : 'e.g. Johanne, Alain, Jolene...'}
                          className="flex-1 min-w-[140px] min-h-[38px] px-3 rounded-lg bg-slate-950 border border-white/15 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                        />
                        <div className="flex items-center rounded-lg bg-slate-950 border border-white/15 p-0.5">
                          <button
                            type="button"
                            onClick={() => setQuickPlayerGender('male')}
                            className={`min-h-[32px] px-2.5 rounded-md text-xs font-extrabold cursor-pointer ${
                              quickPlayerGender === 'male'
                                ? 'bg-sky-500 text-slate-950'
                                : 'text-slate-400'
                            }`}
                          >
                            M
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickPlayerGender('female')}
                            className={`min-h-[32px] px-2.5 rounded-md text-xs font-extrabold cursor-pointer ${
                              quickPlayerGender === 'female'
                                ? 'bg-pink-400 text-slate-950'
                                : 'text-slate-400'
                            }`}
                          >
                            F
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={handleQuickCreateHumanInsideTeam}
                          className="min-h-[38px] px-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{fr ? 'Ajouter' : 'Add'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setTeamEditorOpen(false)}
                      className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      {fr ? 'Annuler' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveTeamSubmit}
                      className="min-h-[40px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {editingTeamId
                          ? fr
                            ? 'Enregistrer Modifications'
                            : 'Save Changes'
                          : fr
                            ? 'Créer l’Équipe'
                            : 'Save Team'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Inline Create / Edit Human Player Form */}
              {playerEditorOpen && (
                <div className="rounded-xl bg-slate-950 border border-emerald-400/45 p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-emerald-300">
                      {editingPlayerId
                        ? fr
                          ? 'Modifier le Joueur Humain'
                          : 'Edit Human Player'
                        : fr
                          ? 'Créer un Joueur Humain'
                          : 'Create Human Player'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setPlayerEditorOpen(false)}
                      className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                    >
                      {fr ? 'Fermer' : 'Cancel'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <PlayerAvatar
                      name={playerDraftName || 'Player'}
                      gender={playerDraftGender}
                      avatarId={playerDraftAvatar}
                      size="md"
                    />
                    <input
                      type="text"
                      maxLength={18}
                      value={playerDraftName}
                      onChange={(e) => setPlayerDraftName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSavePlayerSubmit();
                        }
                      }}
                      placeholder={fr ? 'ex. Johanne' : 'e.g. Johanne'}
                      className="flex-1 min-w-[150px] min-h-[42px] px-3 rounded-xl bg-slate-900 border border-white/15 focus:border-emerald-400 focus:outline-none text-sm font-bold text-white"
                    />
                    <div className="flex items-center rounded-xl bg-slate-900 border border-white/15 p-0.5">
                      <button
                        type="button"
                        onClick={() => setPlayerDraftGender('male')}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold cursor-pointer ${
                          playerDraftGender === 'male'
                            ? 'bg-sky-500 text-slate-950'
                            : 'text-slate-400'
                        }`}
                      >
                        M
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlayerDraftGender('female')}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold cursor-pointer ${
                          playerDraftGender === 'female'
                            ? 'bg-pink-400 text-slate-950'
                            : 'text-slate-400'
                        }`}
                      >
                        F
                      </button>
                    </div>
                  </div>

                  {/* Quick Avatar Picker */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-300">
                      {fr ? 'Choisir un avatar :' : 'Choose an avatar:'}
                    </div>
                    <div className="grid grid-cols-8 gap-1.5">
                      {FIXED_DEFAULT_PROFILES.map((prof) => {
                        const selected = playerDraftAvatar === prof.defaultAvatarId;
                        return (
                          <button
                            key={prof.id}
                            type="button"
                            onClick={() => {
                              setPlayerDraftAvatar(prof.defaultAvatarId);
                              setPlayerDraftGender(prof.gender);
                            }}
                            className={`rounded-lg p-0.5 border-2 transition-all cursor-pointer flex items-center justify-center ${
                              selected
                                ? 'border-emerald-400 bg-emerald-400/20 scale-105'
                                : 'border-transparent hover:border-white/25'
                            }`}
                            title={prof.name}
                          >
                            <PlayerAvatar
                              name={prof.name}
                              gender={prof.gender}
                              avatarId={prof.defaultAvatarId}
                              size="xs"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPlayerEditorOpen(false)}
                      className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      {fr ? 'Annuler' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSavePlayerSubmit}
                      className="min-h-[40px] px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        {editingPlayerId
                          ? fr
                            ? 'Enregistrer'
                            : 'Save Player'
                          : fr
                            ? 'Créer Joueur'
                            : 'Create Player'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Section 1: Human Teams */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-orange-300">
                    {fr
                      ? `Équipes Humaines (${savedHumanTeams.length})`
                      : `Human Teams (${savedHumanTeams.length})`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => openNewTeamEditor('human')}
                    className="text-xs font-bold text-orange-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{fr ? 'Ajouter' : 'Add'}</span>
                  </button>
                </div>
                {savedHumanTeams.length === 0 ? (
                  <div className="rounded-xl bg-slate-950/55 border border-dashed border-orange-400/35 p-4 text-center space-y-2">
                    <p className="text-xs text-slate-300">
                      {fr
                        ? 'Aucune équipe humaine créée pour l’instant. Créez par exemple « Rimouski Oceanic » et « Sherbrooke ».'
                        : 'No Human Teams yet. Create teams like "Rimouski Oceanic" and "Sherbrooke" with your friends.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => openNewTeamEditor('human')}
                      className="min-h-[38px] px-3.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{fr ? 'Créer une Équipe Humaine' : 'Create Human Team'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {savedHumanTeams.map((tm) => renderTeamCard(tm))}
                  </div>
                )}
              </section>

              {/* Section 2: Bot Teams (AI) */}
              <section className="space-y-2.5 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-purple-300 flex items-center gap-1.5">
                    <Bot className="w-4 h-4 shrink-0" />
                    <span>
                      {fr
                        ? `Équipes Bots IA (${savedBotTeams.length + effectiveBuiltinBotTeams.length})`
                        : `Bot Teams (${savedBotTeams.length + effectiveBuiltinBotTeams.length})`}
                    </span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => openNewTeamEditor('bot')}
                    className="text-xs font-bold text-purple-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{fr ? 'Ajouter' : 'Add'}</span>
                  </button>
                </div>
                {savedBotTeams.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {savedBotTeams.map((tm) => renderTeamCard(tm))}
                  </div>
                )}

                {/* Built-In Default Bot Teams (2 per level, always 1 Male + 1 Female) */}
                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-bold text-purple-200/85">
                    {fr
                      ? 'Équipes Bots par défaut (2 par niveau · 1 Homme & 1 Femme)'
                      : 'Default Bot Teams (2 per level · 1 Male & 1 Female)'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {effectiveBuiltinBotTeams.map((bt) => {
                      const p1Prof = getDefaultProfileByName(bt.memberNames[0], customPlayers);
                      const p2Prof = getDefaultProfileByName(bt.memberNames[1], customPlayers);
                      const p1Photo = getSavedPhotoForName(savedPlayerPhotos, bt.memberNames[0]);
                      const p2Photo = getSavedPhotoForName(savedPlayerPhotos, bt.memberNames[1]);
                      const isActiveOpponent =
                        teamNamesSetup.team2.trim().toLowerCase() === bt.name.trim().toLowerCase();
                      return (
                        <div
                          key={bt.id}
                          className={`rounded-xl px-2.5 py-2 border flex items-center justify-between gap-2 ${
                            isActiveOpponent
                              ? 'bg-purple-950/60 border-purple-400/70'
                              : 'bg-slate-950/55 border-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="flex items-center -space-x-1.5 shrink-0">
                              <PlayerAvatar
                                name={bt.memberNames[0]}
                                gender={p1Prof?.gender ?? 'male'}
                                skillLevel={p1Prof?.skillLevel ?? bt.skillLevel}
                                avatarId={p1Photo ? 'custom' : p1Prof?.defaultAvatarId}
                                customAvatarDataUrl={p1Photo}
                                teamId="team2"
                                size="xs"
                              />
                              <PlayerAvatar
                                name={bt.memberNames[1]}
                                gender={p2Prof?.gender ?? 'female'}
                                skillLevel={p2Prof?.skillLevel ?? bt.skillLevel}
                                avatarId={p2Photo ? 'custom' : p2Prof?.defaultAvatarId}
                                customAvatarDataUrl={p2Photo}
                                teamId="team2"
                                size="xs"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-white truncate">
                                {bt.name}
                              </div>
                              <div className="text-[10px] font-bold text-purple-300/90">
                                {formatSkillLabel(bt.skillLevel)} · {fr ? 'H & F' : 'M & F'}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectSavedTeamForTable(bt.name, 'bot');
                              flash(
                                'ok',
                                fr
                                  ? `Adversaires définis sur « ${bt.name} ».`
                                  : `Opponents set to "${bt.name}".`
                              );
                            }}
                            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold shrink-0 cursor-pointer transition-colors ${
                              isActiveOpponent
                                ? 'bg-purple-500 text-white'
                                : 'bg-white/10 hover:bg-purple-500/80 text-purple-100'
                            }`}
                          >
                            {isActiveOpponent
                              ? fr
                                ? 'Actif'
                                : 'Active'
                              : fr
                                ? 'Affronter'
                                : 'Play vs'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Expandable All 120 Bot Team Combinations (16 Bots) + Balanced Presets */}
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="text-xs font-extrabold text-emerald-300">
                        {fr
                          ? `Toutes les ${all120BotCombos.length} Combinaisons de Bots (16 Bots)`
                          : `All ${all120BotCombos.length} Bot Team Combinations (16 Bots)`}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {fr
                          ? 'Parcourez les 8 équipes équilibrées ou les 120 paires possibles pour affronter n’importe quel duo IA.'
                          : 'Browse the 8 balanced teams or every possible 2-bot pair to play against any balanced or mixed duo.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="toggle-all-120-bot-combos-btn"
                      onClick={() => setShowAll120Combos((v) => !v)}
                      className="min-h-[34px] px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-extrabold cursor-pointer shrink-0"
                    >
                      {showAll120Combos
                        ? fr
                          ? 'Masquer'
                          : 'Hide'
                        : fr
                          ? `Parcourir (${all120BotCombos.length})`
                          : `Browse All (${all120BotCombos.length})`}
                    </button>
                  </div>

                  {showAll120Combos && (
                    <div className="rounded-xl bg-slate-950/75 border border-emerald-400/25 p-3 space-y-2.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(
                          [
                            {
                              id: 'balanced8',
                              label: fr ? '8 Équilibrées (H+F)' : 'Balanced 8 (M+F)',
                            },
                            {
                              id: 'balanced32',
                              label: fr ? 'Toutes Équilibrées (32)' : 'All Balanced (32)',
                            },
                            {
                              id: 'all',
                              label: fr ? `Toutes (${all120BotCombos.length})` : `All (${all120BotCombos.length})`,
                            },
                          ] as const
                        ).map((chip) => (
                          <button
                            key={chip.id}
                            type="button"
                            onClick={() => setBotComboFilter(chip.id)}
                            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold cursor-pointer border transition-colors ${
                              botComboFilter === chip.id
                                ? 'bg-emerald-400 border-emerald-300 text-slate-950'
                                : 'bg-slate-900 border-white/15 text-slate-300 hover:text-white'
                            }`}
                          >
                            {chip.label}
                          </button>
                        ))}
                        <select
                          aria-label={fr ? 'Filtrer par combinaison de niveaux' : 'Filter by skill combo'}
                          value={
                            botComboFilter === 'balanced8' ||
                            botComboFilter === 'balanced32' ||
                            botComboFilter === 'all'
                              ? ''
                              : botComboFilter
                          }
                          onChange={(e) => {
                            if (e.target.value) setBotComboFilter(e.target.value);
                          }}
                          className="min-h-[30px] px-2 rounded-lg bg-slate-900 border border-white/15 text-[11px] font-bold text-violet-200 cursor-pointer"
                        >
                          <option value="">
                            {fr ? '— Par niveau (10) —' : '— By skill mix (10) —'}
                          </option>
                          {SKILL_COMBO_ORDER.map((label) => (
                            <option key={label} value={label}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={botComboSearch}
                          onChange={(e) => setBotComboSearch(e.target.value)}
                          placeholder={fr ? 'Chercher un bot...' : 'Search bot name...'}
                          aria-label={fr ? 'Chercher un bot' : 'Search bot name'}
                          className="min-h-[30px] px-2.5 rounded-lg bg-slate-900 border border-white/15 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 flex-1 min-w-[130px]"
                        />
                      </div>

                      <div className="text-[11px] text-slate-400 font-mono-num">
                        {fr
                          ? `${filteredBotCombos.length} combinaison(s) affichée(s)`
                          : `Showing ${filteredBotCombos.length} team combination(s)`}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                        {filteredBotCombos.map((combo) => {
                          const p1Prof = getDefaultProfileByName(combo.memberNames[0], customPlayers);
                          const p2Prof = getDefaultProfileByName(combo.memberNames[1], customPlayers);
                          const p1Photo = getSavedPhotoForName(savedPlayerPhotos, combo.memberNames[0]);
                          const p2Photo = getSavedPhotoForName(savedPlayerPhotos, combo.memberNames[1]);
                          const isActiveOpponent =
                            teamNamesSetup.team2.trim().toLowerCase() ===
                            combo.name.trim().toLowerCase();
                          return (
                            <div
                              key={combo.id}
                              className={`rounded-xl px-2.5 py-2 border flex items-center justify-between gap-2 ${
                                isActiveOpponent
                                  ? 'bg-emerald-950/60 border-emerald-400/70'
                                  : 'bg-slate-900/75 border-white/10'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="flex items-center -space-x-1.5 shrink-0">
                                  <PlayerAvatar
                                    name={combo.memberNames[0]}
                                    gender={p1Prof?.gender ?? 'male'}
                                    skillLevel={combo.skill1}
                                    avatarId={p1Photo ? 'custom' : p1Prof?.defaultAvatarId}
                                    customAvatarDataUrl={p1Photo}
                                    teamId="team2"
                                    size="xs"
                                  />
                                  <PlayerAvatar
                                    name={combo.memberNames[1]}
                                    gender={p2Prof?.gender ?? 'female'}
                                    skillLevel={combo.skill2}
                                    avatarId={p2Photo ? 'custom' : p2Prof?.defaultAvatarId}
                                    customAvatarDataUrl={p2Photo}
                                    teamId="team2"
                                    size="xs"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-white truncate">
                                    {combo.name}
                                  </div>
                                  <div className="text-[10px] font-bold text-slate-300 flex items-center gap-1.5 flex-wrap">
                                    <span className={combo.isBalanced ? 'text-emerald-300' : 'text-violet-300'}>
                                      {combo.skillComboLabel}
                                    </span>
                                    <span className="text-slate-500">·</span>
                                    <span className="font-mono-num text-amber-200/90">
                                      {combo.avgSkillPct}%
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectSavedTeamForTable(combo.name, 'bot');
                                  flash(
                                    'ok',
                                    fr
                                      ? `Adversaires définis sur « ${combo.name} » (${combo.skillComboLabel}).`
                                      : `Opponents set to "${combo.name}" (${combo.skillComboLabel}).`
                                  );
                                }}
                                className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold shrink-0 cursor-pointer transition-colors ${
                                  isActiveOpponent
                                    ? 'bg-emerald-500 text-slate-950'
                                    : 'bg-white/10 hover:bg-emerald-500/80 hover:text-slate-950 text-emerald-100'
                                }`}
                              >
                                {isActiveOpponent
                                  ? fr
                                    ? 'Actif'
                                    : 'Active'
                                  : fr
                                    ? 'Affronter'
                                    : 'Play vs'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Section 3: Human Players Directory */}
              <section className="space-y-2.5 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-emerald-300">
                    {fr
                      ? `Joueurs Humains (${humanPlayers.length})`
                      : `Human Players (${humanPlayers.length})`}
                  </h3>
                  <button
                    type="button"
                    onClick={openNewPlayerEditor}
                    className="text-xs font-bold text-emerald-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{fr ? 'Ajouter' : 'Add'}</span>
                  </button>
                </div>

                {humanPlayers.length === 0 ? (
                  <div className="rounded-xl bg-slate-950/55 border border-dashed border-emerald-400/35 p-4 text-center space-y-2">
                    <p className="text-xs text-slate-300">
                      {fr
                        ? 'Aucun joueur humain enregistré. Ajoutez vous-même, Johanne, Alain, Jolene...'
                        : 'No human players saved yet. Add yourself and your friends (Johanne, Alain, Jolene...).'}
                    </p>
                    <button
                      type="button"
                      onClick={openNewPlayerEditor}
                      className="min-h-[38px] px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{fr ? 'Créer un Joueur Humain' : 'Create Human Player'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {humanPlayers.map((hp) => {
                      const assignedTeams = playerTeamsMap.get(hp.name.trim().toLowerCase()) ?? [];
                      const isDeleting = confirmDeletePlayerId === hp.id;
                      const photo = getSavedPhotoForName(savedPlayerPhotos, hp.name);
                      return (
                        <div
                          key={hp.id}
                          className="rounded-xl bg-slate-950/70 border border-white/12 p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <PlayerAvatar
                                name={hp.name}
                                gender={hp.gender}
                                avatarId={photo ? 'custom' : hp.defaultAvatarId}
                                customAvatarDataUrl={photo}
                                teamId="team1"
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-white truncate">
                                  {hp.name}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {hp.gender === 'female' ? (fr ? 'Femme' : 'Female') : fr ? 'Homme' : 'Male'}
                                  {' · '}
                                  {assignedTeams.length > 0
                                    ? assignedTeams.map((tm) => tm.name).join(', ')
                                    : fr
                                      ? 'Sans équipe'
                                      : 'No team yet'}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditPlayerEditor(hp)}
                                aria-label={fr ? `Modifier ${hp.name}` : `Edit ${hp.name}`}
                                className="min-h-[34px] min-w-[34px] rounded-lg bg-white/10 hover:bg-white/15 text-amber-300 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePlayerId(isDeleting ? null : hp.id)}
                                aria-label={fr ? `Supprimer ${hp.name}` : `Delete ${hp.name}`}
                                className="min-h-[34px] min-w-[34px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {isDeleting && (
                            <div className="rounded-lg bg-rose-950/60 border border-rose-400/45 p-2 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-rose-100">
                                {fr ? `Supprimer ${hp.name} ?` : `Delete ${hp.name}?`}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePlayerId(null)}
                                  className="min-h-[30px] px-2 rounded-md bg-white/10 text-[11px] font-bold text-slate-200 cursor-pointer"
                                >
                                  {fr ? 'Non' : 'No'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeletePlayer(hp.id);
                                    setConfirmDeletePlayerId(null);
                                    flash(
                                      'ok',
                                      fr ? `Joueur « ${hp.name} » supprimé.` : `Deleted "${hp.name}".`
                                    );
                                  }}
                                  className="min-h-[30px] px-2.5 rounded-md bg-rose-500 text-white text-[11px] font-extrabold cursor-pointer"
                                >
                                  {fr ? 'Supprimer' : 'Delete'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : (
            /* TAB 2: QUICK SOLO TABLE (2 vs 2) */
            <div className="space-y-3">
              {/* Team Names Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Team 1 (Your Team) */}
                <div className="rounded-xl bg-orange-100/95 border-2 border-orange-400 px-3 py-2.5 space-y-2">
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-orange-950">
                    {fr ? 'Votre Équipe (Table Solo)' : 'Your Team (Solo Table)'}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={24}
                      value={teamNamesSetup.team1}
                      onChange={(e) => {
                        onClearFeedback();
                        onChangeTeam1Name(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          onSaveHumanTeamFromTable(teamNamesSetup.team1);
                        }
                      }}
                      placeholder={buildCombinedPairTeamName(
                        humanDisplayName || availableRoster[0]?.name || 'Jimmy',
                        selectedBots[1]
                      )}
                      className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-lg bg-white/90 border border-orange-400/80 text-xs font-extrabold text-orange-950"
                    />
                    <button
                      type="button"
                      onClick={() => onSaveHumanTeamFromTable(teamNamesSetup.team1)}
                      className="min-h-[36px] px-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{activeSavedHumanTeam ? (fr ? 'MàJ' : 'Update') : fr ? 'Sauver' : 'Save'}</span>
                    </button>
                  </div>
                  {savedHumanTeams.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {savedHumanTeams.map((tm) => {
                        const isActive =
                          teamNamesSetup.team1.trim().toLowerCase() === tm.name.trim().toLowerCase();
                        return (
                          <button
                            key={tm.id}
                            type="button"
                            onClick={() => onSelectSavedTeamForTable(tm.name, 'human')}
                            className={`px-2 py-1 rounded-md border text-[11px] font-bold cursor-pointer ${
                              isActive
                                ? 'bg-orange-600 text-white border-orange-700'
                                : 'bg-white/85 text-orange-950 border-orange-400/80 hover:bg-white'
                            }`}
                          >
                            {tm.name}
                            {tm.memberNames.length > 0 ? ` (${tm.memberNames.join(' & ')})` : ''}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Team 2 (Opponent Team — Bot Teams OR Saved Human Teams for Solo Practice) */}
                <div className="rounded-xl bg-purple-100/95 border-2 border-purple-400 px-3 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <label className="block text-[10px] font-extrabold uppercase tracking-wide text-purple-950">
                      {fr ? 'Équipe Adverse' : 'Opponent Team'}
                    </label>
                    <button
                      type="button"
                      onClick={() => onSaveBotTeamFromTable(activeBotTeamValue)}
                      className="text-[11px] font-extrabold text-purple-900 hover:text-purple-950 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Save className="w-3 h-3" />
                      <span>{activeSavedBotTeam ? (fr ? 'MàJ Joueurs' : 'Save Roster') : fr ? 'Sauver' : 'Save'}</span>
                    </button>
                  </div>
                  {(() => {
                    const currentBotTeamLabel =
                      resolveBotPairTeamName(selectedBots[0], selectedBots[2]) ||
                      activeBotTeamValue;
                    const isListedInSelect =
                      savedBotTeams.some(
                        (tm) => tm.name.toLowerCase() === currentBotTeamLabel.toLowerCase()
                      ) ||
                      savedHumanTeams.some(
                        (tm) => tm.name.toLowerCase() === currentBotTeamLabel.toLowerCase()
                      ) ||
                      effectiveBuiltinBotTeams.some(
                        (bt) => bt.name.toLowerCase() === currentBotTeamLabel.toLowerCase()
                      );

                    return (
                      <select
                        aria-label={fr ? 'Équipe Adverse' : 'Opponent Team'}
                        value={currentBotTeamLabel}
                        onChange={(e) => {
                          const val = e.target.value;
                          const isSavedHuman = savedHumanTeams.some(
                            (tm) => tm.name.toLowerCase() === val.toLowerCase()
                          );
                          onSelectSavedTeamForTable(val, isSavedHuman ? 'human' : 'bot');
                        }}
                        className="w-full min-h-[36px] px-2 rounded-lg bg-white/90 border border-purple-400/80 text-xs font-extrabold text-purple-950 cursor-pointer"
                      >
                        {!isListedInSelect && (
                          <option value={currentBotTeamLabel} className="bg-slate-900 text-white">
                            {currentBotTeamLabel}
                          </option>
                        )}
                        {savedBotTeams.length > 0 && (
                          <optgroup label={fr ? 'Vos Équipes Bots' : 'Your Saved Bot Teams'}>
                            {savedBotTeams.map((tm) => (
                              <option key={tm.id} value={tm.name} className="bg-slate-900 text-white">
                                {tm.name}
                                {tm.memberNames.length > 0 ? ` (${tm.memberNames.join(' & ')})` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {savedHumanTeams.length > 0 && (
                          <optgroup label={fr ? 'Vos Équipes Humaines (Pratique IA)' : 'Your Human Teams (AI Practice)'}>
                            {savedHumanTeams.map((tm) => (
                              <option key={`opp_h_${tm.id}`} value={tm.name} className="bg-slate-900 text-white">
                                {tm.name}
                                {tm.memberNames.length > 0 ? ` (${tm.memberNames.join(' & ')})` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup
                          label={
                            fr
                              ? 'Équipes Bots par Défaut (H & F)'
                              : 'Default Bot Teams (M & F)'
                          }
                        >
                          {effectiveBuiltinBotTeams
                            .filter(
                              (bt) =>
                                !savedBotTeams.some(
                                  (tm) => tm.name.toLowerCase() === bt.name.toLowerCase()
                                )
                            )
                            .map((bt) => (
                              <option key={bt.id} value={bt.name} className="bg-slate-900 text-white">
                                {bt.name} · {formatSkillLabel(bt.skillLevel)}
                              </option>
                            ))}
                        </optgroup>
                      </select>
                    );
                  })()}
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      maxLength={24}
                      value={newBotTeamDraft}
                      onChange={(e) => setNewBotTeamDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (newBotTeamDraft.trim()) {
                            onSaveBotTeamFromTable(newBotTeamDraft);
                            setNewBotTeamDraft('');
                          }
                        }
                      }}
                      placeholder={fr ? 'Nouvelle équipe IA...' : 'New AI bot team...'}
                      className="flex-1 min-w-0 min-h-[32px] px-2 rounded-lg bg-white/90 border border-purple-400/80 text-xs font-bold text-purple-950"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newBotTeamDraft.trim()) {
                          onSaveBotTeamFromTable(newBotTeamDraft);
                          setNewBotTeamDraft('');
                        }
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{fr ? 'Ajouter' : 'Add'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Partner Rotation & Randomize */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-300">
                  {fr
                    ? '4 sièges à la table (aucun doublon entre équipes)'
                    : '4 table seats (no duplicate players across teams)'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onCyclePartners}
                    className="min-h-[34px] px-2.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/50 text-amber-200 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>{fr ? 'Échanger' : 'Switch Partners'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRandomizeBots}
                    className="min-h-[34px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-emerald-300" />
                    <span>{t.randomBtn}</span>
                  </button>
                </div>
              </div>

              {/* Seat 0: Play As (You) */}
              <div className="rounded-xl bg-orange-200/95 border-2 border-orange-500 px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <PlayerAvatar
                    name={humanDisplayName || (fr ? 'Joueur' : 'Player')}
                    gender={humanSetup.gender}
                    avatarId={humanPhoto ? 'custom' : humanSetup.avatarId}
                    customAvatarDataUrl={humanPhoto}
                    teamId="team1"
                    size="sm"
                    active
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wide text-orange-950">
                      {fr ? 'Jouer comme (Vous) · Humain' : 'Play As (You) · Human'}
                    </div>
                    <select
                      value={humanDisplayName}
                      onChange={(e) => onSelectHumanPlayAs(e.target.value)}
                      className={`w-full bg-transparent text-sm font-extrabold focus:outline-none cursor-pointer ${getPlayerNameColorOnLightClass(
                        humanSetup.gender,
                        true
                      )}`}
                    >
                      {!humanDisplayName && (
                        <option value="" disabled className="bg-slate-900 text-slate-400">
                          {fr ? 'Aucun joueur humain' : 'No human players yet'}
                        </option>
                      )}
                      {!isInHumanCustom && humanDisplayName && (
                        <option value={humanDisplayName} className="bg-slate-900 text-white">
                          {humanDisplayName} · {fr ? 'Humain' : 'Human'}
                        </option>
                      )}
                      {humanPlayers.map((opt) => (
                        <option key={opt.id} value={opt.name} className="bg-slate-900 text-white">
                          {opt.name} · {fr ? 'Humain' : 'Human'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <label className="min-h-[34px] min-w-[34px] rounded-lg bg-white/80 hover:bg-white border border-orange-400/80 text-orange-900 flex items-center justify-center cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => onUploadPhoto(humanDisplayName, e)}
                      className="hidden"
                    />
                  </label>
                  {humanPhoto && (
                    <button
                      type="button"
                      onClick={() => onResetPhoto(humanDisplayName)}
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-white/80 hover:bg-white border border-orange-400/80 text-orange-900 flex items-center justify-center cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Seats 2, 1, 3 (Partner, Opp 1, Opp 2) */}
              {(
                [
                  { slot: 1 as const, label: t.yourPartner, isPartner: true },
                  { slot: 0 as const, label: t.opponent1, isPartner: false },
                  { slot: 2 as const, label: t.opponent2, isPartner: false },
                ] as const
              ).map(({ slot, label, isPartner }) => {
                const currentName = selectedBots[slot];
                const profile = getDefaultProfileByName(currentName, customPlayers);
                const photo = getSavedPhotoForName(savedPlayerPhotos, currentName);
                return (
                  <div
                    key={slot}
                    className={`rounded-xl border-2 px-3 py-2 flex items-center justify-between gap-2 ${
                      isPartner
                        ? 'bg-orange-100/95 border-orange-400'
                        : 'bg-purple-100/95 border-purple-400'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <PlayerAvatar
                        name={currentName}
                        gender={profile?.gender}
                        skillLevel={profile?.skillLevel}
                        avatarId={photo ? 'custom' : profile?.defaultAvatarId}
                        customAvatarDataUrl={photo}
                        teamId={isPartner ? 'team1' : 'team2'}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-extrabold uppercase tracking-wide ${
                              isPartner ? 'text-orange-950' : 'text-purple-950'
                            }`}
                          >
                            {label}
                          </span>
                          {profile && (
                            <span
                              className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded border leading-tight ${getSkillBadgeOnLightClasses(
                                profile.skillLevel
                              )}`}
                            >
                              {formatSkillLabel(profile.skillLevel)}
                            </span>
                          )}
                        </div>
                        <select
                          value={currentName}
                          onChange={(e) => onSelectSeatBot(slot, e.target.value)}
                          className={`w-full bg-transparent text-sm font-extrabold focus:outline-none cursor-pointer ${getPlayerNameColorOnLightClass(
                            profile?.gender,
                            true
                          )}`}
                        >
                          {availableRoster
                            .filter(
                              (opt) =>
                                opt.name.toLowerCase() !== humanDisplayName.toLowerCase() ||
                                opt.name.toLowerCase() === currentName.toLowerCase()
                            )
                            .map((opt) => (
                              <option
                                key={`seat_${slot}_${opt.name}`}
                                value={opt.name}
                                className="bg-slate-900 text-white"
                              >
                                {opt.name} ·{' '}
                                {opt.isHumanProfile
                                  ? fr
                                    ? 'Humain'
                                    : 'Human'
                                  : formatSkillLabel(opt.skillLevel)}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!isPartner && (
                        <button
                          type="button"
                          onClick={() => onMoveBotToPartner(slot as 0 | 2)}
                          title={fr ? 'Mettre comme partenaire' : 'Make Partner'}
                          className="min-h-[34px] px-2 rounded-lg bg-orange-200 hover:bg-orange-300 border border-orange-400 text-orange-950 text-xs font-extrabold cursor-pointer"
                        >
                          ↑
                        </button>
                      )}
                      <label className="min-h-[34px] min-w-[34px] rounded-lg bg-white/80 hover:bg-white border border-slate-400/60 text-slate-800 flex items-center justify-center cursor-pointer">
                        <Camera className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => onUploadPhoto(currentName, e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-white/10 bg-slate-950/75 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-sm font-extrabold cursor-pointer"
          >
            {t.doneLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
