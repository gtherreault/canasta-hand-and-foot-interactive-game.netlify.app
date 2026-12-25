import React, { useState } from 'react';
import { Check, ExternalLink, Heart, Mail, Share2, Users, X } from 'lucide-react';
import { Language } from '../types/canasta';
import { JG_CONTACT_EMAIL, JG_FACEBOOK_GROUP_URL } from '../data/tableThemes';

interface CommunityModalProps {
  open: boolean;
  lang: Language;
  onClose: () => void;
}

export const CommunityModal: React.FC<CommunityModalProps> = ({ open, lang, onClose }) => {
  const [sharedFlash, setSharedFlash] = useState(false);

  if (!open) return null;
  const fr = lang === 'fr';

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

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={fr ? 'Communauté JG Interactive Gaming' : 'JG Interactive Gaming Community'}
        className="w-full max-w-md max-h-full rounded-2xl bg-slate-900 border border-white/15 shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/10 bg-slate-950/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-white truncate">
                JG Interactive Gaming
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {fr
                  ? 'Des jeux faits par des joueurs, pour les joueurs'
                  : 'Games made by Gamers, for Gamers'}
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

        <div className="p-4 overflow-y-auto space-y-3.5">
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

          {/* Support Development Card */}
          <div className="rounded-xl border border-amber-400/30 bg-amber-950/20 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-extrabold text-amber-200">
              <Heart className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {fr ? 'Soutenir le développement' : 'Support Development'}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {fr
                ? 'Ce jeu est créé avec passion et offert gratuitement. Vous souhaitez soutenir l’hébergement et les outils de développement ou nous écrire ?'
                : 'This game is built with passion and offered completely free. Want to help support hosting and development tools or reach out?'}
            </p>
            <a
              href={`mailto:${JG_CONTACT_EMAIL}?subject=${encodeURIComponent(
                fr ? 'Soutien · JG Interactive Gaming' : 'Support · JG Interactive Gaming'
              )}`}
              className="w-full min-h-[42px] px-4 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 font-extrabold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <Mail className="w-4 h-4 shrink-0" />
              <span>{JG_CONTACT_EMAIL}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
