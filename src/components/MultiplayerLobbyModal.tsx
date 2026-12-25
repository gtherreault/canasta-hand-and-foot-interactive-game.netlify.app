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
  Share2,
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
  MultiplayerRoomDoc,
  RecentTournamentEntry,
  cancelMultiplayerRoom,
  createMultiplayerRoom,
  getRoomTimestampMs,
  isRoomReactivatedForGuest,
  isValidRoomCodeClient,
  joinMultiplayerRoom,
  leaveMultiplayerRoom,
  loadRecentTournaments,
  normalizeRoomCode,
  resumeMultiplayerRoom,
  slugifyTournamentName,
  startMultiplayerMatch,
  subscribeToMyInProgressRooms,
  switchRoomSeat,
  updateRoomLobbySettings,
} from '../data/multiplayer';
import { PlayerAvatar } from './PlayerAvatar';

interface MultiplayerLobbyModalProps {
  open: boolean;
  lang: Language;
  defaultPlayerName: string;
  defaultGender: PlayerGender;
  defaultAvatarId: string;
  savedHumanPlayers?: readonly SavedCustomPlayer[];
  defaultTeam1Name: string;
  defaultTeam2Name: string;
  initialJoinCode?: string;
  activeRoom: MultiplayerRoomDoc | null;
  activeSession: ActiveMultiplayerSession | null;
  onSessionChange: (session: ActiveMultiplayerSession | null, room?: MultiplayerRoomDoc | null) => void;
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
  defaultTeam1Name,
  defaultTeam2Name,
  initialJoinCode,
  activeRoom,
  activeSession,
  onSessionChange,
  onOpenTournamentStandings,
  onClose,
}) => {
  const fr = lang === 'fr';
  const humanProfiles = savedHumanPlayers.filter((p) => p.isHumanProfile);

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
  const [anonAuthBlocked, setAnonAuthBlocked] = useState(false);
  const [copiedKind, setCopiedKind] = useState<'code' | 'link' | 'share' | null>(null);
  const [sharedRoomCode, setSharedRoomCode] = useState<string | null>(null);
  const [recentTournaments, setRecentTournaments] = useState<RecentTournamentEntry[]>([]);
  const [inProgressRooms, setInProgressRooms] = useState<MultiplayerRoomDoc[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [viewerUid, setViewerUid] = useState<string>('');
  const userPickedTabRef = useRef(false);

  // Sync player identity & setup defaults every time the modal opens
  useEffect(() => {
    if (!open) return;
    userPickedTabRef.current = false;
    const identity = resolveInitialPlayerIdentity(
      defaultPlayerName,
      defaultGender,
      defaultAvatarId,
      humanProfiles
    );
    setPlayerName(identity.name);
    setGender(identity.gender);
    setSelectedAvatarId(identity.avatarId);
    setTeam1Name((prev) => (prev.trim() ? prev : defaultTeam1Name || 'Team 1'));
    setTeam2Name((prev) => (prev.trim() ? prev : defaultTeam2Name || 'Team 2'));
    setRecentTournaments(loadRecentTournaments());
    setConfirmCancelCode(null);
    setErrorMsg(null);
    setAnonAuthBlocked(false);
    if (initialJoinCode) {
      setTab('join');
      setJoinCode(normalizeRoomCode(initialJoinCode));
    }
  }, [
    open,
    defaultPlayerName,
    defaultGender,
    defaultAvatarId,
    defaultTeam1Name,
    defaultTeam2Name,
    initialJoinCode,
    savedHumanPlayers,
  ]);

  // Live subscription to this player's in-progress multiplayer rooms while modal is open (and not inside an active lobby)
  useEffect(() => {
    if (!open || activeRoom) return;
    setRoomsLoading(true);
    const unsub = subscribeToMyInProgressRooms(
      (rooms, uid) => {
        setInProgressRooms(rooms);
        setViewerUid(uid);
        setRoomsLoading(false);
        if (!initialJoinCode && !userPickedTabRef.current && rooms.length > 0) {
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
  }, [open, activeRoom, initialJoinCode]);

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
    } else {
      setErrorMsg(
        fr
          ? 'Connexion impossible pour le moment. Vérifiez votre réseau et réessayez.'
          : 'Could not connect right now. Check your connection and try again.'
      );
    }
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
      const { room, session } = await createMultiplayerRoom({
        hostName: cleanName,
        hostGender: gender,
        hostAvatarId: selectedAvatarId,
        team1Name: team1Name.trim() || 'Team 1',
        team2Name: team2Name.trim() || 'Team 2',
        tournamentName: tournamentName.trim(),
        lang,
      });
      onSessionChange(session, room);
    } catch (err) {
      handleFriendlyError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (codeOverride?: string) => {
    const cleanName = playerName.trim().slice(0, 18);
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
        gender,
        avatarId: selectedAvatarId,
        lang,
      });
      onSessionChange(session, room);
    } catch (err) {
      handleFriendlyError(err);
    } finally {
      setBusy(false);
      setBusyRoomCode(null);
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
    const mySeat = room.seats.find((s) => !s.isBot && s.uid === viewerUid);
    const effectiveName = (playerName.trim() || mySeat?.name || 'Player').slice(0, 18);
    setBusy(true);
    setBusyRoomCode(room.roomCode);
    setErrorMsg(null);
    try {
      const { room: joined, session } = await joinMultiplayerRoom({
        roomCode: room.roomCode,
        playerName: effectiveName,
        gender: mySeat?.gender ?? gender,
        avatarId: mySeat?.avatarId ?? selectedAvatarId,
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

  const handleStartMatch = async () => {
    if (!activeRoom || !isHost) return;
    setBusy(true);
    setErrorMsg(null);
    try {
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
                  <>
                    <Bot className="w-3 h-3 text-slate-400" />
                    <span>{fr ? 'Place ouverte (Bot IA)' : 'Open Seat (AI Bot)'}</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-3 h-3 text-emerald-300" />
                    <span>
                      {isHostSeat
                        ? fr
                          ? 'Hôte · Humain'
                          : 'Host · Human'
                        : fr
                          ? 'Joueur connecté'
                          : 'Joined Player'}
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

        {seat.isBot && isHost && (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
            <span className="text-[10px] font-bold text-slate-400">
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
        <div className="rounded-xl bg-slate-900/80 border border-white/10 p-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-extrabold text-orange-300 leading-tight break-words">
              {room.team1Name}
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
              {room.team2Name}
            </div>
            {hasStarted && (
              <div className="font-mono-num text-sm font-black text-white mt-0.5">
                {t2Score.toLocaleString()}
              </div>
            )}
          </div>
        </div>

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

              {/* Side-by-Side 2 Teams / 4 Seats */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Team 1 (Warm Orange) */}
                <div className="rounded-2xl border border-orange-400/40 bg-orange-950/20 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wide text-orange-300 truncate">
                      {activeRoom.team1Name}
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
                      {activeRoom.team2Name}
                    </span>
                    <span className="text-[10px] font-bold text-purple-200/70">
                      {fr ? 'Équipe 2' : 'Team 2'}
                    </span>
                  </div>
                  {renderSeatCard(1, 'purple')}
                  {renderSeatCard(3, 'purple')}
                </div>
              </div>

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
                  {inProgressRooms.length > 0 && (
                    <span
                      className={`text-[10px] font-black px-1.5 py-0.5 rounded-md leading-none ${
                        tab === 'inProgress'
                          ? 'bg-slate-950 text-amber-300'
                          : 'bg-amber-400/25 text-amber-200'
                      }`}
                    >
                      {inProgressRooms.length}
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

                  {roomsLoading ? (
                    <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-8 flex items-center justify-center gap-2 text-xs font-bold text-slate-300">
                      <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                      <span>
                        {fr
                          ? 'Chargement de vos parties en cours...'
                          : 'Loading your games in progress...'}
                      </span>
                    </div>
                  ) : inProgressRooms.length === 0 ? (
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
                      {inProgressRooms.map((room) => renderInProgressCard(room))}
                    </div>
                  )}
                </div>
              ) : (
                <>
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
                        <div className="space-y-1">
                          <label className="text-[11px] font-extrabold uppercase tracking-wider text-orange-300">
                            {fr ? 'Nom Équipe 1' : 'Team 1 Name'}
                          </label>
                          <input
                            type="text"
                            maxLength={24}
                            value={team1Name}
                            onChange={(e) => setTeam1Name(e.target.value)}
                            className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-orange-400/40 text-sm font-bold text-white focus:outline-none focus:border-orange-300"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-extrabold uppercase tracking-wider text-purple-300">
                            {fr ? 'Nom Équipe 2' : 'Team 2 Name'}
                          </label>
                          <input
                            type="text"
                            maxLength={24}
                            value={team2Name}
                            onChange={(e) => setTeam2Name(e.target.value)}
                            className="w-full min-h-[40px] px-3 rounded-xl bg-slate-950 border border-purple-400/40 text-sm font-bold text-white focus:outline-none focus:border-purple-300"
                          />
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
                      <button
                        type="button"
                        disabled={busy || joinCode.length < 4}
                        onClick={() => handleJoinRoom()}
                        className="w-full min-h-[46px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                      >
                        <Wifi className="w-4 h-4" />
                        <span>
                          {busy
                            ? fr
                              ? 'Connexion à la table...'
                              : 'Joining Table...'
                            : fr
                              ? 'Rejoindre la Table'
                              : 'Join Table'}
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
