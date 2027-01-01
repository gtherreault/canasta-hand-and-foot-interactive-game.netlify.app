import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Clock,
  Copy,
  Link2,
  ListChecks,
  LogOut,
  PauseCircle,
  Play,
  RefreshCw,
  Save,
  Share2,
  Shuffle,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { BotSkillLevel, Language, PlayerGender, SavedCustomPlayer } from '../types/canasta';
import {
  ActiveMultiplayerSession,
  AnonymousAuthDisabledError,
  InitialBotSeatPreference,
  MultiplayerRoomDoc,
  MultiplayerSeat,
  RecentTournamentEntry,
  buildPlayerInviteUrl,
  cancelMultiplayerRoom,
  createMultiplayerRoom,
  getRoomTimestampMs,
  isRoomReactivatedForGuest,
  isValidRoomCodeClient,
  joinMultiplayerRoom,
  leaveMultiplayerRoom,
  loadRecentTournaments,
  normalizePlayerNameForMatch,
  normalizeRoomCode,
  previewMultiplayerRoom,
  resolveLobbyTeamNames,
  resumeMultiplayerRoom,
  rotateLobbyPartnerSeats,
  slugifyTournamentName,
  startMultiplayerMatch,
  subscribeToMyInProgressRooms,
  switchRoomSeat,
  updateRoomLobbySettings,
} from '../data/multiplayer';
import { PlayerRosterEntry } from '../data/players';
import {
  SavedTeamCategory,
  SavedTeamName,
  findSavedTeamByName,
  getSavedHumanTeamNames,
  resolveBotPairTeamName,
  validateTableLineupNoDuplicates,
} from '../data/savedTeams';
import { PlayerAvatar } from './PlayerAvatar';

interface MultiplayerLobbyModalProps {
  open: boolean;
  lang: Language;
  defaultPlayerName: string;
  defaultGender: PlayerGender;
  defaultAvatarId: string;
  savedHumanPlayers?: readonly SavedCustomPlayer[];
  savedTeamNames?: readonly SavedTeamName[];
  availableRoster?: readonly PlayerRosterEntry[];
  onSaveTeamWithMembers?: (
    name: string,
    category: SavedTeamCategory,
    memberNames: readonly string[]
  ) => void;
  onSavePlayerProfile?: (name: string, gender: PlayerGender, avatarId: string) => void;
  defaultTeam1Name: string;
  defaultTeam2Name: string;
  initialJoinCode?: string;
  initialJoinSeat?: 0 | 1 | 2 | 3;
  initialJoinPlayerName?: string;
  presetMatch?: {
    team1Name: string;
    team2Name: string;
    tournamentName: string;
    team1Players?: readonly string[];
    team2Players?: readonly string[];
    bannerLabel?: string;
  } | null;
  activeRoom: MultiplayerRoomDoc | null;
  activeSession: ActiveMultiplayerSession | null;
  pendingSession?: ActiveMultiplayerSession | null;
  pendingRoom?: MultiplayerRoomDoc | null;
  onClearPendingSession?: () => void;
  onSessionChange: (session: ActiveMultiplayerSession | null, room?: MultiplayerRoomDoc | null) => void;
  onJoinedAsPlayer?: (playerName: string, gender: PlayerGender, avatarId: string) => void;
  onOpenTournamentStandings?: (tournamentSlugOrName: string) => void;
  onClose: () => void;
}

const ANON_AUTH_SETUP_URL =
  'https://console.firebase.google.com/project/gen-lang-client-0502311013/authentication/providers';

