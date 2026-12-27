import React from 'react';
import { Check, GraduationCap, Heart, Layers, Palette, X } from 'lucide-react';
import { Language } from '../types/canasta';
import {
  CARD_BACK_THEMES,
  CardBackThemeId,
  TABLE_FELT_THEMES,
  TableFeltThemeId,
} from '../data/tableThemes';

interface ThemePickerModalProps {
  open: boolean;
  lang: Language;
  feltTheme: TableFeltThemeId;
  cardBackTheme: CardBackThemeId;
  coachMode: boolean;
  onChangeFeltTheme: (id: TableFeltThemeId) => void;
  onChangeCardBackTheme: (id: CardBackThemeId) => void;
  onToggleCoachMode: (enabled: boolean) => void;
  onOpenSupport?: () => void;
  onClose: () => void;
}

export const ThemePickerModal: React.FC<ThemePickerModalProps> = ({
  open,
  lang,
  feltTheme,
  cardBackTheme,
  coachMode,
  onChangeFeltTheme,
  onChangeCardBackTheme,
  onToggleCoachMode,
  onOpenSupport,
  onClose,
}) => {
  if (!open) return null;
  const fr = lang === 'fr';

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={fr ? 'Thème de table et préférences' : 'Table Style & Preferences'}
        className="w-full max-w-md max-h-full rounded-2xl bg-slate-900 border border-white/15 shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/10 bg-slate-950/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-white truncate">
                {fr ? 'Style de Table & Coach' : 'Table Style & Coach'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {fr
                  ? 'Personnalisez votre tapis, vos cartes et l’aide aux débutants.'
                  : 'Customize your felt color, card backs, and beginner coach.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={fr ? 'Fermer' : 'Close'}
            className="min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-5">
          {/* Table Felt Selector */}
          <div className="space-y-2.5">
            <div className="text-xs font-extrabold text-slate-200">
              {fr ? 'Tapis de table' : 'Table Felt'}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {TABLE_FELT_THEMES.map((theme) => {
                const active = feltTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onChangeFeltTheme(theme.id)}
                    className={`rounded-xl p-2.5 border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      active
                        ? 'border-amber-300 bg-slate-800/90 ring-2 ring-amber-300/40'
                        : 'border-white/10 bg-slate-950/60 hover:border-white/25'
                    }`}
                  >
                    <span
                      className="w-9 h-9 rounded-lg border shrink-0 flex items-center justify-center shadow-inner"
                      style={{
                        background: theme.swatchBg,
                        borderColor: theme.swatchBorder,
                      }}
                    >
                      {active && <Check className="w-4 h-4 text-white drop-shadow" />}
                    </span>
                    <span className="text-xs font-bold text-white leading-tight">
                      {fr ? theme.nameFr : theme.nameEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card Back Selector */}
          <div className="space-y-2.5">
            <div className="text-xs font-extrabold text-slate-200">
              {fr ? 'Dos de cartes' : 'Card Back Design'}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {CARD_BACK_THEMES.map((cb) => {
                const active = cardBackTheme === cb.id;
                return (
                  <button
                    key={cb.id}
                    type="button"
                    onClick={() => onChangeCardBackTheme(cb.id)}
                    className={`rounded-xl p-2.5 border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      active
                        ? 'border-amber-300 bg-slate-800/90 ring-2 ring-amber-300/40'
                        : 'border-white/10 bg-slate-950/60 hover:border-white/25'
                    }`}
                  >
                    <span
                      className={`w-8 h-11 rounded-md border-2 shrink-0 flex items-center justify-center shadow ${cb.surfaceClass} ${cb.borderClass}`}
                      style={{
                        backgroundImage: `repeating-linear-gradient(45deg, ${cb.patternColor} 0px, ${cb.patternColor} 2px, transparent 2px, transparent 6px)`,
                      }}
                    >
                      {active ? (
                        <Check className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <Layers className={`w-3.5 h-3.5 ${cb.iconColorClass}`} />
                      )}
                    </span>
                    <span className="text-xs font-bold text-white leading-tight">
                      {fr ? cb.nameFr : cb.nameEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Beginner Coach Mode Toggle */}
          <div className="rounded-xl border border-sky-400/35 bg-sky-950/30 p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-sky-400/20 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0 mt-0.5">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-white">
                    {fr ? 'Mode Coach Débutant' : 'Beginner Coach Mode'}
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                    {fr
                      ? 'Surligne automatiquement les combinaisons valides et rappelle les seuils d’ouverture Rimouski (50/90/120/150) à votre tour.'
                      : 'Automatically highlights playable melds and reminds you of Rimouski opening thresholds (50/90/120/150) on your turn.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={coachMode}
                onClick={() => onToggleCoachMode(!coachMode)}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer border ${
                  coachMode
                    ? 'bg-sky-400 border-sky-200'
                    : 'bg-slate-800 border-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    coachMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {onOpenSupport && (
            <button
              type="button"
              onClick={onOpenSupport}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 text-amber-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Heart className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>{fr ? 'Soutenir le jeu' : 'Support the Game'}</span>
            </button>
          )}
        </div>

        <div className="px-4 py-3 border-t border-white/10 bg-slate-950/80">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-sm cursor-pointer transition-colors"
          >
            {fr ? 'Terminé' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
