import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Camera,
  Check,
  Cloud,
  Images,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { BotSkillLevel, Language, PlayerGender, SavedCustomPlayer } from '../types/canasta';
import {
  DefaultPlayerProfile,
  SKILL_LEVEL_ORDER,
  getAvatarCardTheme,
  getDefaultAvatarIdForPlayer,
  getDefaultProfileByName,
  getDefaultProfilesForLanguage,
  getPlayerNameColorClass,
  getSavedPhotoForName,
  getSkillBadgeClasses,
  normalizeSkillAvatarId,
} from '../data/players';
import { COPY } from '../i18n/translations';
import { PlayerAvatar } from './PlayerAvatar';
import { AvatarGalleryPicker } from './AvatarGalleryPicker';
import { loadHumanStandingsStore } from '../data/botLeague';
import { computeHumanStarRank } from '../data/humanRanking';
import { HumanStarRankBadge } from './HumanStarRankBadge';

interface AvatarPhotosModalProps {
  open: boolean;
  lang: Language;
  humanName: string;
  humanGender: PlayerGender;
  customPlayers: SavedCustomPlayer[];
  savedPlayerPhotos: Record<string, string>;
  onAddCustomPlayer: (
    name: string,
    gender: PlayerGender,
    defaultAvatarId: string,
    skillLevel: BotSkillLevel,
    isHumanProfile: boolean
  ) => boolean;
  onUpdateCustomPlayer: (
    id: string,
    name: string,
    gender: PlayerGender,
    defaultAvatarId: string,
    skillLevel: BotSkillLevel,
    clearPersonalPhoto?: boolean,
    isHumanProfile?: boolean
  ) => boolean;
  onToggleCustomPlayerHuman?: (id: string) => void;
  onSelectHumanPlayer: (name: string) => void;
  onDeleteCustomPlayer: (id: string) => void;
  onUploadPhoto: (playerName: string, e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetToDefault: (playerName: string) => void;
  onRenameAvatar?: (
    botId: string,
    newName: string
  ) => { ok: boolean; reason?: string };
  cloudUserName?: string | null;
  cloudSyncing?: boolean;
  onSignInCloud?: () => void;
  onSignOutCloud?: () => void;
  onClose: () => void;
}

export const AvatarPhotosModal: React.FC<AvatarPhotosModalProps> = ({
  open,
  lang,
  humanName,
  humanGender,
  customPlayers,
  savedPlayerPhotos,
  onAddCustomPlayer,
  onUpdateCustomPlayer,
  onSelectHumanPlayer,
  onDeleteCustomPlayer,
  onUploadPhoto,
  onResetToDefault,
  onRenameAvatar,
  cloudUserName,
  cloudSyncing,
  onSignInCloud,
  onSignOutCloud,
  onClose,
}) => {
  const defaultProfiles = getDefaultProfilesForLanguage(lang);
  const [newName, setNewName] = useState('');
  const [newGender, setNewGender] = useState<PlayerGender>(
    () => defaultProfiles[0]?.gender ?? 'male'
  );
  const [selectedAvatarUrl, setSelectedAvatarUrl] = useState<string>(
    () => defaultProfiles[0]?.defaultAvatarId ?? '/assets/aistudio/IMG_1188_f59a820d.png'
  );
  const [selectedSkill, setSelectedSkill] = useState<BotSkillLevel>(
    () => defaultProfiles[0]?.skillLevel ?? 'guru'
  );
  const [newIsHuman, setNewIsHuman] = useState<boolean>(true);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [avatarChangedInEdit, setAvatarChangedInEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingBotId, setEditingBotId] = useState<string | null>(null);
  const [editingBotSource, setEditingBotSource] = useState<'preview' | 'card' | null>(null);
  const [botNameDraft, setBotNameDraft] = useState('');
  const [botRenameError, setBotRenameError] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setEditingPlayerId(null);
      setAvatarChangedInEdit(false);
      setConfirmDeleteId(null);
      setGalleryOpen(false);
      setFormError(null);
      setEditingBotId(null);
      setEditingBotSource(null);
      setBotRenameError(null);
    }
  }, [open]);

  if (!open) return null;
  const t = COPY[lang];
  const fr = lang === 'fr';

  const getSkillLabel = (skill: BotSkillLevel) =>
    skill === 'guru'
      ? t.skillGuru
      : skill === 'expert'
        ? t.skillExpert
        : skill === 'intermediate'
          ? t.skillIntermediate
          : t.skillBeginner;

  const trimmedHuman = humanName.trim();
  const isUnsavedCustomHuman =
    trimmedHuman.length > 0 && !getDefaultProfileByName(trimmedHuman, customPlayers);

  const humanCustomPlayers = customPlayers.filter((cp) => cp.isHumanProfile);
  const botCustomPlayers = customPlayers.filter((cp) => !cp.isHumanProfile);
  const mapCustomEntry = (cp: SavedCustomPlayer) => {
    const skill: BotSkillLevel = cp.skillLevel ?? 'intermediate';
    return {
      key: `cp_${cp.id}`,
      id: cp.id,
      name: cp.name,
      gender: cp.gender,
      skillLevel: skill,
      defaultAvatarId: normalizeSkillAvatarId(cp.defaultAvatarId, cp.gender, skill),
      isActivePlayer:
        cp.isHumanProfile === true && trimmedHuman.toLowerCase() === cp.name.toLowerCase(),
      isHumanProfile: Boolean(cp.isHumanProfile),
      isCustom: true,
    };
  };
  const humanCustomEntries = humanCustomPlayers.map(mapCustomEntry);
  const botCustomEntries = botCustomPlayers.map(mapCustomEntry);

  const botEntries = defaultProfiles.map((dp) => ({
    key: `db_${dp.id}`,
    id: dp.id,
    name: dp.name,
    gender: dp.gender,
    skillLevel: dp.skillLevel,
    defaultAvatarId: dp.defaultAvatarId,
  }));

  const humanEntries = [
    ...(isUnsavedCustomHuman
      ? [
          {
            key: `unsaved_${trimmedHuman.toLowerCase()}`,
            id: `unsaved_${trimmedHuman.toLowerCase()}`,
            name: trimmedHuman,
            gender: humanGender,
            skillLevel: 'intermediate' as BotSkillLevel,
            defaultAvatarId: getDefaultAvatarIdForPlayer(trimmedHuman, humanGender, customPlayers),
            isActivePlayer: true,
            isHumanProfile: true,
            isCustom: false,
          },
        ]
      : []),
    ...humanCustomEntries,
  ];

  const selectedAvatarProfile =
    defaultProfiles.find((dp) => dp.defaultAvatarId === selectedAvatarUrl) ?? defaultProfiles[0];

  const editingPlayer = editingPlayerId
    ? customPlayers.find((cp) => cp.id === editingPlayerId) ?? null
    : null;

  const resetFormToCreate = () => {
    setEditingPlayerId(null);
    setAvatarChangedInEdit(false);
    setNewName('');
    setNewGender(defaultProfiles[0]?.gender ?? 'male');
    setSelectedAvatarUrl(defaultProfiles[0]?.defaultAvatarId ?? '/assets/aistudio/IMG_1188_f59a820d.png');
    setSelectedSkill(defaultProfiles[0]?.skillLevel ?? 'guru');
    setNewIsHuman(true);
    setFormError(null);
  };

  const handleStartEdit = (entry: (typeof humanCustomEntries)[number]) => {
    setEditingPlayerId(entry.id);
    setAvatarChangedInEdit(false);
    setConfirmDeleteId(null);
    setNewName(entry.name);
    setNewGender(entry.gender);
    setSelectedAvatarUrl(entry.defaultAvatarId);
    setSelectedSkill(entry.skillLevel);
    setNewIsHuman(entry.isHumanProfile);
    setFormError(null);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => nameInputRef.current?.focus(), 60);
  };

  const handleSelectAvatarFromGallery = (profile: DefaultPlayerProfile) => {
    setSelectedAvatarUrl(profile.defaultAvatarId);
    setSelectedSkill(profile.skillLevel);
    setNewGender(profile.gender);
    if (editingPlayerId) {
      setAvatarChangedInEdit(true);
    }
    setGalleryOpen(false);
    setFormError(null);
    setTimeout(() => nameInputRef.current?.focus(), 40);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned) {
      setFormError(fr ? 'Entrez un nom de joueur.' : 'Please enter a player name.');
      return;
    }

    if (editingPlayerId) {
      const ok = onUpdateCustomPlayer(
        editingPlayerId,
        cleaned,
        newGender,
        selectedAvatarUrl,
        selectedSkill,
        avatarChangedInEdit,
        newIsHuman
      );
      if (!ok) {
        setFormError(
          fr ? 'Ce nom existe déjà dans la liste.' : 'That player name already exists.'
        );
        return;
      }
      resetFormToCreate();
      return;
    }

    const ok = onAddCustomPlayer(cleaned, newGender, selectedAvatarUrl, selectedSkill, newIsHuman);
    if (!ok) {
      setFormError(
        fr ? 'Ce nom existe déjà dans la liste.' : 'That player name already exists.'
      );
      return;
    }
    setFormError(null);
    setNewName('');
  };

  const handleConfirmDelete = (id: string) => {
    if (editingPlayerId === id) {
      resetFormToCreate();
    }
    setConfirmDeleteId(null);
    onDeleteCustomPlayer(id);
  };

  const handleStartBotRename = (
    botId: string,
    currentName: string,
    source: 'preview' | 'card'
  ) => {
    if (!onRenameAvatar) return;
    setEditingBotId(botId);
    setEditingBotSource(source);
    setBotNameDraft(currentName);
    setBotRenameError(null);
  };

  const handleCancelBotRename = () => {
    setEditingBotId(null);
    setEditingBotSource(null);
    setBotRenameError(null);
  };

  const handleSubmitBotRename = (e: React.FormEvent, botId: string) => {
    e.preventDefault();
    if (!onRenameAvatar) return;
    const res = onRenameAvatar(botId, botNameDraft);
    if (!res.ok) {
      if (res.reason === 'empty_name') {
        setBotRenameError(fr ? 'Le nom ne peut pas être vide.' : 'Name cannot be empty.');
      } else if (res.reason === 'duplicate_name') {
        setBotRenameError(
          fr ? 'Ce nom est déjà utilisé.' : 'That name is already used.'
        );
      } else {
        setBotRenameError(fr ? 'Impossible de renommer.' : 'Could not rename avatar.');
      }
      return;
    }
    setEditingBotId(null);
    setEditingBotSource(null);
    setBotRenameError(null);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center px-2.5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-5 sm:pt-[calc(env(safe-area-inset-top)+1.25rem)] sm:pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
        role="dialog"
        aria-modal="true"
        aria-label={t.customPlayersPhotos}
        onClick={onClose}
      >
        <div
          className="w-full max-w-2xl max-h-full rounded-2xl bg-slate-900 border border-emerald-400/35 shadow-2xl flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 bg-slate-950/60">
            <div>
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <Camera className="w-4 h-4 text-amber-300" />
                {t.customPlayersPhotos}
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {fr
                  ? 'Créez, modifiez ou supprimez vos joueurs humains en choisissant parmi vos 16 avatars ou une photo personnelle.'
                  : 'Create, modify, or delete human players using your 16 custom avatars or a personal uploaded photo.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              aria-label={t.closeLabel}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div ref={scrollContainerRef} className="p-3 sm:p-4 overflow-y-auto space-y-5">
            {/* Compact Cloud Persistence Bar */}
            {(onSignInCloud || onSignOutCloud) && (
              <div
                className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 flex-wrap ${
                  cloudUserName
                    ? 'bg-emerald-950/35 border-emerald-400/35'
                    : 'bg-sky-950/35 border-sky-400/35'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Cloud
                    className={`w-4 h-4 shrink-0 ${
                      cloudUserName ? 'text-emerald-300' : 'text-sky-300'
                    }`}
                  />
                  <span className="text-[11px] font-semibold text-slate-200 leading-snug">
                    {cloudUserName
                      ? fr
                        ? `Sauvegarde Cloud active (${cloudUserName}) — vos joueurs humains restent enregistrés entre les mises à jour.`
                        : `Cloud Save active (${cloudUserName}) — Human players stay saved across app updates until deleted.`
                      : fr
                        ? 'Connectez-vous avec Google pour conserver vos joueurs humains entre les mises à jour et appareils.'
                        : 'Sign in with Google to keep your Human players saved across app updates and devices.'}
                  </span>
                </div>
                {cloudUserName ? (
                  onSignOutCloud && (
                    <button
                      type="button"
                      onClick={onSignOutCloud}
                      className="min-h-[30px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <LogOut className="w-3 h-3" />
                      {fr ? 'Déconnexion' : 'Sign Out'}
                    </button>
                  )
                ) : (
                  onSignInCloud && (
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={onSignInCloud}
                      className="min-h-[30px] px-3 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60"
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      {cloudSyncing
                        ? fr
                          ? 'Sync...'
                          : 'Syncing...'
                        : fr
                          ? 'Sauvegarde Cloud'
                          : 'Sign in to Save'}
                    </button>
                  )
                )}
              </div>
            )}

            {/* Create or Modify Human Player Form */}
            <form
              onSubmit={handleFormSubmit}
              className={`rounded-xl p-3.5 space-y-3 border transition-colors ${
                editingPlayer
                  ? 'bg-amber-950/25 border-amber-400/60 ring-1 ring-amber-400/30'
                  : 'bg-slate-950/80 border-emerald-400/30'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`text-xs font-extrabold flex items-center gap-1.5 ${
                    editingPlayer
                      ? 'text-amber-300'
                      : newIsHuman
                        ? 'text-emerald-300'
                        : 'text-purple-300'
                  }`}
                >
                  {editingPlayer ? (
                    <>
                      <Pencil className="w-3.5 h-3.5" />
                      {fr
                        ? `Modifier le joueur : ${editingPlayer.name}`
                        : `Modify Player: ${editingPlayer.name}`}
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      {newIsHuman
                        ? fr
                          ? 'Créer un joueur Humain'
                          : 'Create Human Player'
                        : fr
                          ? 'Créer un Bot IA personnalisé'
                          : 'Create Custom AI Bot'}
                    </>
                  )}
                </span>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {/* Human vs AI Bot Type Toggle */}
                  <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-900 border border-white/10 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setNewIsHuman(true)}
                      className={`px-2 py-0.5 rounded-md cursor-pointer inline-flex items-center gap-1 ${
                        newIsHuman
                          ? 'bg-emerald-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <User className="w-3 h-3" />
                      {fr ? 'Humain' : 'Human'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewIsHuman(false)}
                      className={`px-2 py-0.5 rounded-md cursor-pointer inline-flex items-center gap-1 ${
                        !newIsHuman
                          ? 'bg-purple-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Bot className="w-3 h-3" />
                      {fr ? 'Bot IA' : 'AI Bot'}
                    </button>
                  </div>

                  {/* Gender toggle */}
                  <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-900 border border-white/10 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setNewGender('male')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${
                        newGender === 'male'
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t.male}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewGender('female')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${
                        newGender === 'female'
                          ? 'bg-pink-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t.female}
                    </button>
                  </div>

                  {editingPlayer && (
                    <button
                      type="button"
                      onClick={resetFormToCreate}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      {fr ? 'Annuler' : 'Cancel'}
                    </button>
                  )}
                </div>
              </div>

              {!newIsHuman && (
                <div className="flex items-center justify-between gap-2 flex-wrap rounded-lg bg-purple-950/35 border border-purple-400/30 px-2.5 py-1.5">
                  <span className="text-[11px] font-bold text-purple-200">
                    {fr ? 'Niveau du Bot IA :' : 'AI Bot Skill Level:'}
                  </span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {SKILL_LEVEL_ORDER.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setSelectedSkill(lvl)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border cursor-pointer transition-colors ${
                          selectedSkill === lvl
                            ? 'bg-purple-400 text-slate-950 border-purple-300'
                            : 'bg-slate-900 text-slate-300 border-white/10 hover:text-white'
                        }`}
                      >
                        {getSkillLabel(lvl)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Step 1: Large Avatar Selection Preview + Open Full Gallery Button */}
              {(() => {
                const previewTheme = getAvatarCardTheme(
                  selectedAvatarProfile?.skillLevel ?? selectedSkill,
                  selectedAvatarProfile?.gender ?? newGender
                );
                const previewNameColor = getPlayerNameColorClass(
                  selectedAvatarProfile?.gender ?? newGender,
                  false
                );
                return (
                  <div
                    className={`rounded-xl border p-3 flex flex-col sm:flex-row items-center gap-3 ${previewTheme.cardSurface}`}
                  >
                    <button
                      type="button"
                      onClick={() => setGalleryOpen(true)}
                      className={`group relative w-24 h-24 aspect-square rounded-2xl p-1 bg-slate-950 border-2 shrink-0 cursor-pointer shadow-md transition-all ${previewTheme.imageFrame}`}
                      aria-label={fr ? 'Ouvrir la galerie des avatars' : 'Open full avatar gallery'}
                    >
                      <img
                        src={selectedAvatarUrl}
                        alt={selectedAvatarProfile?.name || 'Selected avatar'}
                        className="w-full h-full object-contain rounded-xl group-hover:scale-105 transition-transform"
                      />
                    </button>

                    <div className="flex-1 min-w-0 text-center sm:text-left space-y-1">
                      <div className="text-[11px] font-semibold text-slate-300">
                        {fr ? '1. Avatar sélectionné :' : '1. Selected Avatar:'}
                      </div>
                      {selectedAvatarProfile &&
                      editingBotId === selectedAvatarProfile.id &&
                      editingBotSource === 'preview' ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              maxLength={18}
                              value={botNameDraft}
                              autoFocus
                              onChange={(e) => {
                                setBotNameDraft(e.target.value);
                                if (botRenameError) setBotRenameError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.preventDefault();
                                  handleCancelBotRename();
                                } else if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSubmitBotRename(e, selectedAvatarProfile.id);
                                }
                              }}
                              aria-label={
                                fr ? 'Modifier le nom de l’avatar' : 'Edit selected avatar name'
                              }
                              className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-slate-900 border border-amber-400/70 focus:border-emerald-400 focus:outline-none text-xs font-extrabold text-white"
                            />
                            <button
                              type="button"
                              onClick={(e) => handleSubmitBotRename(e, selectedAvatarProfile.id)}
                              aria-label={fr ? 'Enregistrer le nom' : 'Save avatar name'}
                              className="min-w-[30px] min-h-[30px] rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 flex items-center justify-center cursor-pointer shrink-0"
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelBotRename}
                              aria-label={fr ? 'Annuler' : 'Cancel rename'}
                              className="min-w-[30px] min-h-[30px] rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {botRenameError && (
                            <div className="text-[11px] font-semibold text-rose-300" role="alert">
                              {botRenameError}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center justify-center sm:justify-start gap-1.5 flex-wrap">
                          {selectedAvatarProfile && onRenameAvatar ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleStartBotRename(
                                  selectedAvatarProfile.id,
                                  selectedAvatarProfile.name,
                                  'preview'
                                )
                              }
                              aria-label={
                                fr
                                  ? `Renommer ${selectedAvatarProfile.name}`
                                  : `Rename ${selectedAvatarProfile.name}`
                              }
                              title={fr ? 'Cliquez pour modifier le nom' : 'Click to rename avatar'}
                              className="group inline-flex items-center gap-1 rounded-md px-1 -mx-1 hover:bg-white/10 cursor-pointer transition-colors"
                            >
                              <span className={`text-sm font-extrabold truncate ${previewNameColor}`}>
                                {selectedAvatarProfile.name}
                              </span>
                              <Pencil className="w-3 h-3 text-slate-400 group-hover:text-amber-300 shrink-0" />
                            </button>
                          ) : (
                            <span className={`text-sm font-extrabold truncate ${previewNameColor}`}>
                              {selectedAvatarProfile?.name}
                            </span>
                          )}
                          {selectedAvatarProfile && (
                            <>
                              <span
                                className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded border ${getSkillBadgeClasses(
                                  selectedAvatarProfile.skillLevel
                                )}`}
                              >
                                {getSkillLabel(selectedAvatarProfile.skillLevel)}
                              </span>
                              <span
                                className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded border ${previewTheme.sexBadge}`}
                              >
                                {selectedAvatarProfile.gender === 'female'
                                  ? `♀ ${t.female}`
                                  : `♂ ${t.male}`}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-300">
                        {fr
                          ? 'Ouvrez la vue agrandie pour parcourir les 16 avatars, ou cliquez sur un nom pour le modifier.'
                          : 'Open full view to browse all 16 avatars, or click any avatar name to rename it.'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setGalleryOpen(true)}
                      className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-md transition-colors"
                    >
                      <Images className="w-4 h-4" />
                      {editingPlayer
                        ? fr
                          ? 'Changer d’avatar'
                          : 'Change Avatar'
                        : fr
                          ? 'Choisir un avatar'
                          : 'Choose Avatar'}
                    </button>
                  </div>
                );
              })()}

              {/* Step 2: Enter Name & Save */}
              <div className="space-y-1">
                <label
                  htmlFor="human-player-name-input"
                  className="block text-[11px] font-semibold text-slate-400"
                >
                  {editingPlayer
                    ? fr
                      ? '2. Modifier le nom et enregistrer :'
                      : '2. Update name and save changes:'
                    : newIsHuman
                      ? fr
                        ? '2. Entrez le nom du joueur humain et enregistrez :'
                        : '2. Enter human player name and save:'
                      : fr
                        ? '2. Entrez le nom du Bot IA et enregistrez :'
                        : '2. Enter custom AI bot name and save:'}
                </label>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    id="human-player-name-input"
                    ref={nameInputRef}
                    type="text"
                    maxLength={18}
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={t.enterYourName}
                    className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-slate-900 border border-white/15 focus:border-emerald-400 focus:outline-none text-sm font-bold text-white placeholder:text-slate-500"
                  />

                  <button
                    type="submit"
                    className={`min-h-[42px] px-4 rounded-xl text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                      editingPlayer
                        ? 'bg-amber-400 hover:bg-amber-300'
                        : newIsHuman
                          ? 'bg-emerald-400 hover:bg-emerald-300'
                          : 'bg-purple-400 hover:bg-purple-300'
                    }`}
                  >
                    {editingPlayer ? (
                      <>
                        <Save className="w-4 h-4" />
                        {fr ? 'Enregistrer les modifications' : 'Save Changes'}
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        {newIsHuman
                          ? fr
                            ? 'Enregistrer le joueur'
                            : 'Save Human Player'
                          : fr
                            ? 'Enregistrer le Bot IA'
                            : 'Save AI Bot'}
                      </>
                    )}
                  </button>
                </div>
              </div>

              {formError && (
                <div className="text-xs font-semibold text-rose-300" role="alert">
                  {formError}
                </div>
              )}
            </form>

            {/* Human Players Section */}
            <div className="space-y-2.5">
              <div className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" />
                <span>{fr ? 'Joueurs Humains Créés' : 'Created Human Players'}</span>
                <span className="text-[10px] text-slate-400 font-normal">
                  ({humanEntries.length})
                </span>
              </div>

              {humanEntries.length === 0 ? (
                <div className="rounded-xl p-6 bg-slate-950/60 border border-white/10 text-center text-slate-400 text-xs">
                  {fr
                    ? 'Aucun joueur humain créé. Choisissez un avatar ci-dessus, entrez un nom et enregistrez votre premier joueur.'
                    : 'No human players created yet. Choose an avatar above, enter a name, and save your first player.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(() => {
                    const standingsStore = loadHumanStandingsStore();
                    return humanEntries.map((entry) => {
                      const savedPhoto = getSavedPhotoForName(savedPlayerPhotos, entry.name);
                      const hasPersonalPhoto = Boolean(savedPhoto);
                      const nameColor = getPlayerNameColorClass(entry.gender, entry.isActivePlayer);
                      const isEditingThis = editingPlayerId === entry.id;
                      const isConfirmingDelete = confirmDeleteId === entry.id;
                      const starRank = computeHumanStarRank(standingsStore, entry.name);

                    return (
                      <div
                        key={entry.key}
                        className={`rounded-xl p-3 border flex flex-col gap-2.5 transition-colors ${
                          isEditingThis
                            ? 'bg-amber-950/35 border-amber-400/75 ring-1 ring-amber-400/40'
                            : entry.isActivePlayer
                              ? 'bg-emerald-950/45 border-emerald-400/65 ring-1 ring-emerald-400/40'
                              : 'bg-emerald-950/20 border-emerald-400/35'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <PlayerAvatar
                            name={entry.name}
                            gender={entry.gender}
                            skillLevel={entry.skillLevel}
                            avatarId={hasPersonalPhoto ? 'custom' : entry.defaultAvatarId}
                            customAvatarDataUrl={savedPhoto}
                            teamId={entry.isActivePlayer ? 'team1' : undefined}
                            size="lg"
                            active={entry.isActivePlayer}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`text-sm font-extrabold truncate ${nameColor}`}>
                                {entry.name}
                              </span>
                              <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded border bg-emerald-500/20 text-emerald-200 border-emerald-400/50 shrink-0">
                                {fr ? 'HUMAIN' : 'HUMAN'}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                              <HumanStarRankBadge
                                rank={starRank}
                                lang={lang}
                                size="sm"
                                surface="dark"
                                showLabel
                              />
                              {starRank.matchesPlayed > 0 && (
                                <span className="text-[10px] font-mono-num text-slate-400">
                                  · {starRank.matchesWon}–{starRank.matchesLost}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold">
                              {hasPersonalPhoto ? (
                                <span className="text-emerald-300 flex items-center gap-1">
                                  <Check className="w-3 h-3" />
                                  {fr ? 'Photo personnelle' : 'Personal Photo'}
                                </span>
                              ) : (
                                <span className="text-slate-400">
                                  {entry.gender === 'female' ? t.female : t.male} ·{' '}
                                  {fr ? 'Avatar choisi' : 'Selected Avatar'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Inline Delete Confirmation */}
                        {isConfirmingDelete ? (
                          <div className="rounded-lg bg-rose-950/60 border border-rose-400/50 p-2 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-rose-200 truncate">
                              {fr ? `Supprimer ${entry.name} ?` : `Delete ${entry.name}?`}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-slate-200 text-[11px] font-bold cursor-pointer"
                              >
                                {fr ? 'Annuler' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConfirmDelete(entry.id)}
                                className="px-2.5 py-1 rounded-md bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-extrabold cursor-pointer"
                              >
                                {fr ? 'Confirmer' : 'Confirm Delete'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {/* Primary Row: Play As + Upload Personal Photo */}
                            <div className="flex items-center gap-1.5">
                              {entry.isActivePlayer ? (
                                <span className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[11px] font-extrabold flex items-center gap-1 shrink-0">
                                  <Check className="w-3.5 h-3.5" />
                                  {fr ? 'Actif' : 'Playing'}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onSelectHumanPlayer(entry.name)}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                                >
                                  <User className="w-3 h-3" />
                                  {fr ? 'Jouer' : 'Play As'}
                                </button>
                              )}

                              <label className="flex-1 min-h-[34px] px-2.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                                <Camera className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                  {hasPersonalPhoto ? t.changeMyPhoto : t.myPhoto}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => onUploadPhoto(entry.name, e)}
                                  className="hidden"
                                />
                              </label>

                              {hasPersonalPhoto && (
                                <button
                                  type="button"
                                  onClick={() => onResetToDefault(entry.name)}
                                  className="min-h-[34px] px-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0"
                                  title={
                                    fr
                                      ? `Remettre l'avatar choisi`
                                      : `Restore chosen avatar`
                                  }
                                  aria-label={
                                    fr
                                      ? `Remettre l'avatar choisi pour ${entry.name}`
                                      : `Restore chosen avatar for ${entry.name}`
                                  }
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {/* Secondary Row: Modify & Delete Human Player */}
                            {entry.isCustom && (
                              <div className="flex items-center gap-1.5 pt-1 border-t border-white/10">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(entry)}
                                  aria-label={
                                    fr ? `Modifier ${entry.name}` : `Edit ${entry.name}`
                                  }
                                  className="flex-1 min-h-[32px] px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  {fr ? 'Modifier' : 'Edit'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(entry.id)}
                                  aria-label={
                                    fr ? `Supprimer ${entry.name}` : `Delete ${entry.name}`
                                  }
                                  className="flex-1 min-h-[32px] px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  {fr ? 'Supprimer' : 'Delete'}
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                    });
                  })()}
                </div>
              )}
            </div>

            {/* Custom Created AI Bot Players Section */}
            {botCustomEntries.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <div className="text-xs font-extrabold text-purple-300 flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5" />
                  <span>{fr ? 'Bots IA Personnalisés Créés' : 'Created Custom AI Bots'}</span>
                  <span className="text-[10px] text-slate-400 font-normal">
                    ({botCustomEntries.length})
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {botCustomEntries.map((entry) => {
                    const savedPhoto = getSavedPhotoForName(savedPlayerPhotos, entry.name);
                    const hasPersonalPhoto = Boolean(savedPhoto);
                    const nameColor = getPlayerNameColorClass(entry.gender, false);
                    const isEditingThis = editingPlayerId === entry.id;
                    const isConfirmingDelete = confirmDeleteId === entry.id;

                    return (
                      <div
                        key={entry.key}
                        className={`rounded-xl p-3 border flex flex-col gap-2.5 transition-colors ${
                          isEditingThis
                            ? 'bg-amber-950/35 border-amber-400/75 ring-1 ring-amber-400/40'
                            : 'bg-purple-950/25 border-purple-400/35'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <PlayerAvatar
                            name={entry.name}
                            gender={entry.gender}
                            skillLevel={entry.skillLevel}
                            avatarId={hasPersonalPhoto ? 'custom' : entry.defaultAvatarId}
                            customAvatarDataUrl={savedPhoto}
                            size="lg"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`text-sm font-extrabold truncate ${nameColor}`}>
                                {entry.name}
                              </span>
                              <span
                                className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded border shrink-0 ${getSkillBadgeClasses(
                                  entry.skillLevel
                                )}`}
                              >
                                {getSkillLabel(entry.skillLevel)}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] font-semibold text-slate-400">
                              {fr ? 'Bot IA sauvegardé' : 'Saved AI Bot'} ·{' '}
                              {entry.gender === 'female' ? t.female : t.male}
                            </div>
                          </div>
                        </div>

                        {isConfirmingDelete ? (
                          <div className="rounded-lg bg-rose-950/60 border border-rose-400/50 p-2 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-rose-200 truncate">
                              {fr ? `Supprimer ${entry.name} ?` : `Delete ${entry.name}?`}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-slate-200 text-[11px] font-bold cursor-pointer"
                              >
                                {fr ? 'Annuler' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConfirmDelete(entry.id)}
                                className="px-2.5 py-1 rounded-md bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-extrabold cursor-pointer"
                              >
                                {fr ? 'Confirmer' : 'Confirm Delete'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 pt-1 border-t border-white/10">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(entry)}
                              className="flex-1 min-h-[32px] px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              {fr ? 'Modifier' : 'Edit'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              className="flex-1 min-h-[32px] px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {fr ? 'Supprimer' : 'Delete'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 16 Fixed AI Bot Players Roster — Grouped by Guru, Expert, Intermediate, Beginner */}
            {botEntries.length > 0 && (
              <div className="space-y-4 pt-3 border-t border-white/10">
                <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5" />
                  <span>{fr ? 'Les 16 Bots IA par niveau' : '16 AI Bot Players by Rank'}</span>
                  <span className="text-[10px] text-slate-400 font-normal">
                    ({botEntries.length})
                  </span>
                </div>

                <div className="space-y-3.5">
                  {SKILL_LEVEL_ORDER.map((tier) => {
                    const tierBots = botEntries.filter((b) => b.skillLevel === tier);
                    if (tierBots.length === 0) return null;
                    const tierTheme = getAvatarCardTheme(tier, 'male');

                    return (
                      <div
                        key={tier}
                        className={`rounded-xl p-2.5 sm:p-3 border space-y-2.5 ${tierTheme.tierSectionBorder}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${tierTheme.tierSectionHeader}`}
                          >
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded border ${getSkillBadgeClasses(
                                tier
                              )}`}
                            >
                              {getSkillLabel(tier)}
                            </span>
                            <span className="text-[11px] font-bold text-slate-300 normal-case tracking-normal">
                              ({tierBots.length})
                            </span>
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {tierBots.map((entry) => {
                            const theme = getAvatarCardTheme(entry.skillLevel, entry.gender);
                            const nameColor = getPlayerNameColorClass(entry.gender, false);
                            const isRenamingThis =
                              editingBotId === entry.id && editingBotSource === 'card';
                            return (
                              <div
                                key={entry.key}
                                className={`rounded-xl p-2 border flex flex-col items-center text-center gap-2 transition-all shadow-sm ${theme.cardSurface}`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedAvatarUrl(entry.defaultAvatarId);
                                    setSelectedSkill(entry.skillLevel);
                                    setNewGender(entry.gender);
                                    setGalleryOpen(true);
                                  }}
                                  aria-label={
                                    fr
                                      ? `Voir ${entry.name} en grand (${getSkillLabel(
                                          entry.skillLevel
                                        )})`
                                      : `View ${entry.name} full size (${getSkillLabel(
                                          entry.skillLevel
                                        )})`
                                  }
                                  className={`group w-full aspect-square rounded-xl p-1 bg-slate-950 border shadow-inner cursor-pointer transition-transform hover:scale-[1.02] ${theme.imageFrame}`}
                                >
                                  <img
                                    src={entry.defaultAvatarId}
                                    alt={entry.name}
                                    loading="eager"
                                    className="w-full h-full object-contain rounded-lg"
                                  />
                                </button>
                                <div className="min-w-0 w-full leading-tight space-y-1">
                                  {isRenamingThis ? (
                                    <form
                                      onSubmit={(e) => handleSubmitBotRename(e, entry.id)}
                                      className="space-y-1"
                                    >
                                      <input
                                        type="text"
                                        maxLength={18}
                                        value={botNameDraft}
                                        autoFocus
                                        onChange={(e) => {
                                          setBotNameDraft(e.target.value);
                                          if (botRenameError) setBotRenameError(null);
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Escape') {
                                            e.preventDefault();
                                            handleCancelBotRename();
                                          }
                                        }}
                                        aria-label={
                                          fr
                                            ? `Nouveau nom pour ${entry.name}`
                                            : `New name for ${entry.name}`
                                        }
                                        className="w-full min-w-0 px-1.5 py-1 rounded-md bg-slate-950 border border-amber-400/75 focus:border-emerald-400 focus:outline-none text-[11px] font-extrabold text-white text-center"
                                      />
                                      <div className="flex items-center justify-center gap-1">
                                        <button
                                          type="submit"
                                          aria-label={
                                            fr
                                              ? `Enregistrer le nom de ${entry.name}`
                                              : `Save name for ${entry.name}`
                                          }
                                          className="flex-1 min-h-[26px] px-2 rounded-md bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[10px] font-extrabold cursor-pointer transition-colors"
                                        >
                                          {fr ? 'OK' : 'Save'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={handleCancelBotRename}
                                          aria-label={fr ? 'Annuler' : 'Cancel rename'}
                                          className="min-h-[26px] px-2 rounded-md bg-white/10 hover:bg-white/20 text-slate-200 text-[10px] font-bold cursor-pointer transition-colors"
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      </div>
                                      {botRenameError && (
                                        <div
                                          className="text-[10px] font-semibold text-rose-300 leading-tight"
                                          role="alert"
                                        >
                                          {botRenameError}
                                        </div>
                                      )}
                                    </form>
                                  ) : onRenameAvatar ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleStartBotRename(entry.id, entry.name, 'card')
                                      }
                                      aria-label={
                                        fr ? `Renommer ${entry.name}` : `Rename ${entry.name}`
                                      }
                                      title={
                                        fr
                                          ? 'Cliquez pour modifier le nom'
                                          : 'Click to rename avatar'
                                      }
                                      className="group w-full inline-flex items-center justify-center gap-1 px-1 py-0.5 rounded-md hover:bg-white/10 cursor-pointer transition-colors"
                                    >
                                      <span className={`text-xs font-extrabold truncate ${nameColor}`}>
                                        {entry.name}
                                      </span>
                                      <Pencil className="w-2.5 h-2.5 text-slate-400 group-hover:text-amber-300 shrink-0" />
                                    </button>
                                  ) : (
                                    <div className={`text-xs font-extrabold truncate ${nameColor}`}>
                                      {entry.name}
                                    </div>
                                  )}
                                  <div className="flex items-center justify-center gap-1 flex-wrap">
                                    <span
                                      className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded border inline-block ${getSkillBadgeClasses(
                                        entry.skillLevel
                                      )}`}
                                    >
                                      {getSkillLabel(entry.skillLevel)}
                                    </span>
                                    <span
                                      className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded border inline-block ${theme.sexBadge}`}
                                    >
                                      {entry.gender === 'female'
                                        ? `♀ ${t.female}`
                                        : `♂ ${t.male}`}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full Large View Avatar Gallery Picker */}
      <AvatarGalleryPicker
        open={galleryOpen}
        lang={lang}
        avatars={defaultProfiles}
        initialAvatarUrl={selectedAvatarUrl}
        onSelect={handleSelectAvatarFromGallery}
        onRenameAvatar={onRenameAvatar}
        onClose={() => setGalleryOpen(false)}
      />
    </>
  );
};