function formatRelativeTime(ms: number, fr: boolean): string {
  if (!ms) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return fr ? 'À l’instant' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return fr ? `Il y a ${diffMin} min` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return fr ? `Il y a ${diffHr} h` : `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return fr ? 'Hier' : 'Yesterday';
  if (diffDays < 7) return fr ? `Il y a ${diffDays} jours` : `${diffDays}d ago`;
  return new Date(ms).toLocaleDateString(fr ? 'fr-CA' : 'en-CA', {
    month: 'short',
    day: 'numeric',
  });
}

function resolveInitialPlayerIdentity(
  defaultPlayerName: string,
  defaultGender: PlayerGender,
  defaultAvatarId: string,
  savedHumanPlayers: readonly SavedCustomPlayer[]
): { name: string; gender: PlayerGender; avatarId: string } {
  const cleanDefault = defaultPlayerName.trim();
  const isPlaceholder = !cleanDefault || cleanDefault.toLowerCase() === 'player';
  if (!isPlaceholder) {
    return {
      name: cleanDefault.slice(0, 18),
      gender: defaultGender,
      avatarId: defaultAvatarId,
    };
  }
  const firstHuman = savedHumanPlayers.find((p) => p.isHumanProfile && p.name.trim());
  if (firstHuman) {
    return {
      name: firstHuman.name.trim().slice(0, 18),
      gender: firstHuman.gender,
      avatarId: firstHuman.defaultAvatarId,
    };
  }
  return {
    name: '',
    gender: defaultGender,
    avatarId: defaultAvatarId,
  };
}

export const MultiplayerLobbyModal: React.FC<MultiplayerLobbyModalProps> = ({
  open,
  lang,
  defaultPlayerName,
  defaultGender,
  defaultAvatarId,
  savedHumanPlayers = [],
  savedTeamNames = [],
  availableRoster = [],
  onSaveTeamWithMembers,
  onSavePlayerProfile,
  defaultTeam1Name,
  defaultTeam2Name,
  initialJoinCode,
  initialJoinSeat,
  initialJoinPlayerName,
  presetMatch = null,
  activeRoom,
  activeSession,
  pendingSession = null,
  pendingRoom = null,
  onClearPendingSession,
  onSessionChange,
  onJoinedAsPlayer,
  onOpenTournamentStandings,
  onClose,
}) => {
  const fr = lang === 'fr';
  const humanProfiles = savedHumanPlayers.filter((p) => p.isHumanProfile);
  const savedHumanTeams = getSavedHumanTeamNames(savedTeamNames);

  const [tab, setTab] = useState<'inProgress' | 'host' | 'join'>(
    initialJoinCode ? 'join' : 'host'
  );
  const [playerName, setPlayerName] = useState(() =>
    resolveInitialPlayerIdentity(defaultPlayerName, defaultGender, defaultAvatarId, humanProfiles).name
  );
  const [gender, setGender] = useState<PlayerGender>(defaultGender);
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(defaultAvatarId);
  const [team1Name, setTeam1Name] = useState(defaultTeam1Name || 'Team 1');
  const [team2Name, setTeam2Name] = useState(defaultTeam2Name || 'Team 2');
  const [tournamentName, setTournamentName] = useState('');
  const [joinCode, setJoinCode] = useState(initialJoinCode ? normalizeRoomCode(initialJoinCode) : '');
  const [busy, setBusy] = useState(false);
  const [busyRoomCode, setBusyRoomCode] = useState<string | null>(null);
  const [confirmCancelCode, setConfirmCancelCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lobbyNotice, setLobbyNotice] = useState<string | null>(null);
  const [anonAuthBlocked, setAnonAuthBlocked] = useState(false);
  const [copiedKind, setCopiedKind] = useState<'code' | 'link' | 'share' | null>(null);
  const [copiedSeatInvite, setCopiedSeatInvite] = useState<number | null>(null);
  const [sharedRoomCode, setSharedRoomCode] = useState<string | null>(null);
  const [recentTournaments, setRecentTournaments] = useState<RecentTournamentEntry[]>([]);
  const [inProgressRooms, setInProgressRooms] = useState<MultiplayerRoomDoc[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [viewerUid, setViewerUid] = useState<string>('');
  const [joinPreviewRoom, setJoinPreviewRoom] = useState<MultiplayerRoomDoc | null>(null);
  const [joinPreviewLoading, setJoinPreviewLoading] = useState(false);
  const [joinPreviewError, setJoinPreviewError] = useState<string | null>(null);
  const userPickedTabRef = useRef(false);

  // Sync player identity & setup defaults every time the modal opens
  useEffect(() => {
    if (!open) return;
    userPickedTabRef.current = Boolean(presetMatch);
    const identity = resolveInitialPlayerIdentity(
      defaultPlayerName,
      defaultGender,
      defaultAvatarId,
      humanProfiles
    );
    setPlayerName(identity.name);
    setGender(identity.gender);
    setSelectedAvatarId(identity.avatarId);
    if (presetMatch) {
      setTeam1Name(presetMatch.team1Name);
      setTeam2Name(presetMatch.team2Name);
      setTournamentName(presetMatch.tournamentName.slice(0, 32));
    } else {
      setTeam1Name((prev) => (prev.trim() ? prev : defaultTeam1Name || 'Team 1'));
      setTeam2Name((prev) => (prev.trim() ? prev : defaultTeam2Name || 'Team 2'));
    }
    setRecentTournaments(loadRecentTournaments());
    setConfirmCancelCode(null);
    setErrorMsg(null);
    setLobbyNotice(null);
    setAnonAuthBlocked(false);
    if (initialJoinCode) {
      setTab('join');
      setJoinCode(normalizeRoomCode(initialJoinCode));
      if (initialJoinPlayerName && initialJoinPlayerName.trim()) {
        setPlayerName(initialJoinPlayerName.trim().slice(0, 18));
      }
    } else if (presetMatch) {
      setTab('host');
    } else if (
      pendingRoom &&
      pendingRoom.status !== 'FINISHED' &&
      pendingRoom.status !== 'CANCELLED'
    ) {
      setTab('inProgress');
    }
  }, [
    open,
    defaultPlayerName,
    defaultGender,
    defaultAvatarId,
    defaultTeam1Name,
    defaultTeam2Name,
    initialJoinCode,
    initialJoinPlayerName,
    presetMatch,
    savedHumanPlayers,
  ]);

  // Live preview of the room roster when a friend enters a 4-char code on the Join tab
  useEffect(() => {
    if (!open || activeRoom || tab !== 'join') {
      setJoinPreviewRoom(null);
      setJoinPreviewError(null);
      setJoinPreviewLoading(false);
      return;
    }
    const normalized = normalizeRoomCode(joinCode);
    if (!isValidRoomCodeClient(normalized)) {
      setJoinPreviewRoom(null);
      setJoinPreviewError(null);
      setJoinPreviewLoading(false);
      return;
    }
    let cancelled = false;
    setJoinPreviewLoading(true);
    setJoinPreviewError(null);
    const timer = window.setTimeout(() => {
      void previewMultiplayerRoom(normalized)
        .then((roomDoc) => {
          if (cancelled) return;
          setJoinPreviewRoom(roomDoc);
          setJoinPreviewError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setJoinPreviewRoom(null);
          if (err instanceof AnonymousAuthDisabledError) {
            setAnonAuthBlocked(true);
            return;
          }
          const msg = err instanceof Error ? err.message : '';
          if (msg === 'ROOM_NOT_FOUND') {
            setJoinPreviewError(
              fr ? 'Aucune table trouvée avec ce code.' : 'No table found with that room code.'
            );
          } else if (msg === 'ROOM_CANCELLED') {
            setJoinPreviewError(
              fr ? 'Cette table a été annulée par l’hôte.' : 'This table was cancelled by the host.'
            );
          } else {
            setJoinPreviewError(null);
          }
        })
        .finally(() => {
          if (!cancelled) setJoinPreviewLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, activeRoom, tab, joinCode, fr]);

  // Live subscription to this player's in-progress multiplayer rooms while modal is open (and not inside an active lobby)
  useEffect(() => {
    if (!open || activeRoom) return;
    setRoomsLoading(true);
    const unsub = subscribeToMyInProgressRooms(
      (rooms, uid) => {
        setInProgressRooms(rooms);
        setViewerUid(uid);
        setRoomsLoading(false);
        if (!initialJoinCode && !presetMatch && !userPickedTabRef.current && rooms.length > 0) {
          setTab('inProgress');
        }
      },
      (err) => {
        setRoomsLoading(false);
        if (err instanceof AnonymousAuthDisabledError) {
          setAnonAuthBlocked(true);
        }
      }
    );
    return unsub;
  }, [open, activeRoom, initialJoinCode, presetMatch]);

  const mergedInProgressRooms = React.useMemo(() => {
    const list = [...inProgressRooms];
    if (
      pendingRoom &&
      pendingRoom.status !== 'FINISHED' &&
      pendingRoom.status !== 'CANCELLED' &&
      !list.some((r) => r.roomCode === pendingRoom.roomCode)
    ) {
      list.unshift(pendingRoom);
    }
    return list;
  }, [inProgressRooms, pendingRoom]);

  useEffect(() => {
    if (
      open &&
      !activeRoom &&
      !initialJoinCode &&
      !presetMatch &&
      !userPickedTabRef.current &&
      mergedInProgressRooms.length > 0
    ) {
      setTab('inProgress');
    }
  }, [open, activeRoom, initialJoinCode, presetMatch, mergedInProgressRooms.length]);

  if (!open) return null;

  const isHost = Boolean(activeRoom && activeSession && activeRoom.hostUid === activeSession.uid);
  const humanCount = activeRoom ? activeRoom.seats.filter((s) => !s.isBot).length : 0;
  const botCount = activeRoom ? 4 - humanCount : 0;

  const handleFriendlyError = (err: unknown) => {
    if (err instanceof AnonymousAuthDisabledError) {
      setAnonAuthBlocked(true);
      setErrorMsg(
        fr
          ? 'Activez la connexion Anonyme dans Firebase Console (1 clic) pour permettre aux amis de rejoindre par nom + code.'
          : 'Enable Anonymous sign-in in Firebase Console (one toggle) so friends can join with just their name and room code.'
      );
      return;
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'INVALID_ROOM_CODE') {
      setErrorMsg(fr ? 'Entrez un code de table valide (4 lettres/chiffres).' : 'Enter a valid 4-character room code.');
    } else if (msg === 'ROOM_NOT_FOUND') {
      setErrorMsg(fr ? 'Table introuvable. Vérifiez le code avec l’hôte.' : 'Table not found. Double-check the room code with the host.');
    } else if (msg === 'ROOM_ALREADY_STARTED') {
      setErrorMsg(fr ? 'Cette partie a déjà commencé.' : 'This match has already started.');
    } else if (msg === 'ROOM_CANCELLED') {
      setErrorMsg(fr ? 'Cette partie a été annulée par l’hôte.' : 'This match was cancelled by the host.');
    } else if (msg === 'ROOM_ALREADY_FINISHED') {
      setErrorMsg(fr ? 'Cette partie est déjà terminée.' : 'This match has already finished.');
    } else if (msg === 'WAITING_FOR_HOST_RESUME') {
      setErrorMsg(
        fr
          ? 'Cette partie est en pause. Attendez que l’hôte la réactive dans « En cours ».'
          : 'This match is paused. Wait for the host to resume it first.'
      );
    } else if (msg === 'NOT_ROOM_HOST') {
      setErrorMsg(fr ? 'Seul l’hôte peut gérer cette partie.' : 'Only the host can manage this match.');
    } else if (msg === 'ROOM_FULL') {
      setErrorMsg(fr ? 'Les 4 places sont déjà occupées.' : 'All 4 seats are already taken.');
    } else if (msg === 'SEAT_TAKEN') {
      setErrorMsg(fr ? 'Cette place est déjà prise par un autre joueur.' : 'That seat is already taken by another player.');
    } else if (msg === 'DUPLICATE_PLAYER_NAME') {
      setErrorMsg(
        fr
          ? 'Un joueur ou un bot portant ce nom est déjà assis à la table. Un joueur ne peut pas jouer dans les deux équipes en même temps.'
          : 'A player or bot with that name is already seated at the table. A player cannot play for both teams at the same time.'
      );
    } else {
      setErrorMsg(
        fr
          ? 'Connexion impossible pour le moment. Vérifiez votre réseau et réessayez.'
          : 'Could not connect right now. Check your connection and try again.'
      );
    }
  };

  const showTransientNotice = (msg: string) => {
    setLobbyNotice(msg);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        setLobbyNotice((prev) => (prev === msg ? null : prev));
      }, 4500);
    }
  };

  const savePlayerIfNew = (cleanName: string, playerGender: PlayerGender, avatarId: string) => {
    if (!onSavePlayerProfile) return;
    const norm = cleanName.trim().toLowerCase();
    if (!norm || norm === 'player' || norm === 'joueur') return;
    const exists =
      availableRoster.some((r) => r.name.trim().toLowerCase() === norm) ||
      savedHumanPlayers.some((p) => p.name.trim().toLowerCase() === norm);
    if (!exists) {
      onSavePlayerProfile(cleanName, playerGender, avatarId);
    }
  };

  const isGenericTeamName = (name: string): boolean => {
    const norm = name.trim().toLowerCase();
    return !norm || norm === 'team 1' || norm === 'team 2' || norm === 'équipe 1' || norm === 'équipe 2';
  };

  const buildInitialBotPreferencesForRoom = (
    hostName: string,
    t1Name: string,
    t2Name: string
  ): Partial<Record<1 | 2 | 3, InitialBotSeatPreference>> => {
    const prefs: Partial<Record<1 | 2 | 3, InitialBotSeatPreference>> = {};
    const usedNorms = new Set<string>([normalizePlayerNameForMatch(hostName)]);
    const humanProfileNorms = new Set(
      humanProfiles.map((hp) => normalizePlayerNameForMatch(hp.name))
    );

    const lookupRosterPref = (
      memberName: string,
      teamCategoryHint?: SavedTeamCategory
    ): InitialBotSeatPreference | null => {
      const clean = memberName.trim().slice(0, 18);
      if (!clean) return null;
      const norm = normalizePlayerNameForMatch(clean);
      if (usedNorms.has(norm)) return null;
      const match = availableRoster.find(
        (r) => normalizePlayerNameForMatch(r.name) === norm
      );
      usedNorms.add(norm);
      const isExpectedHuman =
        humanProfileNorms.has(norm) ||
        Boolean(match?.isHumanProfile) ||
        (teamCategoryHint === 'human' && !match);
      if (match) {
        return {
          name: match.name,
          gender: match.gender,
          avatarId: match.defaultAvatarId,
          botSkill: match.skillLevel,
          expectedHuman: isExpectedHuman,
        };
      }
      return {
        name: clean,
        gender: 'male',
        avatarId: 'inter_male',
        botSkill: 'intermediate',
        expectedHuman: isExpectedHuman,
      };
    };

    const t1PresetMembers =
      presetMatch?.team1Players &&
      t1Name.trim().toLowerCase() === presetMatch.team1Name.trim().toLowerCase()
        ? presetMatch.team1Players
        : null;
    const savedT1 = findSavedTeamByName(savedTeamNames, t1Name);
    const t1Members =
      t1PresetMembers && t1PresetMembers.length > 0
        ? t1PresetMembers
        : savedT1?.memberNames ?? [];
    if (t1Members.length > 0) {
      for (const member of t1Members) {
        const pref = lookupRosterPref(member, savedT1?.category ?? 'human');
        if (pref) {
          prefs[2] = pref;
          break;
        }
      }
    }

    const t2PresetMembers =
      presetMatch?.team2Players &&
      t2Name.trim().toLowerCase() === presetMatch.team2Name.trim().toLowerCase()
        ? presetMatch.team2Players
        : null;
    const savedT2 = findSavedTeamByName(savedTeamNames, t2Name);
    const t2Members =
      t2PresetMembers && t2PresetMembers.length > 0
        ? t2PresetMembers
        : savedT2?.memberNames ?? [];
    if (t2Members.length > 0) {
      const targetSeats: (1 | 3)[] = [1, 3];
      let slot = 0;
      for (const member of t2Members) {
        if (slot >= targetSeats.length) break;
        const pref = lookupRosterPref(member, savedT2?.category);
        if (pref) {
          prefs[targetSeats[slot]] = pref;
          slot += 1;
        }
      }
    }

    return prefs;
  };

  const handleSaveHostDraftTeam = (slot: 'team1' | 'team2') => {
    if (!onSaveTeamWithMembers) return;
    const rawName = (slot === 'team1' ? team1Name : team2Name).trim();
    if (!rawName) return;
    const existing = findSavedTeamByName(savedTeamNames, rawName);
    const category: SavedTeamCategory = existing?.category ?? (slot === 'team1' ? 'human' : 'bot');
    const cleanPlayer = playerName.trim();
    const members =
      existing && existing.memberNames.length > 0
        ? existing.memberNames
        : slot === 'team1' && cleanPlayer
          ? [cleanPlayer]
          : [];
    onSaveTeamWithMembers(rawName, category, members);
    showTransientNotice(
      fr ? `Équipe « ${rawName} » sauvegardée !` : `Saved team "${rawName}" for future matches!`
    );
  };

  const handleSelectSavedProfile = (profile: SavedCustomPlayer) => {
    setPlayerName(profile.name.trim().slice(0, 18));
    setGender(profile.gender);
    setSelectedAvatarId(profile.defaultAvatarId);
    setErrorMsg(null);
  };

  const handleCreateRoom = async () => {
    const cleanName = playerName.trim().slice(0, 18);
    if (!cleanName) {
      setErrorMsg(fr ? 'Entrez votre nom de joueur.' : 'Enter your player name.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setAnonAuthBlocked(false);
    try {
      savePlayerIfNew(cleanName, gender, selectedAvatarId);
      const cleanT1 = team1Name.trim() || 'Team 1';
      const cleanT2 = team2Name.trim() || 'Team 2';
      const initialBotPreferences = buildInitialBotPreferencesForRoom(cleanName, cleanT1, cleanT2);
      const { room, session } = await createMultiplayerRoom({
        hostName: cleanName,
        hostGender: gender,
        hostAvatarId: selectedAvatarId,
        team1Name: cleanT1,
        team2Name: cleanT2,
        tournamentName: tournamentName.trim(),
        lang,
        initialBotPreferences,
      });
      if (onSaveTeamWithMembers) {
        if (!isGenericTeamName(cleanT1)) {
          const existingT1 = findSavedTeamByName(savedTeamNames, cleanT1);
          const t1Members = [room.seats[0]?.name, room.seats[2]?.name].filter(Boolean) as string[];
          if (!existingT1) {
            onSaveTeamWithMembers(cleanT1, 'human', t1Members);
          }
        }
        if (!isGenericTeamName(cleanT2)) {
          const existingT2 = findSavedTeamByName(savedTeamNames, cleanT2);
          const t2Members = [room.seats[1]?.name, room.seats[3]?.name].filter(Boolean) as string[];
          if (!existingT2) {
            onSaveTeamWithMembers(cleanT2, 'bot', t2Members);
          }
        }
      }
      onSessionChange(session, room);
    } catch (err) {
      handleFriendlyError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (
    codeOverride?: string,
    seatOverride?: {
      seatIndex: 0 | 1 | 2 | 3;
      expectedName?: string;
      expectedGender?: PlayerGender;
      expectedAvatarId?: string;
      useExpectedIdentity?: boolean;
    }
  ) => {
    const cleanName = (seatOverride?.expectedName || playerName).trim().slice(0, 18);
    const effectiveGender = seatOverride?.useExpectedIdentity
      ? seatOverride.expectedGender ?? gender
      : gender;
    const effectiveAvatar = seatOverride?.useExpectedIdentity
      ? seatOverride.expectedAvatarId || selectedAvatarId
      : selectedAvatarId;
    const code = normalizeRoomCode(codeOverride ?? joinCode);
    if (!cleanName) {
      setErrorMsg(fr ? 'Entrez votre nom de joueur.' : 'Enter your player name.');
      return;
    }
    if (!isValidRoomCodeClient(code)) {
      setErrorMsg(fr ? 'Entrez un code de table valide (4 caractères).' : 'Enter a valid 4-character room code.');
      return;
    }
    setBusy(true);
    setBusyRoomCode(code);
    setErrorMsg(null);
    setAnonAuthBlocked(false);
    try {
      const { room, session } = await joinMultiplayerRoom({
        roomCode: code,
        playerName: cleanName,
        gender: effectiveGender,
        avatarId: effectiveAvatar,
        preferredSeatIndex: seatOverride?.seatIndex,
        useExpectedIdentity: seatOverride?.useExpectedIdentity,
        lang,
      });
      const joinedSeat = room.seats[session.seatIndex];
      const canonicalName = joinedSeat?.name || cleanName;
      const canonicalGender = joinedSeat?.gender || effectiveGender;
      const canonicalAvatar = joinedSeat?.avatarId || effectiveAvatar;
      setPlayerName(canonicalName);
      setGender(canonicalGender);
      setSelectedAvatarId(canonicalAvatar);
      savePlayerIfNew(canonicalName, canonicalGender, canonicalAvatar);
      onJoinedAsPlayer?.(canonicalName, canonicalGender, canonicalAvatar);
      onSessionChange(session, room);
    } catch (err) {
      handleFriendlyError(err);
    } finally {
      setBusy(false);
      setBusyRoomCode(null);
    }
  };

  const handleSharePersonalSeatInvite = async (
    seatIndex: 0 | 1 | 2 | 3,
    targetPlayerName: string
  ) => {
    if (!activeRoom) return;
    const personalUrl = buildPlayerInviteUrl(activeRoom.roomCode, seatIndex, targetPlayerName);
    const resolvedLobbyNames = resolveLobbyTeamNames(
      activeRoom.seats,
      activeRoom.team1Name,
      activeRoom.team2Name
    );
    const teamName = seatIndex % 2 === 0 ? resolvedLobbyNames.team1Name : resolvedLobbyNames.team2Name;
    const text = fr
      ? `Salut ${targetPlayerName} ! Rejoins ma table Canasta (${teamName}) · Code ${activeRoom.roomCode} : ${personalUrl}`
      : `Hi ${targetPlayerName}! Join my Canasta table (${teamName}) · Code ${activeRoom.roomCode}: ${personalUrl}`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: fr
            ? `Invitation Canasta pour ${targetPlayerName}`
            : `Canasta Invite for ${targetPlayerName}`,
          text,
          url: personalUrl,
        });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(personalUrl);
      }
      setCopiedSeatInvite(seatIndex);
      showTransientNotice(
        fr
          ? `Lien d’invitation personnel copié pour ${targetPlayerName} !`
          : `Personal invite link ready for ${targetPlayerName}!`
      );
      window.setTimeout(() => {
        setCopiedSeatInvite((prev) => (prev === seatIndex ? null : prev));
      }, 2500);
    } catch {
      // User dismissed native share sheet
    }
  };

  const handleHostResumeRoom = async (room: MultiplayerRoomDoc) => {
    setBusy(true);
    setBusyRoomCode(room.roomCode);
    setErrorMsg(null);
    setConfirmCancelCode(null);
    try {
      const otherHostedActive = inProgressRooms
        .filter(
          (r) =>
            r.roomCode !== room.roomCode &&
            r.hostUid === viewerUid &&
            (r.status === 'PLAYING' || r.hostActive === true)
        )
        .map((r) => r.roomCode);
      const { room: resumed, session } = await resumeMultiplayerRoom(
        room.roomCode,
        otherHostedActive
      );
      onSessionChange(session, resumed);
    } catch (err) {
      handleFriendlyError(err);
    } finally {
      setBusy(false);
      setBusyRoomCode(null);
    }
  };

  const handleGuestResumeRoom = async (room: MultiplayerRoomDoc) => {
    const matchingPending =
      pendingSession && pendingSession.roomCode === room.roomCode ? pendingSession : null;
    const mySeat =
      room.seats.find((s) => !s.isBot && s.uid === viewerUid) ??
      (matchingPending ? room.seats[matchingPending.seatIndex] : undefined);
    const effectiveName = (
      (mySeat && !mySeat.isBot ? mySeat.name : '') ||
      matchingPending?.playerName ||
      playerName.trim() ||
      'Player'
    ).slice(0, 18);
    setBusy(true);
    setBusyRoomCode(room.roomCode);
    setErrorMsg(null);
    try {
      const { room: joined, session } = await joinMultiplayerRoom({
        roomCode: room.roomCode,
        playerName: effectiveName,
        gender: mySeat?.gender ?? gender,
        avatarId: mySeat?.avatarId ?? selectedAvatarId,
        preferredSeatIndex: matchingPending?.seatIndex ?? mySeat?.seatIndex,
        useExpectedIdentity: Boolean(mySeat && !mySeat.isBot),
        lang,
      });
      onSessionChange(session, joined);
    } catch (err) {
      handleFriendlyError(err);
    } finally {
      setBusy(false);
      setBusyRoomCode(null);
    }
  };

  const handleCancelRoom = async (roomCode: string) => {
    setBusy(true);
    setBusyRoomCode(roomCode);
    setErrorMsg(null);
    try {
      await cancelMultiplayerRoom(roomCode);
      setConfirmCancelCode(null);
      setInProgressRooms((prev) => prev.filter((r) => r.roomCode !== roomCode));
      if (pendingSession?.roomCode === roomCode) {
        onClearPendingSession?.();
      }
    } catch (err) {
      handleFriendlyError(err);
    } finally {
      setBusy(false);
      setBusyRoomCode(null);
    }
  };

  const handleSwitchSeat = async (seatIndex: 0 | 1 | 2 | 3) => {
    if (!activeRoom || !activeSession) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const nextSeat = await switchRoomSeat({
        roomCode: activeRoom.roomCode,
        seatIndex,
        playerName: activeSession.playerName,
        gender,
        avatarId: selectedAvatarId,
        lang,
      });
      onSessionChange({ ...activeSession, seatIndex: nextSeat });
    } catch (err) {
      handleFriendlyError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleChangeBotSkill = async (seatIndex: 0 | 1 | 2 | 3, skill: BotSkillLevel) => {
    if (!activeRoom || !isHost) return;
    const nextSeats = activeRoom.seats.map((s) =>
      s.seatIndex === seatIndex && s.isBot ? { ...s, botSkill: skill } : s
    );
    try {
      await updateRoomLobbySettings(activeRoom.roomCode, { seats: nextSeats });
    } catch (err) {
      handleFriendlyError(err);
    }
  };

  const handleChangeBotPlayer = async (seatIndex: 0 | 1 | 2 | 3, targetName: string) => {
    if (!activeRoom || !isHost) return;
    const chosen = availableRoster.find(
      (r) => r.name.trim().toLowerCase() === targetName.trim().toLowerCase()
    );
    if (!chosen) return;
    const norm = chosen.name.trim().toLowerCase();

    // Block selecting any player already seated as a Human at the table
    const conflictHuman = activeRoom.seats.find(
      (s) => !s.isBot && s.name.trim().toLowerCase() === norm
    );
    if (conflictHuman) {
      setErrorMsg(
        fr
          ? `${chosen.name} joue déjà comme joueur humain à la table et ne peut pas être dans les deux équipes.`
          : `${chosen.name} is already seated as a human player and cannot play for both teams.`
      );
      return;
    }

    const currentSeat = activeRoom.seats[seatIndex];
    if (!currentSeat || !currentSeat.isBot) return;

    const existingBotIdx = activeRoom.seats.findIndex(
      (s) => s.seatIndex !== seatIndex && s.isBot && s.name.trim().toLowerCase() === norm
    );

    const nextSeats = activeRoom.seats.map((s) => ({ ...s }));
    nextSeats[seatIndex] = {
      ...currentSeat,
      name: chosen.name,
      gender: chosen.gender,
      avatarId: chosen.defaultAvatarId,
      botSkill: chosen.skillLevel,
    };

    // Cleanly swap if that bot was sitting in another bot seat (so no duplicate across teams!)
    if (existingBotIdx >= 0) {
      nextSeats[existingBotIdx] = {
        ...nextSeats[existingBotIdx],
        name: currentSeat.name,
        gender: currentSeat.gender,
        avatarId: currentSeat.avatarId,
        botSkill: currentSeat.botSkill,
      };
      if (nextSeats[existingBotIdx].teamId !== currentSeat.teamId) {
        showTransientNotice(
          fr
            ? `${chosen.name} et ${currentSeat.name} ont échangé d’équipe (aucun doublon entre équipes).`
            : `Swapped ${chosen.name} and ${currentSeat.name} across teams (no player on both teams).`
        );
      }
    }

    const syncedNames = resolveLobbyTeamNames(
      nextSeats,
      activeRoom.team1Name,
      activeRoom.team2Name
    );

    setErrorMsg(null);
    try {
      await updateRoomLobbySettings(activeRoom.roomCode, {
        seats: nextSeats,
        team1Name: syncedNames.team1Name,
        team2Name: syncedNames.team2Name,
      });
    } catch (err) {
      handleFriendlyError(err);
    }
  };

  const handleRotateLobbyPartners = async () => {
    if (!activeRoom || !isHost) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const rotated = rotateLobbyPartnerSeats(activeRoom.seats);
      const syncedNames = resolveLobbyTeamNames(
        rotated,
        activeRoom.team1Name,
        activeRoom.team2Name
      );
      await updateRoomLobbySettings(activeRoom.roomCode, {
        seats: rotated,
        team1Name: syncedNames.team1Name,
        team2Name: syncedNames.team2Name,
      });
      showTransientNotice(
        fr
          ? `Partenaires échangés ! ${rotated[0]?.name} & ${rotated[2]?.name} contre ${rotated[1]?.name} & ${rotated[3]?.name}.`
          : `Partners switched! ${rotated[0]?.name} & ${rotated[2]?.name} vs ${rotated[1]?.name} & ${rotated[3]?.name}.`
      );
    } catch (err) {
      handleFriendlyError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLobbyTeams = (silent = false) => {
    if (!activeRoom || !onSaveTeamWithMembers) return;
    const syncedNames = resolveLobbyTeamNames(
      activeRoom.seats,
      activeRoom.team1Name,
      activeRoom.team2Name
    );
    const t1Members = [activeRoom.seats[0]?.name, activeRoom.seats[2]?.name].filter(
      Boolean
    ) as string[];
    const t2Members = [activeRoom.seats[1]?.name, activeRoom.seats[3]?.name].filter(
      Boolean
    ) as string[];
    const t1Saved = findSavedTeamByName(savedTeamNames, syncedNames.team1Name);
    const t2Saved = findSavedTeamByName(savedTeamNames, syncedNames.team2Name);
    const t1HasHuman = Boolean(
      (activeRoom.seats[0] && (!activeRoom.seats[0].isBot || activeRoom.seats[0].expectedHuman)) ||
        (activeRoom.seats[2] && (!activeRoom.seats[2].isBot || activeRoom.seats[2].expectedHuman))
    );
    const t2HasHuman = Boolean(
      (activeRoom.seats[1] && (!activeRoom.seats[1].isBot || activeRoom.seats[1].expectedHuman)) ||
        (activeRoom.seats[3] && (!activeRoom.seats[3].isBot || activeRoom.seats[3].expectedHuman))
    );

    if (t1HasHuman && (!silent || !isGenericTeamName(syncedNames.team1Name) || t1Saved)) {
      onSaveTeamWithMembers(
        syncedNames.team1Name,
        t1Saved?.category ?? 'human',
        t1Members
      );
    }
    if (t2HasHuman && (!silent || !isGenericTeamName(syncedNames.team2Name) || t2Saved)) {
      onSaveTeamWithMembers(
        syncedNames.team2Name,
        t2Saved?.category ?? 'human',
        t2Members
      );
    }
    if (!silent) {
      showTransientNotice(
        fr
          ? `Équipes et joueurs associés sauvegardés (${syncedNames.team1Name} & ${syncedNames.team2Name}).`
          : `Saved both teams with their current players (${syncedNames.team1Name} & ${syncedNames.team2Name}).`
      );
    }
  };

  const handleStartMatch = async () => {
    if (!activeRoom || !isHost) return;
    const lineupCheck = validateTableLineupNoDuplicates(
      [activeRoom.seats[0]?.name ?? '', activeRoom.seats[2]?.name ?? ''],
      [activeRoom.seats[1]?.name ?? '', activeRoom.seats[3]?.name ?? '']
    );
    if (!lineupCheck.ok) {
      setErrorMsg(
        fr
          ? `Impossible de démarrer : ${lineupCheck.duplicateNames.join(', ')} apparaît plus d’une fois à la table.`
          : `Cannot start match: ${lineupCheck.duplicateNames.join(', ')} appears in more than one seat.`
      );
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      handleSaveLobbyTeams(true);
      await startMultiplayerMatch(activeRoom, lang);
      onClose();
    } catch (err) {
      handleFriendlyError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveLobby = async () => {
    if (!activeRoom) {
      onSessionChange(null, null);
      return;
    }
    setBusy(true);
    try {
      await leaveMultiplayerRoom(activeRoom.roomCode, lang);
      onSessionChange(null, null);
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = (kind: 'code' | 'link') => {
    if (!activeRoom || typeof window === 'undefined') return;
    const text =
      kind === 'code'
        ? activeRoom.roomCode
        : `${window.location.origin}/?room=${activeRoom.roomCode}`;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedKind(kind);
        window.setTimeout(() => setCopiedKind(null), 2000);
      });
    }
  };

  const handleShareInvite = async (roomCode: string, tournamentLabel?: string) => {
    if (typeof window === 'undefined') return;
    const inviteUrl = `${window.location.origin}/?room=${roomCode}`;
    const title = fr
      ? `Invitation Canasta · Table ${roomCode}`
      : `Canasta Invite · Table ${roomCode}`;
    const text = fr
      ? `Rejoins ma table de Canasta Hand & Foot${tournamentLabel ? ` (${tournamentLabel})` : ''} — Code : ${roomCode}`
      : `Join my Canasta Hand & Foot table${tournamentLabel ? ` (${tournamentLabel})` : ''} — Code: ${roomCode}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url: inviteUrl });
        setCopiedKind('share');
        setSharedRoomCode(roomCode);
        window.setTimeout(() => {
          setCopiedKind(null);
          setSharedRoomCode(null);
        }, 2200);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(`${text}\n${inviteUrl}`).then(() => {
        setCopiedKind('share');
        setSharedRoomCode(roomCode);
        window.setTimeout(() => {
          setCopiedKind(null);
          setSharedRoomCode(null);
        }, 2200);
      });
    }
  };

  const renderSeatCard = (seatIndex: 0 | 1 | 2 | 3, accent: 'orange' | 'purple') => {
    if (!activeRoom || !activeSession) return null;
    const seat = activeRoom.seats[seatIndex];
    if (!seat) return null;
    const isMe = !seat.isBot && seat.uid === activeSession.uid;
    const isHostSeat = !seat.isBot && seat.uid === activeRoom.hostUid;
    const canSitHere = seat.isBot && !busy;

    const borderClass = isMe
      ? accent === 'orange'
        ? 'border-orange-300 bg-orange-500/20'
        : 'border-purple-300 bg-purple-500/20'
      : 'border-white/10 bg-slate-950/70';

    return (
      <div
        key={seatIndex}
        className={`rounded-xl border p-2.5 flex flex-col gap-2 transition-colors ${borderClass}`}
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <PlayerAvatar
              name={seat.name}
              gender={seat.gender}
              avatarId={seat.avatarId}
              size="sm"
            />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-white truncate flex items-center gap-1">
                <span>{seat.name}</span>
                {isMe && (
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-400 text-slate-950">
                    {fr ? 'Vous' : 'You'}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-300 flex items-center gap-1">
                {seat.isBot ? (
                  seat.expectedHuman && seat.expectedPlayerName ? (
                    <>
                      <Clock className="w-3 h-3 text-amber-300 shrink-0" />
                      <span className="text-amber-200 font-bold truncate">
                        {fr
                          ? `En attente de ${seat.expectedPlayerName}`
                          : `Waiting for ${seat.expectedPlayerName}`}
                      </span>
                    </>
                  ) : (
                    <>
                      <Bot className="w-3 h-3 text-slate-400" />
                      <span>{fr ? 'Place ouverte (Bot IA)' : 'Open Seat (AI Bot)'}</span>
                    </>
                  )
                ) : (
                  <>
                    <UserCheck className="w-3 h-3 text-emerald-300" />
                    <span className="text-emerald-200 font-bold">
                      {isHostSeat
                        ? fr
                          ? 'Hôte · Connecté'
                          : 'Host · Connected'
                        : fr
                          ? 'Connecté'
                          : 'Connected'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {canSitHere && (
            <button
              type="button"
              onClick={() => handleSwitchSeat(seatIndex)}
              className="min-h-[32px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-[11px] font-extrabold text-white cursor-pointer shrink-0"
            >
              {fr ? 'S’asseoir' : 'Sit Here'}
            </button>
          )}
        </div>

        {seat.isBot && isHost && seat.expectedHuman && seat.expectedPlayerName && (
          <div className="pt-1.5 border-t border-white/10 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400 truncate">
              {fr ? 'Lien 1-clic pour son téléphone :' : '1-tap link for their phone:'}
            </span>
            <button
              type="button"
              onClick={() => void handleSharePersonalSeatInvite(seatIndex, seat.expectedPlayerName!)}
              className="min-h-[30px] px-2.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-100 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copiedSeatInvite === seatIndex ? (
                <Check className="w-3 h-3 text-emerald-300" />
              ) : (
                <Share2 className="w-3 h-3 text-amber-300" />
              )}
              <span>
                {copiedSeatInvite === seatIndex
                  ? fr
                    ? 'Copié !'
                    : 'Copied!'
                  : fr
                    ? `Inviter ${seat.expectedPlayerName}`
                    : `Invite ${seat.expectedPlayerName}`}
              </span>
            </button>
          </div>
        )}

        {seat.isBot && isHost && (
          <div className="space-y-1.5 pt-1.5 border-t border-white/10">
            {availableRoster.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-slate-400 shrink-0">
                  {fr ? 'Bot :' : 'Bot:'}
                </span>
                <select
                  value={seat.name}
                  onChange={(e) => void handleChangeBotPlayer(seatIndex, e.target.value)}
                  aria-label={`Seat ${seatIndex + 1} Bot Player`}
                  className="flex-1 min-w-0 text-[11px] font-bold bg-slate-900 border border-white/15 rounded-lg px-2 py-1 text-slate-100 cursor-pointer"
                >
                  {!availableRoster.some(
                    (r) => r.name.trim().toLowerCase() === seat.name.trim().toLowerCase()
                  ) && <option value={seat.name}>{seat.name}</option>}
                  {availableRoster
                    .filter((r) => {
                      const norm = r.name.trim().toLowerCase();
                      return !activeRoom.seats.some(
                        (s) => !s.isBot && s.name.trim().toLowerCase() === norm
                      );
                    })
                    .map((r) => {
                      const otherSeat = activeRoom.seats.find(
                        (s) =>
                          s.seatIndex !== seatIndex &&
                          s.isBot &&
                          s.name.trim().toLowerCase() === r.name.trim().toLowerCase()
                      );
                      const suffix = otherSeat
                        ? fr
                          ? ' (Échanger)'
                          : ' (Swap)'
                        : '';
                      return (
                        <option key={r.id} value={r.name}>
                          {r.name}
                          {suffix}
                        </option>
                      );
                    })}
                </select>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-slate-400 shrink-0">
                {fr ? 'Niveau Bot :' : 'Bot Skill:'}
              </span>
              <select
                value={seat.botSkill}
                onChange={(e) =>
                  handleChangeBotSkill(seatIndex, e.target.value as BotSkillLevel)
                }
                aria-label={`Seat ${seatIndex + 1} Bot Skill`}
                className="text-[11px] font-bold bg-slate-900 border border-white/15 rounded-lg px-2 py-1 text-slate-100 cursor-pointer"
              >
                <option value="beginner">{fr ? 'Débutant' : 'Beginner'}</option>
                <option value="intermediate">{fr ? 'Intermédiaire' : 'Intermediate'}</option>
                <option value="expert">Expert</option>
                <option value="guru">Guru</option>
              </select>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderInProgressCard = (room: MultiplayerRoomDoc) => {
    const isMyHostedRoom = room.hostUid === viewerUid;
    const hostSeat = room.seats.find((s) => !s.isBot && s.uid === room.hostUid) ?? room.seats[0];
    const hostName = hostSeat?.name || (fr ? 'l’hôte' : 'Host');
    const guestCanResume = isRoomReactivatedForGuest(room);
    const isGreyedOut = !isMyHostedRoom && !guestCanResume;
    const isConfirmingCancel = confirmCancelCode === room.roomCode;
    const isBusyHere = busy && busyRoomCode === room.roomCode;
    const updatedMs = getRoomTimestampMs(room.updatedAt) || getRoomTimestampMs(room.createdAt);
    const hasStarted = Boolean(room.state);
    const roundNumber = room.state?.roundNumber ?? 0;
    const maxRounds = room.state?.maxRounds ?? 4;
    const t1Score = room.state?.teamScores?.team1 ?? 0;
    const t2Score = room.state?.teamScores?.team2 ?? 0;
    const humanNames = room.seats.filter((s) => !s.isBot).map((s) => s.name);
    const botNames = room.seats.filter((s) => s.isBot).map((s) => s.name);

    const cardStyle = isGreyedOut
      ? 'border-white/10 bg-slate-950/55 opacity-55 grayscale-[35%]'
      : !isMyHostedRoom && guestCanResume
        ? 'border-emerald-400/75 bg-emerald-950/35 ring-1 ring-emerald-400/30 shadow-lg shadow-emerald-950/50'
        : 'border-amber-400/40 bg-slate-950/80';

    return (
      <div
        key={room.roomCode}
        data-testid={`mp-inprogress-card-${room.roomCode}`}
        className={`rounded-2xl border p-3.5 space-y-2.5 transition-all ${cardStyle}`}
      >
        {/* Top row: Room Code, Tournament, Status badge */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="font-mono-num text-sm font-black tracking-[0.18em] px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/50 text-amber-200">
              {room.roomCode}
            </span>
            <span
              className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                isMyHostedRoom
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-sky-500/15 border-sky-400/40 text-sky-200'
              }`}
            >
              {isMyHostedRoom ? (fr ? 'Hôte' : 'Host') : fr ? 'Joueur' : 'Player'}
            </span>
            {room.tournamentName && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/30 text-amber-200 truncate max-w-[160px]">
                <Trophy className="w-3 h-3 shrink-0" />
                <span className="truncate">{room.tournamentName}</span>
              </span>
            )}
          </div>

          <div className="shrink-0 text-right">
            {!isMyHostedRoom ? (
              guestCanResume ? (
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold px-2 py-1 rounded-lg bg-emerald-400/25 border border-emerald-300/60 text-emerald-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  {fr ? 'Réactivée par l’hôte' : 'Host Active'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-800 border border-white/15 text-slate-300">
                  <PauseCircle className="w-3 h-3" />
                  {fr ? 'En pause' : 'Paused'}
                </span>
              )
            ) : room.status === 'PAUSED' || room.hostActive === false ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200">
                <PauseCircle className="w-3 h-3" />
                {fr ? 'En pause' : 'Paused'}
              </span>
            ) : room.status === 'LOBBY' ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200">
                {fr ? 'Salon' : 'Lobby'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {fr ? 'En cours' : 'Active'}
              </span>
            )}
          </div>
        </div>

        {/* Teams & Scoreboard */}
        {(() => {
          const resolvedNames = resolveLobbyTeamNames(room.seats, room.team1Name, room.team2Name);
          return (
            <div className="rounded-xl bg-slate-900/80 border border-white/10 p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-extrabold text-orange-300 leading-tight break-words">
                  {resolvedNames.team1Name}
                </div>
                {hasStarted && (
                  <div className="font-mono-num text-sm font-black text-white mt-0.5">
                    {t1Score.toLocaleString()}
                  </div>
                )}
              </div>
              <div className="text-center px-1.5 shrink-0">
                {hasStarted ? (
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200 bg-amber-400/15 border border-amber-400/30 px-2 py-0.5 rounded-md whitespace-nowrap">
                    {fr ? `Manche ${roundNumber}/${maxRounds}` : `Rd ${roundNumber}/${maxRounds}`}
                  </div>
                ) : (
                  <div className="text-[10px] font-bold text-slate-400">
                    {fr ? 'Pas commencée' : 'Not started'}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 text-right">
                <div className="text-[11px] font-extrabold text-purple-300 leading-tight break-words">
                  {resolvedNames.team2Name}
                </div>
                {hasStarted && (
                  <div className="font-mono-num text-sm font-black text-white mt-0.5">
                    {t2Score.toLocaleString()}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Players + Last updated */}
        <div className="flex items-start justify-between gap-2 text-[11px] text-slate-300">
          <div className="min-w-0 leading-snug break-words">
            <span className="font-bold text-white">{humanNames.join(', ')}</span>
            {botNames.length > 0 && (
              <span className="text-slate-400">
                {' '}
                + {botNames.join(', ')} ({fr ? 'IA' : 'AI'})
              </span>
            )}
          </div>
          {updatedMs > 0 && (
            <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 shrink-0 mt-0.5">
              <Clock className="w-3 h-3" />
              {formatRelativeTime(updatedMs, fr)}
            </span>
          )}
        </div>

        {/* Action Row */}
        {isMyHostedRoom ? (
          isConfirmingCancel ? (
            <div className="rounded-xl bg-rose-950/70 border border-rose-400/50 p-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-xs font-bold text-rose-100 leading-snug">
                {fr
                  ? `Annuler définitivement la table ${room.roomCode} ?`
                  : `Permanently cancel table ${room.roomCode}?`}
              </span>
              <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmCancelCode(null)}
                  className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-100 cursor-pointer"
                >
                  {fr ? 'Garder' : 'Keep'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCancelRoom(room.roomCode)}
                  className="min-h-[38px] px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-xs font-extrabold text-white cursor-pointer"
                >
                  {isBusyHere
                    ? fr
                      ? 'Annulation...'
                      : 'Cancelling...'
                    : fr
                      ? 'Oui, Annuler'
                      : 'Yes, Cancel'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2 pt-0.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleHostResumeRoom(room)}
                className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>
                  {isBusyHere
                    ? fr
                      ? 'Reprise...'
                      : 'Resuming...'
                    : hasStarted
                      ? fr
                        ? 'Reprendre la Partie'
                        : 'Resume Match'
                      : fr
                        ? 'Ouvrir le Salon'
                        : 'Open Lobby'}
                </span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleShareInvite(room.roomCode, room.tournamentName)}
                  aria-label={fr ? `Partager le lien ${room.roomCode}` : `Share invite link ${room.roomCode}`}
                  className="min-h-[38px] px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-100 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {sharedRoomCode === room.roomCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {sharedRoomCode === room.roomCode
                      ? fr
                        ? 'Lien partagé'
                        : 'Invite Shared'
                      : fr
                        ? 'Partager Lien'
                        : 'Share Invite'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmCancelCode(room.roomCode)}
                  aria-label={fr ? `Annuler la partie ${room.roomCode}` : `Cancel match ${room.roomCode}`}
                  className="min-h-[38px] px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/45 text-rose-100 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{fr ? 'Annuler Partie' : 'Cancel Match'}</span>
                </button>
              </div>
            </div>
          )
        ) : guestCanResume ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGuestResumeRoom(room)}
            className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>
              {isBusyHere
                ? fr
                  ? 'Connexion...'
                  : 'Rejoining...'
                : hasStarted
                  ? fr
                    ? `Reprendre avec ${hostName}`
                    : `Resume with ${hostName}`
                  : fr
                    ? `Rejoindre le Salon (${hostName})`
                    : `Join Lobby (${hostName})`}
            </span>
          </button>
        ) : (
          <div className="w-full min-h-[38px] px-3 rounded-xl bg-slate-900/90 border border-white/10 text-slate-400 font-bold text-[11px] flex items-center justify-center gap-1.5 select-none">
            <PauseCircle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {fr
                ? `En attente que ${hostName} réactive cette partie`
                : `Waiting for ${hostName} to resume this match`}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-5 sm:pt-[calc(env(safe-area-inset-top)+1.25rem)] sm:pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={fr ? 'Multijoueur · Code de Table' : 'Multiplayer · Room Code'}
        className="w-full max-w-xl max-h-full rounded-2xl bg-slate-900 border border-emerald-400/40 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 bg-slate-950/75 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-400/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
              <Wifi className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-white leading-tight">
                {fr ? 'Jouer avec Amis (2–4 Joueurs)' : 'Play with Friends (2–4 Players)'}
              </h2>
              <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                {fr
                  ? 'Juste un nom et un code de table — iPhone, iPad et ordinateur.'
                  : 'Just a name and room code — works on iPhones, iPads & desktops.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {errorMsg && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 p-3 text-xs text-rose-100 space-y-2">
              <p className="font-bold">{errorMsg}</p>
              {anonAuthBlocked && (
                <a
                  href={ANON_AUTH_SETUP_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-xs"
                >
                  {fr
                    ? 'Ouvrir Firebase → Sign-in method → Anonymous'
                    : 'Open Firebase → Sign-in method → Anonymous'}
                </a>
              )}
            </div>
          )}

          {lobbyNotice && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-3 py-2 text-xs font-bold text-emerald-100">
              {lobbyNotice}
            </div>
          )}

          {/* Active Lobby Screen */}
          {activeRoom && activeSession ? (
            <div className="space-y-4">
              {/* Room Code Banner */}
              <div className="rounded-2xl bg-gradient-to-br from-emerald-950/90 to-slate-950 border border-emerald-400/40 p-4 text-center space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-300">
                  {fr ? 'Code de Table à Partager' : 'Share This Room Code'}
                </div>
                <div
                  data-testid="mp-room-code"
                  className="font-mono-num text-4xl font-black tracking-[0.28em] text-amber-300 pl-[0.28em]"
                >
                  {activeRoom.roomCode}
                </div>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      void handleShareInvite(activeRoom.roomCode, activeRoom.tournamentName)
                    }
                    className="min-h-[38px] px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    {copiedKind === 'share' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedKind === 'share'
                        ? fr
                          ? 'Invitation partagée !'
                          : 'Invite Shared!'
                        : fr
                          ? 'Partager l’Invitation'
                          : 'Share Invite'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy('code')}
                    className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKind === 'code' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-amber-300" />
                    )}
                    <span>
                      {copiedKind === 'code'
                        ? fr
                          ? 'Code copié !'
                          : 'Code Copied!'
                        : fr
                          ? 'Copier Code'
                          : 'Copy Code'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy('link')}
                    className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-extrabold text-emerald-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKind === 'link' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5 text-emerald-300" />
                    )}
                    <span>
                      {copiedKind === 'link'
                        ? fr
                          ? 'Lien copié !'
                          : 'Link Copied!'
                        : fr
                          ? 'Copier Lien'
                          : 'Copy Link'}
                    </span>
                  </button>
                </div>

                {activeRoom.tournamentName && (
                  <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-left">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200 min-w-0">
                      <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">
                        {fr ? 'Tournoi :' : 'Tournament:'} {activeRoom.tournamentName}
                      </span>
                    </div>
                    {onOpenTournamentStandings && activeRoom.tournamentId && (
                      <button
                        type="button"
                        onClick={() => onOpenTournamentStandings(activeRoom.tournamentId)}
                        className="text-[11px] font-extrabold text-amber-300 underline cursor-pointer shrink-0"
                      >
                        {fr ? 'Voir Classement' : 'View Leaderboard'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Host Quick Team Rotation & Save Controls */}
              {isHost && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRotateLobbyPartners()}
                    className="min-h-[38px] px-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-100 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fr ? 'Échanger Partenaires' : 'Switch Partners'}</span>
                  </button>
                  {onSaveTeamWithMembers && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaveLobbyTeams(false)}
                      className="min-h-[38px] px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-100 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 shrink-0" />
                      <span>{fr ? 'Sauver Équipes' : 'Save Teams'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Side-by-Side 2 Teams / 4 Seats */}
              {(() => {
                const resolvedActiveNames = resolveLobbyTeamNames(
                  activeRoom.seats,
                  activeRoom.team1Name,
                  activeRoom.team2Name
                );
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Team 1 (Warm Orange) */}
                    <div className="rounded-2xl border border-orange-400/40 bg-orange-950/20 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black uppercase tracking-wide text-orange-300 truncate">
                          {resolvedActiveNames.team1Name}
                        </span>
                        <span className="text-[10px] font-bold text-orange-200/70">
                          {fr ? 'Équipe 1' : 'Team 1'}
                        </span>
                      </div>
                      {renderSeatCard(0, 'orange')}
                      {renderSeatCard(2, 'orange')}
                    </div>

                    {/* Team 2 (Royal Purple) */}
                    <div className="rounded-2xl border border-purple-400/40 bg-purple-950/25 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black uppercase tracking-wide text-purple-300 truncate">
                          {resolvedActiveNames.team2Name}
                        </span>
                        <span className="text-[10px] font-bold text-purple-200/70">
                          {fr ? 'Équipe 2' : 'Team 2'}
                        </span>
                      </div>
                      {renderSeatCard(1, 'purple')}
                      {renderSeatCard(3, 'purple')}
                    </div>
                  </div>
                );
              })()}

              {/* Lobby Actions */}
              <div className="flex items-center gap-2 pt-1">
                {isHost ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleStartMatch}
                    className="flex-1 min-h-[46px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      {fr
                        ? `Démarrer (${humanCount} Humain${humanCount > 1 ? 's' : ''}${botCount > 0 ? ` + ${botCount} Bot${botCount > 1 ? 's' : ''}` : ''})`
                        : `Start Match (${humanCount} Human${humanCount > 1 ? 's' : ''}${botCount > 0 ? ` + ${botCount} Bot${botCount > 1 ? 's' : ''}` : ''})`}
                    </span>
                  </button>
                ) : (
                  <div className="flex-1 min-h-[46px] px-4 rounded-xl bg-slate-950/80 border border-amber-400/35 text-amber-200 font-bold text-xs flex items-center justify-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-300" />
                    <span>
                      {fr
                        ? `En attente que ${activeRoom.seats[0]?.name || 'l’hôte'} démarre la partie...`
                        : `Waiting for ${activeRoom.seats[0]?.name || 'the host'} to start...`}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLeaveLobby}
                  className="min-h-[46px] px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{fr ? 'Quitter' : 'Leave'}</span>
                </button>
              </div>
            </div>
          ) : (
            /* 3-Tab Multiplayer Hub: In Progress | Host Table | Join by Code */
            <div className="space-y-4">
              {/* Tab Bar — content-sized flex-auto so every label stays 100% readable in EN & FR on mobile */}
              <div className="flex items-stretch gap-1 p-1 rounded-xl bg-slate-950 border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    userPickedTabRef.current = true;
                    setTab('inProgress');
                    setErrorMsg(null);
                  }}
                  className={`flex-auto min-h-[42px] px-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    tab === 'inProgress'
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5 shrink-0" />
                  <span>{fr ? 'En cours' : 'In Progress'}</span>
                  {mergedInProgressRooms.length > 0 && (
                    <span
                      className={`text-[10px] font-black px-1.5 py-0.5 rounded-md leading-none ${
                        tab === 'inProgress'
                          ? 'bg-slate-950 text-amber-300'
                          : 'bg-amber-400/25 text-amber-200'
                      }`}
                    >
                      {mergedInProgressRooms.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    userPickedTabRef.current = true;
                    setTab('host');
                    setErrorMsg(null);
                  }}
                  className={`flex-auto min-h-[42px] px-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    tab === 'host'
                      ? 'bg-emerald-400 text-slate-950 shadow'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>{fr ? 'Créer' : 'Host'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    userPickedTabRef.current = true;
                    setTab('join');
                    setErrorMsg(null);
                  }}
                  className={`flex-auto min-h-[42px] px-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    tab === 'join'
                      ? 'bg-sky-400 text-slate-950 shadow'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  <Wifi className="w-3.5 h-3.5 shrink-0" />
                  <span>{fr ? 'Rejoindre' : 'Join'}</span>
                </button>
              </div>

              {tab === 'inProgress' ? (
                <div className="space-y-3">
                  <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3 text-[11px] text-slate-300 leading-relaxed">
                    {fr
                      ? 'Les parties multijoueur non terminées sont sauvegardées automatiquement. L’hôte peut reprendre ou annuler une partie à tout moment — dès que l’hôte la réactive, elle s’illumine sur l’écran des autres joueurs.'
                      : 'Unfinished multiplayer matches are saved automatically. The host can resume or cancel a match anytime—once the host resumes a table, it lights up on the other players’ screens while other paused matches stay greyed out.'}
                  </div>

                  {roomsLoading && mergedInProgressRooms.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-8 flex items-center justify-center gap-2 text-xs font-bold text-slate-300">
                      <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                      <span>
                        {fr
                          ? 'Chargement de vos parties en cours...'
                          : 'Loading your games in progress...'}
                      </span>
                    </div>
                  ) : mergedInProgressRooms.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-6 text-center space-y-3">
                      <div className="text-sm font-extrabold text-white">
                        {fr
                          ? 'Aucune partie multijoueur en cours'
                          : 'No Multiplayer Games in Progress'}
                      </div>
                      <p className="text-xs text-slate-400 max-w-sm mx-auto">
                        {fr
                          ? 'Créez une table ou rejoignez un ami par code. Vous pourrez mettre en pause et reprendre vos parties sur plusieurs jours.'
                          : 'Host a new table or join a friend by room code. Unfinished matches stay saved here so you can pause and finish them days later.'}
                      </p>
                      <div className="flex items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            userPickedTabRef.current = true;
                            setTab('host');
                          }}
                          className="min-h-[38px] px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-xs cursor-pointer"
                        >
                          {fr ? 'Créer une Table' : 'Host Table'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            userPickedTabRef.current = true;
                            setTab('join');
                          }}
                          className="min-h-[38px] px-3.5 rounded-xl bg-sky-400/20 hover:bg-sky-400/30 border border-sky-400/40 text-sky-200 font-extrabold text-xs cursor-pointer"
                        >
                          {fr ? 'Rejoindre par Code' : 'Join by Code'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {mergedInProgressRooms.map((room) => renderInProgressCard(room))}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {presetMatch?.bannerLabel && tab === 'host' && (
                    <div className="rounded-xl bg-amber-400/15 border border-amber-400/45 px-3 py-2 flex items-center gap-2 text-xs text-amber-100">
                      <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                          {fr ? 'Match de Ligue Coupe Canasta' : 'Canasta Cup League Match'}
                        </div>
                        <div className="font-bold truncate">{presetMatch.bannerLabel}</div>
                      </div>
                    </div>
                  )}

                  {/* Player Name + Gender + Quick Saved Profiles */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                      {fr ? 'Votre Nom (synchronisé avec les autres téléphones)' : 'Your Name (Synced to All Phones)'}
                    </label>
                    <div className="flex items-center gap-2">
                      <PlayerAvatar
                        name={playerName || 'Player'}
                        gender={gender}
                        avatarId={selectedAvatarId}
                        size="sm"
                      />
                      <input
                        type="text"
                        maxLength={18}
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        placeholder={fr ? 'ex. Gilles' : 'e.g. Gilles'}
                        className="flex-1 min-h-[42px] px-3 rounded-xl bg-slate-950 border border-white/15 text-sm font-bold text-white focus:outline-none focus:border-emerald-400"
                      />
                      <div className="flex items-center rounded-xl bg-slate-950 border border-white/15 p-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setGender('male')}
                          className={`min-h-[36px] px-2.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                            gender === 'male' ? 'bg-sky-500 text-slate-950' : 'text-slate-400'
                          }`}
                        >
                          M
                        </button>
                        <button
                          type="button"
                          onClick={() => setGender('female')}
                          className={`min-h-[36px] px-2.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                            gender === 'female' ? 'bg-pink-400 text-slate-950' : 'text-slate-400'
                          }`}
                        >
                          F
                        </button>
                      </div>
                    </div>

                    {humanProfiles.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        <span className="text-[10px] font-bold text-slate-400">
                          {fr ? 'Profils créés :' : 'Your Profiles:'}
                        </span>
                        {humanProfiles.map((hp) => {
                          const isSelected =
                            playerName.trim().toLowerCase() === hp.name.trim().toLowerCase();
                          return (
                            <button
                              key={hp.id}
                              type="button"
                              onClick={() => handleSelectSavedProfile(hp)}
                              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-emerald-400/20 border-emerald-400 text-emerald-200'
                                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              <span>{hp.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {tab === 'host' ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-extrabold uppercase tracking-wider text-orange-300">
                            {fr ? 'Nom Équipe 1' : 'Team 1 Name'}
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              maxLength={24}
                              value={team1Name}
                              onChange={(e) => setTeam1Name(e.target.value)}
                              className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-slate-950 border border-orange-400/40 text-sm font-bold text-white focus:outline-none focus:border-orange-300"
                            />
                            {onSaveTeamWithMembers && (
                              <button
                                type="button"
                                onClick={() => handleSaveHostDraftTeam('team1')}
                                disabled={!team1Name.trim()}
                                className="min-h-[40px] px-2.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 disabled:opacity-40 border border-orange-400/45 text-orange-200 text-xs font-extrabold shrink-0 cursor-pointer"
                              >
                                {fr ? 'Sauver' : 'Save'}
                              </button>
                            )}
                          </div>
                          {savedHumanTeams.length > 0 && (
                            <div className="flex items-center gap-1 flex-wrap pt-0.5">
                              {savedHumanTeams.slice(0, 6).map((st) => {
                                const isActive =
                                  team1Name.trim().toLowerCase() === st.name.trim().toLowerCase();
                                const membersLabel =
                                  st.memberNames.length > 0
                                    ? ` (${st.memberNames.join(' & ')})`
                                    : '';
                                return (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => setTeam1Name(st.name)}
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border cursor-pointer transition-colors ${
                                      isActive
                                        ? 'bg-orange-400/25 border-orange-300 text-orange-100'
                                        : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                                    }`}
                                  >
                                    {st.name}
                                    {membersLabel}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-extrabold uppercase tracking-wider text-purple-300">
                            {fr ? 'Nom Équipe 2' : 'Team 2 Name'}
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              maxLength={24}
                              value={team2Name}
                              onChange={(e) => setTeam2Name(e.target.value)}
                              className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-slate-950 border border-purple-400/40 text-sm font-bold text-white focus:outline-none focus:border-purple-300"
                            />
                            {onSaveTeamWithMembers && (
                              <button
                                type="button"
                                onClick={() => handleSaveHostDraftTeam('team2')}
                                disabled={!team2Name.trim()}
                                className="min-h-[40px] px-2.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 disabled:opacity-40 border border-purple-400/45 text-purple-200 text-xs font-extrabold shrink-0 cursor-pointer"
                              >
                                {fr ? 'Sauver' : 'Save'}
                              </button>
                            )}
                          </div>
                          {savedTeamNames.length > 0 && (
                            <div className="flex items-center gap-1 flex-wrap pt-0.5">
                              {savedTeamNames.slice(0, 6).map((st) => {
                                const isActive =
                                  team2Name.trim().toLowerCase() === st.name.trim().toLowerCase();
                                const membersLabel =
                                  st.memberNames.length > 0
                                    ? ` (${st.memberNames.join(' & ')})`
                                    : '';
                                return (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => setTeam2Name(st.name)}
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border cursor-pointer transition-colors ${
                                      isActive
                                        ? 'bg-purple-400/25 border-purple-300 text-purple-100'
                                        : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                                    }`}
                                  >
                                    {st.name}
                                    {membersLabel}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Optional Persistent Tournament / Group Name */}
                      <div className="space-y-1.5 rounded-xl bg-slate-950/70 border border-amber-400/25 p-3">
                        <label className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                          <Trophy className="w-3.5 h-3.5" />
                          {fr
                            ? 'Nom du Tournoi / Groupe (Optionnel)'
                            : 'Tournament / Group Name (Optional)'}
                        </label>
                        <input
                          type="text"
                          maxLength={32}
                          value={tournamentName}
                          onChange={(e) => setTournamentName(e.target.value)}
                          placeholder={fr ? 'ex. Rimouski 2026' : 'e.g. Rimouski 2026'}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-slate-900 border border-white/15 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                        />
                        <p className="text-[11px] text-slate-400 leading-snug">
                          {fr
                            ? 'Réutilisez le même nom de tournoi des semaines plus tard pour cumuler toutes vos parties dans un même classement partagé.'
                            : 'Reuse the same tournament name weeks later to accumulate every match into one shared leaderboard.'}
                        </p>
                        {recentTournaments.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap pt-1">
                            <span className="text-[10px] font-bold text-slate-400">
                              {fr ? 'Récents :' : 'Recent:'}
                            </span>
                            {recentTournaments.slice(0, 4).map((rt) => (
                              <button
                                key={rt.tournamentId}
                                type="button"
                                onClick={() => setTournamentName(rt.name)}
                                className={`text-[11px] font-bold px-2 py-1 rounded-lg border cursor-pointer transition-colors ${
                                  slugifyTournamentName(tournamentName) === rt.tournamentId
                                    ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                                }`}
                              >
                                {rt.name}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Live 4-Seat Lineup Preview before creating the room */}
                      {(() => {
                        const previewPrefs = buildInitialBotPreferencesForRoom(
                          playerName.trim() || (fr ? 'Hôte' : 'Host'),
                          team1Name.trim() || 'Team 1',
                          team2Name.trim() || 'Team 2'
                        );
                        const t1Partner = previewPrefs[2];
                        const t2P1 = previewPrefs[1];
                        const t2P2 = previewPrefs[3];
                        const expectedFriends = [t1Partner, t2P1, t2P2].filter(
                          (p): p is InitialBotSeatPreference => Boolean(p?.expectedHuman)
                        );
                        return (
                          <div className="rounded-xl bg-slate-950/75 border border-white/12 p-3 space-y-2">
                            <div className="text-[11px] font-extrabold text-slate-200">
                              {fr ? 'Aperçu des 4 places de la table :' : 'Table Lineup Preview:'}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              <div className="rounded-lg bg-orange-950/25 border border-orange-400/30 px-2.5 py-2">
                                <div className="font-extrabold text-orange-300 truncate">
                                  {team1Name.trim() || 'Team 1'}
                                </div>
                                <div className="text-[11px] text-slate-200 mt-0.5 truncate">
                                  {playerName.trim() || (fr ? 'Vous' : 'You')} ({fr ? 'Hôte' : 'Host'}) &{' '}
                                  {t1Partner ? (
                                    <span className={t1Partner.expectedHuman ? 'text-amber-200 font-bold' : ''}>
                                      {t1Partner.name}
                                      {t1Partner.expectedHuman ? (fr ? ' (Ami)' : ' (Friend)') : ' (AI)'}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">{fr ? 'Place ouverte' : 'Open seat'}</span>
                                  )}
                                </div>
                              </div>
                              <div className="rounded-lg bg-purple-950/25 border border-purple-400/30 px-2.5 py-2">
                                <div className="font-extrabold text-purple-300 truncate">
                                  {t2P1 && t2P2 && !t2P1.expectedHuman && !t2P2.expectedHuman
                                    ? resolveBotPairTeamName(t2P1.name, t2P2.name)
                                    : team2Name.trim() || 'Team 2'}
                                </div>
                                <div className="text-[11px] text-slate-200 mt-0.5 truncate">
                                  {t2P1 ? (
                                    <span className={t2P1.expectedHuman ? 'text-amber-200 font-bold' : ''}>
                                      {t2P1.name}
                                      {t2P1.expectedHuman ? (fr ? ' (Ami)' : ' (Friend)') : ' (AI)'}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">{fr ? 'Place ouverte' : 'Open'}</span>
                                  )}
                                  {' & '}
                                  {t2P2 ? (
                                    <span className={t2P2.expectedHuman ? 'text-amber-200 font-bold' : ''}>
                                      {t2P2.name}
                                      {t2P2.expectedHuman ? (fr ? ' (Ami)' : ' (Friend)') : ' (AI)'}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">{fr ? 'Place ouverte' : 'Open'}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                            {expectedFriends.length > 0 && (
                              <p className="text-[11px] text-emerald-200/90 leading-snug">
                                {fr
                                  ? `Places réservées pour ${expectedFriends.map((f) => f.name).join(', ')} — ils toucheront leur nom en 1 clic en rejoignant avec le code (ou leur lien personnel).`
                                  : `Reserved seats ready for ${expectedFriends.map((f) => f.name).join(', ')} — they tap their name in 1 click when joining (or open their personal invite link).`}
                              </p>
                            )}
                          </div>
                        );
                      })()}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleCreateRoom}
                        className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                      >
                        <Users className="w-4 h-4" />
                        <span>
                          {busy
                            ? fr
                              ? 'Création de la table...'
                              : 'Creating Table...'
                            : fr
                              ? 'Créer la Table & Obtenir le Code'
                              : 'Create Table & Get Room Code'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                          {fr ? 'Code de Table (4 caractères)' : 'Room Code (4 characters)'}
                        </label>
                        <input
                          type="text"
                          maxLength={6}
                          value={joinCode}
                          onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                          placeholder="K7M4"
                          autoCapitalize="characters"
                          autoCorrect="off"
                          className="w-full min-h-[52px] px-4 rounded-xl bg-slate-950 border-2 border-sky-400/50 text-center font-mono-num text-2xl font-black tracking-[0.25em] text-amber-300 uppercase focus:outline-none focus:border-sky-300"
                        />
                      </div>

                      {/* Live 1-Tap Seat Picker ("Who are you at this table?") */}
                      {joinPreviewLoading && (
                        <div className="rounded-xl bg-slate-950/75 border border-white/10 p-3 text-xs text-slate-300 flex items-center justify-center gap-2">
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-300" />
                          <span>{fr ? 'Recherche de la table...' : 'Looking up table roster...'}</span>
                        </div>
                      )}

                      {joinPreviewError && !joinPreviewLoading && (
                        <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3 py-2 text-xs font-bold text-rose-200">
                          {joinPreviewError}
                        </div>
                      )}

                      {joinPreviewRoom && !joinPreviewLoading && (
                        <div className="rounded-2xl bg-slate-950/85 border border-emerald-400/45 p-3.5 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-emerald-300">
                                {joinPreviewRoom.team1Name} vs {joinPreviewRoom.team2Name}
                              </div>
                              {joinPreviewRoom.tournamentName && (
                                <div className="text-[11px] text-amber-200 font-bold mt-0.5 truncate">
                                  {joinPreviewRoom.tournamentName}
                                </div>
                              )}
                            </div>
                            <span className="font-mono-num text-xs font-black text-amber-300 shrink-0">
                              {joinPreviewRoom.roomCode}
                            </span>
                          </div>

                          {joinPreviewRoom.status === 'LOBBY' ? (
                            <div className="space-y-2">
                              <div className="text-xs font-bold text-slate-200">
                                {fr
                                  ? 'Qui êtes-vous à cette table ? Touchez votre nom :'
                                  : 'Who are you at this table? Tap your name to sit down:'}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {([0, 2, 1, 3] as const).map((sIdx) => {
                                  const seat: MultiplayerSeat | undefined = joinPreviewRoom.seats[sIdx];
                                  if (!seat) return null;
                                  const teamLabel =
                                    sIdx % 2 === 0
                                      ? joinPreviewRoom.team1Name
                                      : joinPreviewRoom.team2Name;
                                  const isHighlighted =
                                    seat.isBot &&
                                    (initialJoinSeat === sIdx ||
                                      (initialJoinPlayerName &&
                                        seat.expectedPlayerName &&
                                        normalizePlayerNameForMatch(initialJoinPlayerName) ===
                                          normalizePlayerNameForMatch(seat.expectedPlayerName)) ||
                                      (playerName.trim() &&
                                        seat.expectedPlayerName &&
                                        normalizePlayerNameForMatch(playerName) ===
                                          normalizePlayerNameForMatch(seat.expectedPlayerName)));

                                  if (!seat.isBot) {
                                    return (
                                      <div
                                        key={`preview_seat_${sIdx}`}
                                        className="rounded-xl bg-slate-900/70 border border-white/10 px-3 py-2 flex items-center gap-2 opacity-75"
                                      >
                                        <PlayerAvatar
                                          name={seat.name}
                                          gender={seat.gender}
                                          avatarId={seat.avatarId}
                                          teamId={seat.teamId}
                                          size="xs"
                                        />
                                        <div className="min-w-0">
                                          <div className="text-xs font-extrabold text-white truncate">
                                            {seat.name}
                                          </div>
                                          <div className="text-[10px] text-emerald-300 truncate">
                                            {teamLabel} · {fr ? 'Connecté' : 'Connected'}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  }

                                  const isExpected = Boolean(seat.expectedHuman && seat.expectedPlayerName);
                                  const displayTarget = seat.expectedPlayerName || seat.name;

                                  return (
                                    <button
                                      key={`preview_seat_${sIdx}`}
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleJoinRoom(joinPreviewRoom.roomCode, {
                                          seatIndex: sIdx,
                                          expectedName: isExpected ? seat.expectedPlayerName : undefined,
                                          expectedGender: seat.gender,
                                          expectedAvatarId: seat.avatarId,
                                          useExpectedIdentity: isExpected,
                                        })
                                      }
                                      className={`rounded-xl border-2 px-3 py-2.5 flex items-center gap-2.5 text-left transition-all cursor-pointer disabled:opacity-50 ${
                                        isHighlighted
                                          ? 'bg-emerald-400/20 border-emerald-400 shadow-lg shadow-emerald-950/60'
                                          : isExpected
                                            ? 'bg-amber-400/12 hover:bg-amber-400/20 border-amber-400/55'
                                            : 'bg-slate-900/90 hover:bg-slate-800 border-white/15'
                                      }`}
                                    >
                                      <PlayerAvatar
                                        name={displayTarget}
                                        gender={seat.gender}
                                        avatarId={seat.avatarId}
                                        teamId={seat.teamId}
                                        size="xs"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <div className="text-xs font-extrabold text-white truncate">
                                          {isExpected
                                            ? fr
                                              ? `Je suis ${displayTarget}`
                                              : `I'm ${displayTarget}`
                                            : fr
                                              ? `Prendre cette place`
                                              : `Take open seat`}
                                        </div>
                                        <div className="text-[10px] text-slate-300 truncate">
                                          {teamLabel}
                                          {isExpected
                                            ? fr
                                              ? ' · Place réservée'
                                              : ' · Reserved for you'
                                            : ` · ${fr ? 'Remplacer' : 'Replace'} ${seat.name}`}
                                        </div>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ) : joinPreviewRoom.status === 'PAUSED' ? (
                            <div className="space-y-2.5">
                              {joinPreviewRoom.hostUid === viewerUid ? (
                                <>
                                  <div className="text-xs text-emerald-200 font-bold">
                                    {fr
                                      ? 'Vous êtes l’hôte de cette partie en pause. Reprenez la table pour reconnecter tous les joueurs.'
                                      : 'You are the host of this paused match. Resume the table so everyone can rejoin together.'}
                                  </div>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleHostResumeRoom(joinPreviewRoom)}
                                    className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <Play className="w-4 h-4 fill-current" />
                                    <span>
                                      {fr
                                        ? `Reprendre la table ${joinPreviewRoom.roomCode}`
                                        : `Resume Table ${joinPreviewRoom.roomCode}`}
                                    </span>
                                  </button>
                                </>
                              ) : (
                                <div className="text-xs text-amber-200 font-bold leading-relaxed">
                                  {fr
                                    ? `Cette table est mise en pause par l’hôte (${joinPreviewRoom.seats[0]?.name || 'Hôte'}). Demandez-lui d’appuyer sur Reprendre, puis appuyez sur Rejoindre.`
                                    : `This table is paused by the host (${joinPreviewRoom.seats[0]?.name || 'Host'}). Ask them to tap Resume first, then tap Rejoin below.`}
                                </div>
                              )}
                            </div>
                          ) : joinPreviewRoom.status === 'PLAYING' ? (
                            <div className="space-y-2.5">
                              {joinPreviewRoom.hostUid === viewerUid ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleHostResumeRoom(joinPreviewRoom)}
                                  className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                  <Play className="w-4 h-4 fill-current" />
                                  <span>
                                    {fr
                                      ? `Reconnecter comme hôte (${joinPreviewRoom.seats[0]?.name || 'Hôte'})`
                                      : `Rejoin as Host (${joinPreviewRoom.seats[0]?.name || 'Host'})`}
                                  </span>
                                </button>
                              ) : (
                                <>
                                  <div className="text-xs font-bold text-emerald-200">
                                    {fr
                                      ? 'Partie en cours — touchez votre nom pour vous reconnecter à votre siège :'
                                      : 'Match in progress — tap your name to force-rejoin your seat:'}
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {joinPreviewRoom.seats
                                      .filter((seat) => !seat.isBot && seat.uid !== joinPreviewRoom.hostUid)
                                      .map((seat) => {
                                        const teamLabel =
                                          seat.seatIndex % 2 === 0
                                            ? joinPreviewRoom.team1Name
                                            : joinPreviewRoom.team2Name;
                                        const isMyExistingUid = Boolean(viewerUid && seat.uid === viewerUid);
                                        return (
                                          <button
                                            key={`rejoin_seat_${seat.seatIndex}`}
                                            type="button"
                                            disabled={busy}
                                            onClick={() =>
                                              void handleJoinRoom(joinPreviewRoom.roomCode, {
                                                seatIndex: seat.seatIndex,
                                                expectedName: seat.name,
                                                expectedGender: seat.gender,
                                                expectedAvatarId: seat.avatarId,
                                                useExpectedIdentity: true,
                                              })
                                            }
                                            className={`rounded-xl border-2 px-3 py-2.5 flex items-center gap-2.5 text-left transition-all cursor-pointer disabled:opacity-50 ${
                                              isMyExistingUid
                                                ? 'bg-emerald-400/20 border-emerald-400 shadow-lg shadow-emerald-950/60'
                                                : 'bg-sky-400/15 hover:bg-sky-400/25 border-sky-400/55'
                                            }`}
                                          >
                                            <PlayerAvatar
                                              name={seat.name}
                                              gender={seat.gender}
                                              avatarId={seat.avatarId}
                                              teamId={seat.teamId}
                                              size="xs"
                                            />
                                            <div className="min-w-0 flex-1">
                                              <div className="text-xs font-extrabold text-white truncate">
                                                {fr ? `Rejoindre : ${seat.name}` : `Rejoin as ${seat.name}`}
                                              </div>
                                              <div className="text-[10px] text-emerald-200 truncate">
                                                {teamLabel}
                                                {isMyExistingUid
                                                  ? fr
                                                    ? ' · Votre siège'
                                                    : ' · Your seat'
                                                  : ''}
                                              </div>
                                            </div>
                                          </button>
                                        );
                                      })}
                                  </div>
                                </>
                              )}
                            </div>
                          ) : (
                            <div className="text-xs text-amber-200 font-bold">
                              {fr
                                ? 'Cette partie est déjà terminée.'
                                : 'This match has already finished.'}
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={busy || joinCode.length < 4}
                        onClick={() => void handleJoinRoom()}
                        className="w-full min-h-[46px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                      >
                        <Wifi className="w-4 h-4" />
                        <span>
                          {busy
                            ? fr
                              ? 'Connexion à la table...'
                              : 'Joining Table...'
                            : fr
                              ? 'Rejoindre avec mon nom ci-dessus'
                              : 'Join Table with My Name Above'}
                        </span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
