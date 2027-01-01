import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Heart, MessageSquare } from 'lucide-react';
import { Language } from '../types/canasta';
import { soundFx } from '../utils/sound';
import { POPULAR_COUNTRIES } from '../data/feedback';
import {
  AppRatingSummary,
  HeartCount,
  applyRatingDelta,
  computeAverageHearts,
  formatAverageHearts,
  getCountryFlag,
  getHeartRatingLabel,
  loadAppRatingState,
  readLocalRatingSummary,
  readLocalUserHeartRating,
  readSavedPlayerCountry,
  recordRatingButtonClick,
  sanitizeRatingCountry,
  savePlayerCountry,
  submitUserHeartRating,
} from '../data/appRatings';

interface AppRatingBarProps {
  lang: Language;
  onOpenFeedback?: () => void;
  variant?: 'pill' | 'square' | 'tile';
  popoverAlign?: 'left' | 'center' | 'right';
}

const HEART_LEVELS: readonly HeartCount[] = [1, 2, 3, 4, 5];
const RATING_COUNTRY_OPTIONS = POPULAR_COUNTRIES.filter((c) => c !== 'Other');

function splitSavedCountry(saved: string): { choice: string; custom: string } {
  const cleaned = sanitizeRatingCountry(saved);
  if (!cleaned) return { choice: '', custom: '' };
  if (RATING_COUNTRY_OPTIONS.includes(cleaned)) {
    return { choice: cleaned, custom: '' };
  }
  return { choice: 'Other', custom: cleaned };
}

