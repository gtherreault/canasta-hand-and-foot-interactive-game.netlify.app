import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Heart, Mail, ShieldCheck, X } from 'lucide-react';
import { Language } from '../types/canasta';

export const SUPPORT_INTERAC_EMAIL = 'jginteractivegaming@gmail.com';

interface SupportDevelopmentModalProps {
  open: boolean;
  lang: Language;
  onClose: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback for iOS Safari / restricted iframe contexts
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const SupportDevelopmentModal: React.FC<SupportDevelopmentModalProps> = ({
  open,
  lang,
  onClose,
}) => {
  const fr = lang === 'fr';
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleCopyEmail = async () => {
    await copyTextToClipboard(SUPPORT_INTERAC_EMAIL);
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 2000);
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+1rem)]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="support-development-title"
        className="w-full max-w-md rounded-2xl bg-slate-900 border border-amber-400/35 shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/10 bg-slate-950/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Heart className="w-4 h-4 fill-amber-300/30" />
            </div>
            <h2
              id="support-development-title"
              className="font-display text-base sm:text-lg font-extrabold text-white truncate"
            >
              {fr ? 'Soutenir le développement' : 'Support Development'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={fr ? 'Fermer' : 'Close'}
            className="min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-sm text-slate-200 leading-relaxed">
            {fr
              ? 'Vous aimez le jeu ? Vous pouvez envoyer un pourboire volontaire par Virement Interac à :'
              : 'Enjoying the game? You can send a voluntary tip via Interac e-Transfer to:'}
          </p>

          <div className="rounded-xl bg-slate-950/85 border border-amber-400/35 px-3.5 py-3 flex items-center justify-center gap-2">
            <Mail className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="font-mono-num text-sm sm:text-base font-extrabold text-amber-200 select-all break-all text-center">
              {SUPPORT_INTERAC_EMAIL}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyEmail()}
            className={`w-full min-h-[46px] px-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] ${
              copied
                ? 'bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-950/40'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg shadow-amber-950/40'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{fr ? 'Copié !' : 'Copied!'}</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{fr ? "Copier l'adresse courriel" : 'Copy Email Address'}</span>
              </>
            )}
          </button>

          <div className="rounded-xl bg-emerald-950/40 border border-emerald-400/30 px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-semibold text-emerald-200 text-center">
            <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <span>
              {fr
                ? 'Le dépôt automatique est activé — aucune question de sécurité requise !'
                : 'Autodeposit is active — no security question needed!'}
            </span>
          </div>

          <p className="text-[11px] sm:text-xs text-slate-400 text-center leading-relaxed">
            {fr
              ? "Fonctionne depuis n'importe quelle application bancaire canadienne (AccèsD Desjardins, RBC, TD, BMO, Banque Nationale, etc.)."
              : 'Works from any Canadian banking app (Desjardins AccèsD, RBC, TD, BMO, National Bank, etc.).'}
          </p>
        </div>

        <div className="px-4 py-3 border-t border-white/10 bg-slate-950/75">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[42px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-slate-100 font-bold text-sm cursor-pointer transition-colors"
          >
            {fr ? 'Fermer' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
