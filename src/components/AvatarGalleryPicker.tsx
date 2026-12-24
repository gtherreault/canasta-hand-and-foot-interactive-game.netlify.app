import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Pencil,
  X,
} from 'lucide-react';
import { BotSkillLevel, Language } from '../types/canasta';
import {
  DefaultPlayerProfile,
  getAvatarCardTheme,
  getPlayerNameColorClass,
  getSkillBadgeClasses,
} from '../data/players';
import { COPY } from '../i18n/translations';

interface AvatarGalleryPickerProps {
  open: boolean;
  lang: Language;
  avatars: readonly DefaultPlayerProfile[];
  initialAvatarUrl?: string;
  onSelect: (profile: DefaultPlayerProfile) => void;
  onRenameAvatar?: (
    botId: string,
    newName: string
  ) => { ok: boolean; reason?: string };
  onClose: () => void;
}

type FilterTier = 'all' | BotSkillLevel;

export const AvatarGalleryPicker: React.FC<AvatarGalleryPickerProps> = ({
  open,
  lang,
  avatars,
  initialAvatarUrl,
  onSelect,
  onRenameAvatar,
  onClose,
}) => {
  const [filterTier, setFilterTier] = useState<FilterTier>('all');
  const [activeUrl, setActiveUrl] = useState<string>(
    () => initialAvatarUrl || avatars[0]?.defaultAvatarId || ''
  );
  const [fullScreenOpen, setFullScreenOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);

  const stripRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setFullScreenOpen(false);
      setEditingName(false);
      setRenameError(null);
      return;
    }
    setFilterTier('all');
    const matched = avatars.find((a) => a.defaultAvatarId === initialAvatarUrl);
    setActiveUrl(matched?.defaultAvatarId ?? avatars[0]?.defaultAvatarId ?? '');
    setFullScreenOpen(false);
    setEditingName(false);
    setRenameError(null);
  }, [open, initialAvatarUrl]);

  const filteredAvatars = useMemo(() => {
    if (filterTier === 'all') return avatars;
    return avatars.filter((a) => a.skillLevel === filterTier);
  }, [avatars, filterTier]);

  const activeIndex = useMemo(() => {
    const idx = filteredAvatars.findIndex((a) => a.defaultAvatarId === activeUrl);
    return idx >= 0 ? idx : 0;
  }, [filteredAvatars, activeUrl]);

  const activeProfile = filteredAvatars[activeIndex] ?? avatars[0];

  // Cancel inline rename if user switches to another avatar
  useEffect(() => {
    setEditingName(false);
    setRenameError(null);
  }, [activeProfile?.id]);

  useEffect(() => {
    if (!open || !activeProfile) return;
    const btn = stripRefs.current[activeProfile.id];
    if (btn && typeof btn.scrollIntoView === 'function') {
      btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [open, activeProfile?.id]);

  useEffect(() => {
    if (editingName) {
      setTimeout(() => {
        renameInputRef.current?.focus();
        renameInputRef.current?.select();
      }, 20);
    }
  }, [editingName]);

  useEffect(() => {
    if (!open || filteredAvatars.length === 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (editingName) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (fullScreenOpen) {
          setFullScreenOpen(false);
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prevIdx = (activeIndex - 1 + filteredAvatars.length) % filteredAvatars.length;
        setActiveUrl(filteredAvatars[prevIdx].defaultAvatarId);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const nextIdx = (activeIndex + 1) % filteredAvatars.length;
        setActiveUrl(filteredAvatars[nextIdx].defaultAvatarId);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, activeIndex, filteredAvatars, onClose, fullScreenOpen, editingName]);

  if (!open || !activeProfile) return null;

  const t = COPY[lang];
  const fr = lang === 'fr';
  const activeTheme = getAvatarCardTheme(activeProfile.skillLevel, activeProfile.gender);
  const activeNameColor = getPlayerNameColorClass(activeProfile.gender, false);

  const getSkillLabel = (skill: BotSkillLevel) =>
    skill === 'guru'
      ? t.skillGuru
      : skill === 'expert'
        ? t.skillExpert
        : skill === 'intermediate'
          ? t.skillIntermediate
          : t.skillBeginner;

  const getSexLabel = (gender: 'male' | 'female') =>
    gender === 'female' ? `♀ ${t.female}` : `♂ ${t.male}`;

  const handlePrev = () => {
    const prevIdx = (activeIndex - 1 + filteredAvatars.length) % filteredAvatars.length;
    setActiveUrl(filteredAvatars[prevIdx].defaultAvatarId);
  };

  const handleNext = () => {
    const nextIdx = (activeIndex + 1) % filteredAvatars.length;
    setActiveUrl(filteredAvatars[nextIdx].defaultAvatarId);
  };

  const handleStartRename = () => {
    if (!onRenameAvatar) return;
    setDraftName(activeProfile.name);
    setRenameError(null);
    setEditingName(true);
  };

  const handleSubmitRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRenameAvatar) return;
    const res = onRenameAvatar(activeProfile.id, draftName);
    if (!res.ok) {
      if (res.reason === 'empty_name') {
        setRenameError(fr ? 'Le nom ne peut pas être vide.' : 'Name cannot be empty.');
      } else if (res.reason === 'duplicate_name') {
        setRenameError(
          fr ? 'Ce nom est déjà utilisé.' : 'That name is already used by another player.'
        );
      } else {
        setRenameError(fr ? 'Impossible de renommer.' : 'Could not rename avatar.');
      }
      return;
    }
    setEditingName(false);
    setRenameError(null);
  };

  const filterTabs: { id: FilterTier; label: string }[] = [
    { id: 'all', label: fr ? `Tous (${avatars.length})` : `All (${avatars.length})` },
    { id: 'guru', label: t.skillGuru },
    { id: 'expert', label: t.skillExpert },
    { id: 'intermediate', label: t.skillIntermediate },
    { id: 'beginner', label: t.skillBeginner },
  ];

  return (
    <>
      <div
        className="fixed inset-0 z-[70] bg-slate-950/96 backdrop-blur-md flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label={fr ? 'Galerie des avatars' : 'Avatar Gallery'}
      >
        {/* Slim Top Header + Rank Filter Bar */}
        <div className="px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+0.65rem)] pb-2.5 border-b border-white/10 bg-slate-950/90 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-white whitespace-nowrap">
                {fr ? 'Galerie des avatars' : 'Avatar Gallery'}
              </h3>
              <span className="hidden lg:inline text-xs text-slate-400">
                {fr
                  ? 'Cliquez sur l’image pour agrandir · Cliquez sur le nom pour renommer'
                  : 'Click image for full screen · Click name to rename'}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="sm:hidden min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-100 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              aria-label={fr ? 'Fermer la galerie' : 'Close avatar gallery'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {filterTabs.map((tab) => {
              const isSelected = filterTier === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFilterTier(tab.id);
                    const nextList =
                      tab.id === 'all' ? avatars : avatars.filter((a) => a.skillLevel === tab.id);
                    if (
                      nextList.length > 0 &&
                      !nextList.some((a) => a.defaultAvatarId === activeUrl)
                    ) {
                      setActiveUrl(nextList[0].defaultAvatarId);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap cursor-pointer transition-colors border ${
                    isSelected
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-slate-900 text-slate-300 border-white/10 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onClose}
              className="hidden sm:flex ml-1 min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-100 items-center justify-center cursor-pointer shrink-0 transition-colors"
              aria-label={fr ? 'Fermer la galerie' : 'Close avatar gallery'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Unobstructed Full-Stage Preview Area */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-3 sm:px-6 py-2.5 gap-3 overflow-y-auto">
          <div className="w-full max-w-4xl flex items-center justify-center gap-2 sm:gap-5 shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              aria-label={fr ? 'Avatar précédent' : 'Previous avatar'}
              className="min-w-[40px] min-h-[40px] sm:min-w-[48px] sm:min-h-[48px] rounded-full bg-slate-800/90 hover:bg-slate-700 border border-white/15 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors shadow-lg"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={() => setFullScreenOpen(true)}
              aria-label={
                fr
                  ? `Afficher ${activeProfile.name} en plein écran`
                  : `View ${activeProfile.name} full screen`
              }
              className={`group relative w-[min(68vw,46dvh,430px)] h-[min(68vw,46dvh,430px)] sm:w-[min(74vw,48dvh,450px)] sm:h-[min(74vw,48dvh,450px)] aspect-square shrink-0 rounded-2xl p-1.5 bg-slate-950 border-2 shadow-2xl cursor-zoom-in transition-transform hover:scale-[1.01] ${activeTheme.imageFrame}`}
            >
              <img
                src={activeProfile.defaultAvatarId}
                alt={activeProfile.name}
                className="w-full h-full object-contain rounded-xl"
              />
              <span className="absolute top-2.5 left-2.5 px-2 py-1 rounded-lg bg-slate-950/85 border border-white/15 text-[11px] font-bold text-slate-100 flex items-center gap-1 opacity-90 group-hover:opacity-100">
                <Maximize2 className="w-3 h-3 text-amber-300" />
                <span>{fr ? 'Plein écran' : 'Full View'}</span>
              </span>
              <span className="absolute top-2.5 right-2.5 px-2 py-1 rounded-lg bg-slate-950/85 border border-white/15 text-[11px] font-bold text-slate-200">
                {activeIndex + 1} / {filteredAvatars.length}
              </span>
            </button>

            <button
              type="button"
              onClick={handleNext}
              aria-label={fr ? 'Avatar suivant' : 'Next avatar'}
              className="min-w-[40px] min-h-[40px] sm:min-w-[48px] sm:min-h-[48px] rounded-full bg-slate-800/90 hover:bg-slate-700 border border-white/15 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors shadow-lg"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* Clickable Name (Inline Rename) + Rank/Sex Badges + Actions */}
          <div className="w-full max-w-xl flex flex-col items-center gap-2 text-center shrink-0">
            {editingName ? (
              <form
                onSubmit={handleSubmitRename}
                className="w-full max-w-md flex flex-col items-center gap-1.5"
              >
                <div className="w-full flex items-center gap-1.5">
                  <input
                    ref={renameInputRef}
                    type="text"
                    maxLength={18}
                    value={draftName}
                    onChange={(e) => {
                      setDraftName(e.target.value);
                      if (renameError) setRenameError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setEditingName(false);
                        setRenameError(null);
                      }
                    }}
                    aria-label={fr ? 'Modifier le nom de l’avatar' : 'Edit avatar name'}
                    className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl bg-slate-900 border border-amber-400/70 focus:border-emerald-400 focus:outline-none text-sm font-extrabold text-white"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0 transition-colors"
                  >
                    {fr ? 'Enregistrer' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingName(false);
                      setRenameError(null);
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-bold cursor-pointer shrink-0 transition-colors"
                  >
                    {fr ? 'Annuler' : 'Cancel'}
                  </button>
                </div>
                {renameError && (
                  <div className="text-xs font-semibold text-rose-300" role="alert">
                    {renameError}
                  </div>
                )}
              </form>
            ) : (
              <div className="flex items-center justify-center gap-2 flex-wrap">
                {onRenameAvatar ? (
                  <button
                    type="button"
                    onClick={handleStartRename}
                    aria-label={
                      fr ? `Renommer ${activeProfile.name}` : `Rename ${activeProfile.name}`
                    }
                    title={fr ? 'Cliquez pour modifier le nom' : 'Click to rename avatar'}
                    className="group inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-amber-400/50 cursor-pointer transition-colors"
                  >
                    <span className={`text-base sm:text-lg font-extrabold ${activeNameColor}`}>
                      {activeProfile.name}
                    </span>
                    <Pencil className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-300 transition-colors" />
                  </button>
                ) : (
                  <span className={`text-base sm:text-lg font-extrabold ${activeNameColor}`}>
                    {activeProfile.name}
                  </span>
                )}

                <span
                  className={`text-xs font-extrabold px-2.5 py-0.5 rounded-md border ${getSkillBadgeClasses(
                    activeProfile.skillLevel
                  )}`}
                >
                  {getSkillLabel(activeProfile.skillLevel)}
                </span>
                <span
                  className={`text-xs font-extrabold px-2.5 py-0.5 rounded-md border ${activeTheme.sexBadge}`}
                >
                  {getSexLabel(activeProfile.gender)}
                </span>
              </div>
            )}

            <div className="flex items-center justify-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => onSelect(activeProfile)}
                className="min-h-[42px] px-6 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-500/20 transition-colors"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                {fr ? 'Utiliser cet avatar' : 'Use This Avatar'}
              </button>
              <button
                type="button"
                onClick={() => setFullScreenOpen(true)}
                className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5 text-amber-300" />
                {fr ? 'Voir en plein écran' : 'Full Screen'}
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Horizontal Scroll Strip */}
        <div className="shrink-0 border-t border-white/10 bg-slate-950/85 px-3 sm:px-6 py-2">
          <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1.5 pt-0.5 snap-x">
            {filteredAvatars.map((dp) => {
              const isSelected = dp.defaultAvatarId === activeProfile.defaultAvatarId;
              const theme = getAvatarCardTheme(dp.skillLevel, dp.gender);
              const cardNameColor = getPlayerNameColorClass(dp.gender, false);
              return (
                <button
                  key={dp.id}
                  ref={(el) => {
                    stripRefs.current[dp.id] = el;
                  }}
                  type="button"
                  onClick={() => setActiveUrl(dp.defaultAvatarId)}
                  aria-label={`${fr ? 'Voir' : 'Preview'} ${dp.name} (${getSkillLabel(
                    dp.skillLevel
                  )}, ${dp.gender === 'female' ? t.female : t.male})`}
                  aria-pressed={isSelected}
                  className={`shrink-0 w-24 sm:w-28 rounded-xl p-1.5 border transition-all cursor-pointer flex flex-col items-center gap-1 snap-center ${
                    theme.cardSurface
                  } ${
                    isSelected
                      ? 'ring-2 ring-amber-400 border-amber-300 shadow-lg shadow-amber-500/20'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  <div
                    className={`w-full aspect-square rounded-lg p-0.5 bg-slate-950 border ${theme.imageFrame}`}
                  >
                    <img
                      src={dp.defaultAvatarId}
                      alt={dp.name}
                      className="w-full h-full object-contain rounded-md"
                      loading="eager"
                    />
                  </div>
                  <div className={`w-full text-center text-[10px] font-extrabold truncate ${cardNameColor}`}>
                    {dp.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Edge-to-Edge Full-Screen Unobstructed Image Lightbox */}
      {fullScreenOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black/96 backdrop-blur-lg flex flex-col items-center justify-between px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-5 sm:pt-[calc(env(safe-area-inset-top)+1.25rem)] sm:pb-[calc(env(safe-area-inset-bottom)+1.25rem)] gap-3"
          role="dialog"
          aria-modal="true"
          aria-label={
            fr ? `Image complète de ${activeProfile.name}` : `Full view of ${activeProfile.name}`
          }
          onClick={() => setFullScreenOpen(false)}
        >
          {/* Top Bar */}
          <div
            className="w-full max-w-5xl flex items-center justify-between gap-2 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className={`text-base sm:text-lg font-extrabold truncate ${activeNameColor}`}>
                {activeProfile.name}
              </span>
              <span
                className={`text-xs font-extrabold px-2 py-0.5 rounded-md border ${getSkillBadgeClasses(
                  activeProfile.skillLevel
                )}`}
              >
                {getSkillLabel(activeProfile.skillLevel)}
              </span>
              <span
                className={`text-xs font-extrabold px-2 py-0.5 rounded-md border ${activeTheme.sexBadge}`}
              >
                {getSexLabel(activeProfile.gender)}
              </span>
              <span className="text-xs font-bold text-slate-400">
                ({activeIndex + 1} / {filteredAvatars.length})
              </span>
            </div>

            <button
              type="button"
              onClick={() => setFullScreenOpen(false)}
              aria-label={fr ? 'Quitter le plein écran' : 'Exit full screen'}
              className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <Minimize2 className="w-4 h-4" />
              <span>{fr ? 'Fermer' : 'Close'}</span>
            </button>
          </div>

          {/* Complete Unobstructed Image */}
          <div
            className="flex-1 min-h-0 w-full flex items-center justify-center gap-2 sm:gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={handlePrev}
              aria-label={fr ? 'Avatar précédent' : 'Previous avatar'}
              className="min-w-[40px] min-h-[40px] sm:min-w-[48px] sm:min-h-[48px] rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <img
              src={activeProfile.defaultAvatarId}
              alt={activeProfile.name}
              className="w-[min(78vw,74dvh)] h-[min(78vw,74dvh)] max-w-full max-h-[74dvh] object-contain rounded-2xl shadow-2xl"
            />

            <button
              type="button"
              onClick={handleNext}
              aria-label={fr ? 'Avatar suivant' : 'Next avatar'}
              className="min-w-[40px] min-h-[40px] sm:min-w-[48px] sm:min-h-[48px] rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* Bottom Select Bar */}
          <div
            className="flex items-center justify-center gap-2.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setFullScreenOpen(false);
                onSelect(activeProfile);
              }}
              className="min-h-[44px] px-7 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-500/25 transition-colors"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              {fr ? 'Utiliser cet avatar' : 'Use This Avatar'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
