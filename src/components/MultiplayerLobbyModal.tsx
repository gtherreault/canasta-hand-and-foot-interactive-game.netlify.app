import React, { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Link2,
  LogOut,
  Play,
  RefreshCw,
  Trophy,
  UserCheck,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { BotSkillLevel, Language, PlayerGender } from '../types/canasta';
import {
  ActiveMultiplayerSession,
  AnonymousAuthDisabledError,
  MultiplayerRoomDoc,
  RecentTournamentEntry,
  createMultiplayerRoom,
  isValidRoomCodeClient,
  joinMultiplayerRoom,
  leaveMultiplayerRoom,
  loadActiveMultiplayerSession,
  loadRecentTournaments,
  normalizeRoomCode,
  slugifyTournamentName,
  startMultiplayerMatch,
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

export const MultiplayerLobbyModal: React.FC<MultiplayerLobbyModalProps> = ({
  open,
  lang,
  defaultPlayerName,
  defaultGender,
  defaultAvatarId,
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
  const [tab, setTab] = useState<'host' | 'join'>(initialJoinCode ? 'join' : 'host');
  const [playerName, setPlayerName] = useState(defaultPlayerName || 'Player');
  const [gender, setGender] = useState<PlayerGender>(defaultGender);
  const [team1Name, setTeam1Name] = useState(defaultTeam1Name || 'Team 1');
  const [team2Name, setTeam2Name] = useState(defaultTeam2Name || 'Team 2');
  const [tournamentName, setTournamentName] = useState('');
  const [joinCode, setJoinCode] = useState(initialJoinCode ? normalizeRoomCode(initialJoinCode) : '');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [anonAuthBlocked, setAnonAuthBlocked] = useState(false);
  const [copiedKind, setCopiedKind] = useState<'code' | 'link' | null>(null);
  const [recentTournaments, setRecentTournaments] = useState<RecentTournamentEntry[]>([]);
  const [savedSession, setSavedSession] = useState<ActiveMultiplayerSession | null>(null);

  useEffect(() => {
    if (!open) return;
    setPlayerName((prev) => (prev.trim() ? prev : defaultPlayerName || 'Player'));
    setGender(defaultGender);
    setTeam1Name((prev) => (prev.trim() ? prev : defaultTeam1Name || 'Team 1'));
    setTeam2Name((prev) => (prev.trim() ? prev : defaultTeam2Name || 'Team 2'));
    setRecentTournaments(loadRecentTournaments());
    setSavedSession(loadActiveMultiplayerSession());
    setErrorMsg(null);
    setAnonAuthBlocked(false);
    if (initialJoinCode) {
      setTab('join');
      setJoinCode(normalizeRoomCode(initialJoinCode));
    }
  }, [open, defaultPlayerName, defaultGender, defaultTeam1Name, defaultTeam2Name, initialJoinCode]);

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
        hostAvatarId: defaultAvatarId,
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
    setErrorMsg(null);
    setAnonAuthBlocked(false);
    try {
      const { room, session } = await joinMultiplayerRoom({
        roomCode: code,
        playerName: cleanName,
        gender,
        avatarId: defaultAvatarId,
        lang,
      });
      onSessionChange(session, room);
    } catch (err) {
      handleFriendlyError(err);
    } finally {
      setBusy(false);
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
        avatarId: defaultAvatarId,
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
      setSavedSession(null);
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
              <h2 className="text-base font-extrabold text-white truncate">
                {fr ? 'Jouer avec Amis (2 à 4 Joueurs)' : 'Play with Friends (2–4 Players)'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {fr
                  ? 'Juste un nom et un code de table — fonctionne sur iPhone, iPad et ordinateur.'
                  : 'Just a name and room code — works across iPhones, iPads, and desktops.'}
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
                    onClick={() => handleCopy('code')}
                    className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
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
                    className="min-h-[36px] px-3 rounded-xl bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-400/40 text-xs font-extrabold text-emerald-200 flex items-center gap-1.5 cursor-pointer"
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
                          : 'Invite Link Copied!'
                        : fr
                          ? 'Copier Lien d’Invitation'
                          : 'Copy Invite Link'}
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
            /* Host or Join Setup Screen */
            <div className="space-y-4">
              {/* Reconnect Banner if previous active session exists */}
              {savedSession && (
                <div className="rounded-xl bg-amber-400/15 border border-amber-400/45 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-amber-200">
                      {fr
                        ? `Table active détectée : ${savedSession.roomCode}`
                        : `Active Table Found: ${savedSession.roomCode}`}
                    </div>
                    <div className="text-[11px] text-amber-100/80 truncate">
                      {fr ? 'Reconnectez-vous à votre siège' : 'Reconnect to your seat'} ({savedSession.playerName})
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleJoinRoom(savedSession.roomCode)}
                    className="min-h-[36px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer shrink-0"
                  >
                    {fr ? 'Rejoindre' : 'Reconnect'}
                  </button>
                </div>
              )}

              {/* Host vs Join Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setTab('host');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    tab === 'host'
                      ? 'bg-emerald-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  {fr ? 'Créer une Table' : 'Host Table'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('join');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    tab === 'join'
                      ? 'bg-sky-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Wifi className="w-4 h-4" />
                  {fr ? 'Rejoindre par Code' : 'Join by Code'}
                </button>
              </div>

              {/* Player Name + Gender */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                  {fr ? 'Votre Nom' : 'Your Name'}
                </label>
                <div className="flex items-center gap-2">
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
