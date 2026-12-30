import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ExternalLink,
  Heart,
  Mail,
  MessageSquare,
  Send,
  Share2,
  User,
  Users,
  X,
} from 'lucide-react';
import { Language } from '../types/canasta';
import { JG_FACEBOOK_GROUP_URL } from '../data/tableThemes';
import {
  ADMIN_FEEDBACK_EMAIL,
  FeedbackCategory,
  POPULAR_COUNTRIES,
  buildFeedbackMailtoHref,
  submitPlayerFeedback,
  validateFeedbackInput,
} from '../data/feedback';
import {
  HeartCount,
  getCountryFlag,
  getHeartRatingLabel,
  readLocalUserHeartRating,
  readSavedPlayerCountry,
  savePlayerCountry,
  submitUserHeartRating,
} from '../data/appRatings';

export interface FeedbackModalProps {
  open: boolean;
  lang: Language;
  defaultName?: string;
  defaultEmail?: string;
  onClose: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  open,
  lang,
  defaultName = '',
  defaultEmail = '',
  onClose,
}) => {
  const fr = lang === 'fr';
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [countryChoice, setCountryChoice] = useState<string>(() => {
    const saved = readSavedPlayerCountry();
    if (!saved) return 'Canada';
    return POPULAR_COUNTRIES.includes(saved) && saved !== 'Other' ? saved : 'Other';
  });
  const [customCountry, setCustomCountry] = useState<string>(() => {
    const saved = readSavedPlayerCountry();
    return saved && (!POPULAR_COUNTRIES.includes(saved) || saved === 'Other') ? saved : '';
  });
  const [heartRating, setHeartRating] = useState<HeartCount | null>(() => readLocalUserHeartRating());
  const [category, setCategory] = useState<FeedbackCategory>('suggestion');
  const [message, setMessage] = useState('');
  const [activeTab, setActiveTab] = useState<'feedback' | 'community'>('feedback');
  const [sharedFlash, setSharedFlash] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      if (!name.trim() && defaultName.trim()) {
        setName(defaultName.trim());
      }
      if (!email.trim() && defaultEmail.trim()) {
        setEmail(defaultEmail.trim());
      }
      const savedCountry = readSavedPlayerCountry();
      if (savedCountry) {
        if (POPULAR_COUNTRIES.includes(savedCountry) && savedCountry !== 'Other') {
          setCountryChoice(savedCountry);
        } else {
          setCountryChoice('Other');
          setCustomCountry(savedCountry);
        }
      }
      setHeartRating(readLocalUserHeartRating());
      setErrorText(null);
      setSubmitted(false);
      setActiveTab('feedback');
      setSharedFlash(false);
    }
  }, [open, defaultName, defaultEmail]);

  if (!open) return null;

  const handleShareGame = async () => {
    if (typeof window === 'undefined') return;
    const shareUrl = window.location.origin;
    const title = 'Canasta · Hand & Foot (Rimouski Rules)';
    const text = fr
      ? 'Venez jouer au Canasta Hand & Foot (Règles de Rimouski) — solo contre des bots ou en ligne entre amis !'
      : 'Come play Canasta Hand & Foot (Rimouski Rules) — solo vs. bots or online with friends!';
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url: shareUrl });
        setSharedFlash(true);
        window.setTimeout(() => setSharedFlash(false), 2200);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareUrl).then(() => {
        setSharedFlash(true);
        window.setTimeout(() => setSharedFlash(false), 2200);
      });
    }
  };

  const resolvedCountry =
    countryChoice === 'Other' ? customCountry.trim() : countryChoice;

  const categories: { id: FeedbackCategory; label: string }[] = fr
    ? [
        { id: 'suggestion', label: 'Suggestion' },
        { id: 'bug', label: 'Problème' },
        { id: 'compliment', label: 'Bravo' },
        { id: 'question', label: 'Question' },
      ]
    : [
        { id: 'suggestion', label: 'Suggestion' },
        { id: 'bug', label: 'Bug' },
        { id: 'compliment', label: 'Compliment' },
        { id: 'question', label: 'Question' },
      ];

  const translateValidationError = (code: string): string => {
    if (code === 'name_required') {
      return fr ? 'Veuillez entrer votre nom.' : 'Please enter your name.';
    }
    if (code === 'invalid_email') {
      return fr
        ? 'Adresse courriel invalide (ou laissez le champ vide).'
        : 'Please enter a valid email address (or leave it blank).';
    }
    if (code === 'country_required') {
      return fr ? 'Veuillez indiquer votre pays.' : 'Please enter your country.';
    }
    if (code === 'message_too_short') {
      return fr
        ? 'Veuillez écrire au moins 5 caractères.'
        : 'Please write at least 5 characters.';
    }
    return fr
      ? 'Impossible d’envoyer votre commentaire pour le moment.'
      : 'Could not submit your feedback right now.';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    const check = validateFeedbackInput({
      name,
      email,
      country: resolvedCountry,
      category,
      message,
      appLang: lang,
    });
    if (!check.ok) {
      setErrorText(translateValidationError(check.errorCode));
      return;
    }

    setSubmitting(true);
    try {
      await submitPlayerFeedback(check.sanitized);
      savePlayerCountry(check.sanitized.country);
      if (heartRating !== null) {
        await submitUserHeartRating(heartRating, lang, check.sanitized.country);
      }
      setSubmitted(true);
      setMessage('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setErrorText(
        msg.includes('permission') || msg.includes('auth')
          ? fr
            ? 'Connexion requise pour envoyer le formulaire. Vous pouvez aussi utiliser le bouton Courriel ci-dessous.'
            : 'Unable to connect right now. You can also use the Email button below.'
          : translateValidationError(msg)
      );
    } finally {
      setSubmitting(false);
    }
  };

  const mailtoHref = buildFeedbackMailtoHref(
    {
      name,
      email,
      country: resolvedCountry,
      category,
      message,
    },
    lang
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm pt-[calc(env(safe-area-inset-top)+0.75rem)] px-0 pb-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={fr ? 'Commentaires et Communauté' : 'Feedback & Community'}
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-emerald-400/35 p-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] sm:pb-5 text-slate-100 shadow-2xl space-y-4 max-h-full sm:max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
              {activeTab === 'community' ? (
                <Users className="w-5 h-5 text-sky-300" />
              ) : (
                <MessageSquare className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                {fr ? 'Commentaires & Communauté' : 'Feedback & Community'}
              </h2>
              <p className="text-xs text-slate-400">
                {activeTab === 'community'
                  ? fr
                    ? 'JG Interactive Gaming — Des jeux faits par des joueurs, pour les joueurs'
                    : 'JG Interactive Gaming — Games made by Gamers, for Gamers'
                  : fr
                    ? 'Partagez vos idées ou signalez un problème au créateur'
                    : 'Share your thoughts or report an issue directly to the creator'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={fr ? 'Fermer' : 'Close'}
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Merged Feedback / Community Tab Switcher */}
        <div
          role="tablist"
          aria-label={fr ? 'Sections commentaires et communauté' : 'Feedback and community sections'}
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950/80 border border-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'feedback'}
            data-testid="feedback-tab-btn"
            onClick={() => setActiveTab('feedback')}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'feedback'
                ? 'bg-emerald-500/25 border border-emerald-400/60 text-emerald-200 shadow-sm'
                : 'border border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{fr ? 'Commentaires' : 'Feedback'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'community'}
            data-testid="community-tab-btn"
            onClick={() => setActiveTab('community')}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'community'
                ? 'bg-sky-500/25 border border-sky-400/60 text-sky-200 shadow-sm'
                : 'border border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{fr ? 'Communauté' : 'Community'}</span>
          </button>
        </div>

        {activeTab === 'community' ? (
          <div data-testid="feedback-community-panel" className="space-y-3.5">
            {/* Facebook Group Card */}
            <div className="rounded-xl border border-sky-400/35 bg-sky-950/30 p-3.5 space-y-2.5">
              <div className="text-sm font-extrabold text-white">
                {fr ? 'Rejoignez notre groupe Facebook' : 'Join our Facebook Group'}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {fr
                  ? 'Partagez vos cartes de pointage, trouvez des partenaires pour vos tournois multijoueur, et proposez vos idées de nouvelles fonctions.'
                  : 'Share your match scorecards, find friends for multiplayer tournaments, and vote on upcoming game features.'}
              </p>
              <a
                href={JG_FACEBOOK_GROUP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  {fr ? 'Ouvrir le groupe JG Interactive Gaming' : 'Open JG Interactive Gaming Group'}
                </span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            </div>

            {/* Share Game with Friends */}
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/25 p-3.5 space-y-2.5">
              <div className="text-sm font-extrabold text-white">
                {fr ? 'Partager le jeu avec vos amis' : 'Share the Game with Friends'}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {fr
                  ? '100 % gratuit, sans publicité — jouable sur iPhone, iPad et ordinateur.'
                  : '100% free with zero ads — playable on iPhone, iPad, and desktop.'}
              </p>
              <button
                type="button"
                onClick={() => void handleShareGame()}
                className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {sharedFlash ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{fr ? 'Lien partagé / copié !' : 'Link Shared / Copied!'}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>{fr ? 'Partager le lien du jeu' : 'Share Game Link'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : submitted ? (
          <div className="rounded-2xl bg-emerald-950/60 border border-emerald-400/50 p-5 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-300">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-white">
              {fr ? 'Merci pour votre commentaire !' : 'Thank you for your feedback!'}
            </h3>
            <p className="text-xs sm:text-sm text-emerald-100/85">
              {fr
                ? 'Votre message a bien été enregistré pour le créateur du jeu.'
                : 'Your message has been logged for the game creator to read.'}
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-white cursor-pointer"
              >
                {fr ? 'Envoyer un autre message' : 'Send Another'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                {fr ? 'Fermer' : 'Done'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Name & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-emerald-300" />
                  {fr ? 'Nom *' : 'Name *'}
                </span>
                <input
                  type="text"
                  maxLength={60}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={fr ? 'Votre nom' : 'Your name'}
                  className="w-full rounded-xl bg-slate-950/80 border border-white/15 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-sky-300" />
                  {fr ? 'Courriel (optionnel)' : 'Email (optional)'}
                </span>
                <input
                  type="email"
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl bg-slate-950/80 border border-white/15 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </label>
            </div>

            {/* Country & Optional 1-5 Heart Rating */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <span className="text-sm leading-none" aria-hidden="true">
                    {getCountryFlag(resolvedCountry)}
                  </span>
                  {fr ? 'Pays *' : 'Country *'}
                </span>
                <select
                  value={countryChoice}
                  onChange={(e) => setCountryChoice(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-white/15 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-400"
                >
                  {POPULAR_COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c === 'Other'
                        ? `🌐 ${fr ? 'Autre...' : 'Other...'}`
                        : `${getCountryFlag(c)} ${c}`}
                    </option>
                  ))}
                </select>
              </label>

              {countryChoice === 'Other' ? (
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <span className="text-sm leading-none" aria-hidden="true">
                      {getCountryFlag(customCountry)}
                    </span>
                    {fr ? 'Précisez votre pays *' : 'Enter your country *'}
                  </span>
                  <input
                    type="text"
                    maxLength={64}
                    required
                    value={customCountry}
                    onChange={(e) => setCustomCountry(e.target.value)}
                    placeholder={fr ? 'ex. Irlande' : 'e.g. Ireland'}
                    className="w-full rounded-xl bg-slate-950/80 border border-white/15 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                </label>
              ) : (
                <div className="space-y-1">
                  <span className="text-xs font-bold text-slate-300 flex items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1.5">
                      <Heart className="w-3.5 h-3.5 text-red-400 fill-red-500" />
                      {fr ? 'Votre note (optionnel)' : 'Game rating (optional)'}
                    </span>
                    {heartRating && (
                      <span className="text-[11px] font-bold text-rose-300">
                        {getHeartRatingLabel(heartRating, lang)}
                      </span>
                    )}
                  </span>
                  <div
                    role="group"
                    aria-label={fr ? 'Évaluer le jeu de 1 à 5 cœurs rouges' : 'Rate this game from 1 to 5 red hearts'}
                    className="h-[42px] rounded-xl bg-slate-950/80 border border-white/15 px-2.5 flex items-center justify-between"
                  >
                    {([1, 2, 3, 4, 5] as const).map((lvl) => {
                      const filled = heartRating !== null && lvl <= heartRating;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          aria-label={
                            fr
                              ? `Noter ${lvl} sur 5 cœurs`
                              : `Rate ${lvl} out of 5 hearts`
                          }
                          aria-pressed={heartRating === lvl}
                          onClick={() => setHeartRating(lvl)}
                          className="w-8 h-8 rounded-lg flex items-center justify-center hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                        >
                          <Heart
                            aria-hidden="true"
                            className={`w-4 h-4 ${
                              filled
                                ? 'fill-red-500 text-red-500'
                                : 'text-slate-500 hover:text-red-300'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Category */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-300">
                {fr ? 'Type de commentaire' : 'Topic'}
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      category === c.id
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-slate-950/60 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Message */}
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span>{fr ? 'Votre message *' : 'Your Message *'}</span>
                <span className="font-mono-num text-[11px] text-slate-400">
                  {message.length} / 1500
                </span>
              </div>
              <textarea
                rows={4}
                maxLength={1500}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  fr
                    ? 'Écrivez vos commentaires, idées d’amélioration ou bugs rencontrés...'
                    : 'Write your comments, ideas, or any issues you noticed...'
                }
                className="w-full rounded-xl bg-slate-950/80 border border-white/15 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 resize-y"
              />
            </label>

            {errorText && (
              <div className="rounded-xl bg-rose-950/70 border border-rose-400/50 px-3.5 py-2 text-xs font-semibold text-rose-200">
                {errorText}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 active:scale-[0.98] text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
              >
                <Send className="w-4 h-4" />
                {submitting
                  ? fr
                    ? 'Envoi en cours...'
                    : 'Sending...'
                  : fr
                    ? 'Envoyer le commentaire'
                    : 'Submit Feedback'}
              </button>

              <a
                href={mailtoHref}
                className="min-h-[48px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-slate-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all"
                title={ADMIN_FEEDBACK_EMAIL}
              >
                <Mail className="w-4 h-4 text-sky-300" />
                {fr ? 'Envoyer par courriel' : 'Send by Email'}
              </a>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
