import React, { useState } from 'react';
import { Download, Share, PlusSquare, X, Compass, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../types/canasta';
import {
  IosShortcutMode,
  applyIosShortcutMode,
  getActiveIosShortcutMode,
} from '../utils/iosShortcutMode';

interface PWAInstallButtonProps {
  lang: Language;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [shortcutMode, setShortcutMode] = useState<IosShortcutMode>(() =>
    getActiveIosShortcutMode()
  );
  const fr = lang === 'fr';

  const handleSelectShortcutMode = (mode: IosShortcutMode) => {
    setShortcutMode(applyIosShortcutMode(mode));
  };

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="min-h-[40px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
      >
        <Download className="w-4 h-4" />
        {fr ? 'Installer l’app' : 'Install App'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setShortcutMode(getActiveIosShortcutMode());
            setShowIOSGuide(true);
          }}
          className="min-h-[40px] px-3.5 rounded-xl bg-amber-400/95 hover:bg-amber-300 active:scale-95 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {fr ? 'Installer iPhone' : 'Install on iOS'}
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm pt-[calc(env(safe-area-inset-top)+0.75rem)] px-0 pb-0 sm:p-4"
            onClick={() => setShowIOSGuide(false)}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-slate-700 p-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] sm:pb-5 text-slate-100 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-white">
                  {fr ? 'Raccourci iPhone / iPad' : 'iPhone / iPad Shortcut'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                  aria-label={fr ? 'Fermer' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Mode Selector: Open in Safari vs Full-Screen App */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectShortcutMode('safari')}
                  aria-pressed={shortcutMode === 'safari'}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    shortcutMode === 'safari'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Compass className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span>{fr ? 'Ouvrir dans Safari' : 'Open in Safari'}</span>
                  </div>
                  <div className="text-[10px] text-slate-300/90 mt-1 leading-snug">
                    {fr ? 'Fiable · garde vos connexions' : 'Reliable · keeps logins'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectShortcutMode('standalone')}
                  aria-pressed={shortcutMode === 'standalone'}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    shortcutMode === 'standalone'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Smartphone className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span>{fr ? 'App Plein Écran' : 'Full-Screen App'}</span>
                  </div>
                  <div className="text-[10px] text-slate-300/90 mt-1 leading-snug">
                    {fr ? 'Sans barre · lien public' : 'No toolbar · public link'}
                  </div>
                </button>
              </div>

              <div className="space-y-2.5 text-sm text-slate-300">
                <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-800/70">
                  <Share className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-white">1. </span>
                    {fr
                      ? 'Dans Safari, touchez le bouton Partager.'
                      : 'In Safari, tap the Share button.'}
                  </div>
                </div>
                <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-800/70">
                  <PlusSquare className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-white">2. </span>
                    {shortcutMode === 'safari'
                      ? fr
                        ? 'Touchez « Sur l’écran d’accueil » (désactivez « Ouvrir comme app web » si affiché), puis Ajouter.'
                        : 'Tap "Add to Home Screen" (turn OFF "Open as Web App" if shown), then Add.'
                      : fr
                        ? 'Touchez « Sur l’écran d’accueil » (laissez « Ouvrir comme app web » activé), puis Ajouter.'
                        : 'Tap "Add to Home Screen" (keep "Open as Web App" ON), then Add.'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-sm cursor-pointer"
              >
                {fr ? 'Compris' : 'Got it'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