export const AppRatingBar: React.FC<AppRatingBarProps> = ({
  lang,
  onOpenFeedback,
  variant = 'pill',
  popoverAlign = 'left',
}) => {
  const fr = lang === 'fr';
  const [userHearts, setUserHearts] = useState<HeartCount | null>(() => readLocalUserHeartRating());
  const initialCountry = splitSavedCountry(readSavedPlayerCountry());
  const [countryChoice, setCountryChoice] = useState<string>(initialCountry.choice);
  const [customCountry, setCustomCountry] = useState<string>(initialCountry.custom);
  const [countrySavedTick, setCountrySavedTick] = useState(false);
  const [summary, setSummary] = useState<AppRatingSummary | null>(() => readLocalRatingSummary());
  const [open, setOpen] = useState(false);
  const [hoveredHearts, setHoveredHearts] = useState<HeartCount | null>(null);
  const [justRated, setJustRated] = useState(false);
  const [saving, setSaving] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const thankYouTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const countryTickTimerRef = useRef<number | null>(null);

  const resolvedCountry =
    countryChoice === 'Other' ? sanitizeRatingCountry(customCountry) : countryChoice;

  useEffect(() => {
    let cancelled = false;
    void loadAppRatingState().then((loaded) => {
      if (cancelled) return;
      if (loaded.userHearts !== null) {
        setUserHearts(loaded.userHearts);
      }
      if (loaded.userCountry) {
        const split = splitSavedCountry(loaded.userCountry);
        setCountryChoice(split.choice);
        setCustomCountry(split.custom);
      }
      if (loaded.summary !== null) {
        setSummary(loaded.summary);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setHoveredHearts(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setHoveredHearts(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (thankYouTimerRef.current !== null) {
        window.clearTimeout(thankYouTimerRef.current);
      }
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (countryTickTimerRef.current !== null) {
        window.clearTimeout(countryTickTimerRef.current);
      }
    };
  }, []);

  const flashCountrySaved = () => {
    setCountrySavedTick(true);
    if (countryTickTimerRef.current !== null) {
      window.clearTimeout(countryTickTimerRef.current);
    }
    countryTickTimerRef.current = window.setTimeout(() => {
      setCountrySavedTick(false);
      countryTickTimerRef.current = null;
    }, 1500);
  };

  const triggerThankYouAndClose = () => {
    setJustRated(true);
    if (thankYouTimerRef.current !== null) {
      window.clearTimeout(thankYouTimerRef.current);
    }
    thankYouTimerRef.current = window.setTimeout(() => {
      setJustRated(false);
      thankYouTimerRef.current = null;
    }, 2400);

    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      setHoveredHearts(null);
      closeTimerRef.current = null;
    }, 650);
  };

  const persistCountryToCloudIfRated = async (nextCountry: string) => {
    const cleaned = sanitizeRatingCountry(nextCountry);
    savePlayerCountry(cleaned);
    if (userHearts !== null && !saving) {
      setSaving(true);
      try {
        const result = await submitUserHeartRating(userHearts, lang, cleaned);
        setUserHearts(result.userHearts);
        setSummary(result.summary);
      } finally {
        setSaving(false);
      }
    }
  };

  const handleSelectHeart = async (level: HeartCount) => {
    if (saving) return;
    soundFx.playTap();

    const prevHearts = userHearts;
    const countryToSave = resolvedCountry;
    setUserHearts(level);
    if (prevHearts !== level) {
      setSummary((prev) => applyRatingDelta(prev, prevHearts, level));
    }
    triggerThankYouAndClose();
    setSaving(true);

    try {
      const result = await submitUserHeartRating(level, lang, countryToSave);
      setUserHearts(result.userHearts);
      const split = splitSavedCountry(result.userCountry);
      setCountryChoice(split.choice);
      setCustomCountry(split.custom);
      setSummary(result.summary);
    } finally {
      setSaving(false);
    }
  };

  const handleCountryChoiceChange = async (nextChoice: string) => {
    setCountryChoice(nextChoice);
    if (nextChoice === 'Other') {
      return;
    }
    setCustomCountry('');
    await persistCountryToCloudIfRated(nextChoice);
  };

  const handleCommitCustomCountry = async () => {
    const cleaned = sanitizeRatingCountry(customCountry);
    if (!cleaned) return;
    setCustomCountry(cleaned);
    flashCountrySaved();
    await persistCountryToCloudIfRated(cleaned);
  };

  const activeLevel = hoveredHearts ?? userHearts ?? 0;
  const average = computeAverageHearts(summary);
  const formattedAverage = average !== null ? formatAverageHearts(average, lang) : null;

  const popoverPrompt = hoveredHearts
    ? getHeartRatingLabel(hoveredHearts, lang)
    : justRated
      ? fr
        ? 'Merci !'
        : 'Thank you!'
      : userHearts
        ? fr
          ? `Votre note : ${userHearts}/5`
          : `Your rating: ${userHearts}/5`
        : fr
          ? 'Notez ce jeu'
          : 'Rate this game';

  const votesLabel =
    summary && summary.totalVotes > 0
      ? fr
        ? `${formattedAverage}/5 · ${summary.totalVotes} ${summary.totalVotes > 1 ? 'votes' : 'vote'}`
        : `${formattedAverage}/5 · ${summary.totalVotes} ${summary.totalVotes === 1 ? 'vote' : 'votes'}`
      : null;

  const triggerLabel = justRated
    ? fr
      ? 'Merci !'
      : 'Thank you!'
    : fr
      ? 'Noter'
      : 'Rate';

  const isSquare = variant === 'square';
  const isTile = variant === 'tile';
  const isCard = isSquare || isTile;

  return (
    <div
      ref={containerRef}
      data-testid="app-rating-bar"
      className={isCard ? 'relative w-full h-full' : 'relative shrink-0'}
    >
      <button
        type="button"
        data-testid="app-rating-trigger"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={
          fr
            ? `Noter le jeu (1 à 5 cœurs rouges)${votesLabel ? ` — ${votesLabel}` : ''}`
            : `Rate this game (1 to 5 red hearts)${votesLabel ? ` — ${votesLabel}` : ''}`
        }
        onClick={() => {
          soundFx.playTap();
          if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
          }
          const nextOpen = !open;
          setOpen(nextOpen);
          setHoveredHearts(null);
          if (nextOpen) {
            void recordRatingButtonClick();
          }
        }}
        className={
          isTile
            ? 'w-full h-full min-h-[86px] lg:min-h-[96px] p-2.5 rounded-2xl bg-slate-950/75 hover:bg-slate-900/90 active:scale-[0.97] border-2 border-rose-400/60 text-rose-50 flex flex-col items-center justify-center gap-1 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400'
            : isSquare
              ? 'aspect-square w-full p-1.5 sm:p-3 rounded-2xl bg-slate-950/75 hover:bg-slate-900/90 active:scale-[0.97] border-2 border-rose-400/60 text-rose-50 flex flex-col items-center justify-center gap-1 sm:gap-1.5 shadow-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400'
              : 'min-h-[38px] px-3 rounded-xl bg-slate-950/60 hover:bg-slate-900/85 border border-rose-400/35 text-rose-100 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400'
        }
      >
        <Heart
          aria-hidden="true"
          className={`${isCard ? 'w-5 h-5 sm:w-6 sm:h-6' : 'w-3.5 h-3.5'} shrink-0 transition-colors ${
            userHearts || formattedAverage
              ? 'fill-red-500 text-red-500'
              : 'text-rose-300'
          }`}
        />
        <span
          data-testid="app-rating-status"
          className={
            isCard
              ? `font-extrabold text-[11px] sm:text-sm md:text-base leading-tight text-center ${justRated ? 'text-rose-300' : ''}`
              : justRated
                ? 'text-rose-300'
                : undefined
          }
        >
          {triggerLabel}
        </span>
        {formattedAverage && summary && !justRated && (
          <span
            data-testid="app-rating-summary"
            className={
              isCard
                ? 'text-[9px] sm:text-[10px] font-bold text-rose-200/90 leading-none tabular-nums'
                : 'text-[11px] font-bold text-rose-200/90 tabular-nums'
            }
          >
            {formattedAverage}{' '}
            <span className={isSquare ? 'text-rose-200/70 font-semibold' : 'text-slate-400 font-semibold'}>
              ({summary.totalVotes})
            </span>
          </span>
        )}
        {!isSquare && (
          <ChevronDown
            aria-hidden="true"
            className={`w-3.5 h-3.5 text-rose-200/80 shrink-0 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {open && (
        <div
          data-testid="app-rating-dropdown"
          role="dialog"
          aria-label={fr ? 'Choisir une note de 1 à 5 cœurs rouges' : 'Choose a 1 to 5 red heart rating'}
          className={`absolute bottom-full ${
            popoverAlign === 'right'
              ? 'right-0'
              : popoverAlign === 'center'
                ? 'left-1/2 -translate-x-1/2'
                : 'left-0'
          } mb-2 z-40 w-[264px] rounded-2xl bg-slate-900/95 backdrop-blur-md border border-rose-400/35 shadow-2xl p-3 space-y-2.5`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              data-testid="app-rating-dropdown-label"
              className={`text-xs font-bold whitespace-nowrap ${
                justRated ? 'text-rose-300' : 'text-slate-100'
              }`}
            >
              {popoverPrompt}
            </span>
            {votesLabel && (
              <span className="text-[11px] font-semibold text-rose-200/80 tabular-nums whitespace-nowrap">
                {votesLabel}
              </span>
            )}
          </div>

          <div
            role="group"
            aria-label={fr ? 'Évaluer le jeu de 1 à 5 cœurs rouges' : 'Rate this game from 1 to 5 red hearts'}
            className="flex items-center justify-between gap-1 rounded-xl bg-slate-950/75 border border-white/10 px-2 py-1.5"
            onMouseLeave={() => setHoveredHearts(null)}
          >
            {HEART_LEVELS.map((level) => {
              const filled = level <= activeLevel;
              const isSelected = userHearts === level;
              const levelLabel = getHeartRatingLabel(level, lang);
              const ariaLabel = fr
                ? `Noter ${level} sur 5 cœurs — ${levelLabel}`
                : `Rate ${level} out of 5 hearts — ${levelLabel}`;

              return (
                <button
                  key={level}
                  type="button"
                  data-testid={`app-rating-heart-${level}`}
                  aria-label={ariaLabel}
                  aria-pressed={isSelected}
                  title={levelLabel}
                  disabled={saving}
                  onMouseEnter={() => setHoveredHearts(level)}
                  onFocus={() => setHoveredHearts(level)}
                  onBlur={() => setHoveredHearts(null)}
                  onClick={() => {
                    void handleSelectHeart(level);
                  }}
                  className="w-9 h-9 rounded-lg flex items-center justify-center transition-transform duration-150 hover:scale-115 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 cursor-pointer disabled:cursor-wait"
                >
                  <Heart
                    aria-hidden="true"
                    className={`w-5 h-5 transition-all duration-150 ${
                      filled
                        ? 'fill-red-500 text-red-500 drop-shadow-[0_0_6px_rgba(239,68,68,0.55)]'
                        : 'text-slate-400/80 hover:text-red-300'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Optional Country Selector (with flags + Other...) & Quick Link to Feedback */}
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <span
                  data-testid="app-rating-country-flag"
                  className="text-sm leading-none shrink-0"
                  aria-hidden="true"
                >
                  {getCountryFlag(resolvedCountry)}
                </span>
                <select
                  data-testid="app-rating-country"
                  aria-label={fr ? 'Votre pays (optionnel)' : 'Your country (optional)'}
                  value={countryChoice}
                  onChange={(e) => {
                    void handleCountryChoiceChange(e.target.value);
                  }}
                  className="w-full min-w-0 h-7 px-2 rounded-lg bg-slate-950/90 border border-white/15 text-[11px] font-semibold text-slate-200 focus:outline-none focus:border-rose-400 cursor-pointer"
                >
                  <option value="">{fr ? 'Pays (optionnel)' : 'Country (optional)'}</option>
                  {RATING_COUNTRY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {getCountryFlag(c)} {c}
                    </option>
                  ))}
                  <option value="Other">
                    🌐 {fr ? 'Autre...' : 'Other...'}
                  </option>
                </select>
              </div>

              {onOpenFeedback && (
                <button
                  type="button"
                  data-testid="app-rating-feedback-link"
                  onClick={() => {
                    soundFx.playTap();
                    if (countryChoice === 'Other' && customCountry.trim()) {
                      savePlayerCountry(customCountry.trim());
                    }
                    setOpen(false);
                    onOpenFeedback();
                  }}
                  className="h-7 px-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{fr ? 'Commenter' : 'Feedback'}</span>
                </button>
              )}
            </div>

            {countryChoice === 'Other' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  data-testid="app-rating-custom-country"
                  aria-label={fr ? 'Entrez votre pays' : 'Type your country'}
                  maxLength={64}
                  value={customCountry}
                  onChange={(e) => setCustomCountry(e.target.value)}
                  onBlur={() => {
                    void handleCommitCustomCountry();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCommitCustomCountry();
                    }
                  }}
                  placeholder={fr ? 'Ex. Irlande, Portugal...' : 'e.g. Ireland, Portugal...'}
                  className="flex-1 min-w-0 h-7 px-2 rounded-lg bg-slate-950/90 border border-rose-400/40 text-[11px] font-semibold text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-300"
                />
                <button
                  type="button"
                  data-testid="app-rating-save-country"
                  onClick={() => {
                    soundFx.playTap();
                    void handleCommitCustomCountry();
                  }}
                  aria-label={fr ? 'Enregistrer le pays' : 'Save country'}
                  className="h-7 px-2 rounded-lg bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/45 text-rose-100 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                >
                  <Check className="w-3 h-3" aria-hidden="true" />
                  <span>{countrySavedTick ? (fr ? 'OK' : 'OK') : fr ? 'OK' : 'Save'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
