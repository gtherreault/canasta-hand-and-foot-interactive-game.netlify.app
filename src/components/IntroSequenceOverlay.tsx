import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Language } from '../types/canasta';
import {
  INTRO_FINAL_AUTO_CONTINUE_MS,
  INTRO_LOGO_DURATION_MS,
  INTRO_LOGO_IMAGE_SRC,
  INTRO_LOGO_MESSAGES,
  INTRO_SLIDES,
  IntroStepState,
  getIntroAutoContinueLabel,
  getIntroContinueLabel,
  getIntroLabel,
  getIntroSkipLabel,
  getNextIntroStep,
  isFinalIntroSlide,
} from '../data/introSequence';

interface IntroSequenceOverlayProps {
  lang: Language;
  onComplete: () => void;
}

export const IntroSequenceOverlay: React.FC<IntroSequenceOverlayProps> = ({
  lang,
  onComplete,
}) => {
  const [step, setStep] = useState<IntroStepState>({ phase: 'logo', slideIndex: 0 });
  const [logoMsgIdx, setLogoMsgIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [autoSecondsLeft, setAutoSecondsLeft] = useState<number>(
    Math.ceil(INTRO_FINAL_AUTO_CONTINUE_MS / 1000)
  );

  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const logoMessages = INTRO_LOGO_MESSAGES[lang] ?? INTRO_LOGO_MESSAGES.en;

  // Go directly to the main app immediately (used by Skip, Continue, and 10s auto-enter)
  const handleEnterMainApp = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  }, []);

  // Preload all 5 showcase portraits while the introductory logo is visible so transitions are instant
  useEffect(() => {
    INTRO_SLIDES.forEach((slide) => {
      const img = new Image();
      img.src = slide.imageSrc;
    });
  }, []);

  // Rotate setup text lines during the introductory logo phase and auto-advance into Slide 1
  useEffect(() => {
    if (step.phase !== 'logo') return;

    const msgStepMs = Math.max(400, Math.floor(INTRO_LOGO_DURATION_MS / logoMessages.length));
    const msgInterval = window.setInterval(() => {
      setLogoMsgIdx((prev) => Math.min(logoMessages.length - 1, prev + 1));
    }, msgStepMs);

    const advanceTimer = window.setTimeout(() => {
      setStep((prev) => getNextIntroStep(prev));
    }, INTRO_LOGO_DURATION_MS);

    return () => {
      window.clearInterval(msgInterval);
      window.clearTimeout(advanceTimer);
    };
  }, [step.phase, logoMessages.length]);

  // Auto-advance through Gurus -> Experts -> Intermediates -> Beginners -> All 16 Players
  useEffect(() => {
    if (step.phase !== 'slides') return;
    if (isFinalIntroSlide(step.slideIndex)) return;

    const slide = INTRO_SLIDES[step.slideIndex];
    const timer = window.setTimeout(() => {
      setStep((prev) => getNextIntroStep(prev));
    }, slide.durationMs);

    return () => window.clearTimeout(timer);
  }, [step.phase, step.slideIndex]);

  // Final opening screen: automatically enter main app after 10 seconds if Continue/Skip is not pressed
  useEffect(() => {
    if (step.phase !== 'slides' || !isFinalIntroSlide(step.slideIndex)) return;

    const deadline = Date.now() + INTRO_FINAL_AUTO_CONTINUE_MS;
    setAutoSecondsLeft(Math.ceil(INTRO_FINAL_AUTO_CONTINUE_MS / 1000));

    const tickInterval = window.setInterval(() => {
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) {
        window.clearInterval(tickInterval);
        handleEnterMainApp();
      } else {
        setAutoSecondsLeft(Math.max(1, Math.ceil(remainingMs / 1000)));
      }
    }, 250);

    const autoEnterTimer = window.setTimeout(() => {
      handleEnterMainApp();
    }, INTRO_FINAL_AUTO_CONTINUE_MS);

    return () => {
      window.clearInterval(tickInterval);
      window.clearTimeout(autoEnterTimer);
    };
  }, [step.phase, step.slideIndex, handleEnterMainApp]);

  // Keyboard accessibility (Escape to skip directly, Enter/Space on final slide to continue, arrows to step)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleEnterMainApp();
        return;
      }
      if (step.phase === 'slides') {
        if (e.key === 'ArrowRight' && !isFinalIntroSlide(step.slideIndex)) {
          setStep((prev) => getNextIntroStep(prev));
        } else if (e.key === 'ArrowLeft' && step.slideIndex > 0) {
          setStep({ phase: 'slides', slideIndex: step.slideIndex - 1 });
        } else if ((e.key === 'Enter' || e.key === ' ') && isFinalIntroSlide(step.slideIndex)) {
          e.preventDefault();
          handleEnterMainApp();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleEnterMainApp, step.phase, step.slideIndex]);

  const currentSlide = INTRO_SLIDES[step.slideIndex] ?? INTRO_SLIDES[0];
  const isFinal = step.phase === 'slides' && isFinalIntroSlide(step.slideIndex);
  const continueLabel = getIntroContinueLabel(lang);
  const skipLabel = getIntroSkipLabel(lang);
  const autoContinueLabel = getIntroAutoContinueLabel(lang, autoSecondsLeft);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Canasta Hand and Foot Introduction"
      data-testid="intro-sequence-overlay"
      data-intro-phase={step.phase}
      data-intro-slide={step.phase === 'slides' ? currentSlide.id : 'logo'}
      className="fixed inset-0 z-[9999] h-[100dvh] w-full overflow-hidden flex flex-col items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+1rem)] bg-[#062415] bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#0c3822] via-[#062415] to-[#02120a]"
    >
      {/* Subtle card-table felt frame border */}
      <div className="absolute inset-0 pointer-events-none opacity-25 border-[12px] sm:border-[20px] border-emerald-950/70 rounded-[28px] sm:rounded-[36px] m-2 sm:m-5 shadow-inner" />

      {/* Top Bar: Quiet step index + Skip control */}
      <div className="relative z-10 w-full max-w-3xl flex items-center justify-between shrink-0 min-h-[44px]">
        <div className="font-mono-num text-xs font-semibold text-emerald-200/75 tracking-wide">
          {step.phase === 'slides'
            ? `${step.slideIndex + 1} / ${INTRO_SLIDES.length}`
            : ''}
        </div>
        <button
          type="button"
          onClick={handleEnterMainApp}
          aria-label={skipLabel}
          className="min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-bold text-emerald-100/80 hover:text-amber-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          {skipLabel}
        </button>
      </div>

      {/* Center Stage */}
      <div className="relative z-10 flex-1 min-h-0 w-full max-w-3xl flex flex-col items-center justify-center py-2">
        {step.phase === 'logo' ? (
          <div className="w-full max-w-sm sm:max-w-md flex flex-col items-center gap-5 text-center animate-intro-brick-drop">
            <div className="w-full rounded-3xl overflow-hidden border-2 border-amber-400/70 shadow-2xl shadow-black/90 bg-slate-950">
              {!failedImages[INTRO_LOGO_IMAGE_SRC] ? (
                <img
                  src={INTRO_LOGO_IMAGE_SRC}
                  alt="JG Interactive Gaming — Canasta Hand and Foot"
                  width={800}
                  height={533}
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, [INTRO_LOGO_IMAGE_SRC]: true }))
                  }
                  className="w-full h-auto block object-cover"
                />
              ) : (
                <div className="py-16 px-6 bg-gradient-to-br from-emerald-950 to-slate-950 text-amber-200 font-display text-2xl font-extrabold">
                  Canasta Hand &amp; Foot
                </div>
              )}
            </div>

            <div className="w-full space-y-2.5 px-1">
              <div className="text-xs sm:text-sm font-extrabold text-amber-300 tracking-wide drop-shadow-md">
                {logoMessages[logoMsgIdx] ?? logoMessages[0]}
              </div>
              <div className="w-full h-3.5 sm:h-4 rounded-full bg-slate-950/85 border border-amber-500/60 p-0.5 overflow-hidden shadow-inner">
                <div className="h-full w-full rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-400 shadow-lg shadow-amber-500/40 animate-intro-logo-bar" />
              </div>
            </div>
          </div>
        ) : (
          <div
            key={currentSlide.id}
            className="w-full h-full flex flex-col items-center justify-center animate-intro-slide-reveal"
          >
            {/* Full uncropped vertical portrait frame hugging exact image bounds */}
            <div className="flex-1 min-h-0 max-h-[min(60dvh,520px)] sm:max-h-[min(64dvh,580px)] max-w-full flex items-center justify-center">
              <div
                className={`rounded-2xl overflow-hidden border-2 ${currentSlide.borderAccentClass} shadow-2xl shadow-black/90 bg-slate-950/75 inline-flex items-center justify-center max-h-full max-w-full`}
              >
                {!failedImages[currentSlide.imageSrc] ? (
                  <img
                    src={currentSlide.imageSrc}
                    alt={currentSlide.alt}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [currentSlide.imageSrc]: true }))
                    }
                    className="max-h-[min(60dvh,520px)] sm:max-h-[min(64dvh,580px)] max-w-full w-auto h-auto object-contain block"
                  />
                ) : (
                  <div className="w-64 sm:w-80 h-80 flex items-center justify-center bg-gradient-to-b from-slate-900 to-emerald-950 px-6 text-center font-display text-2xl font-bold text-amber-200">
                    {getIntroLabel(currentSlide, lang)}
                  </div>
                )}
              </div>
            </div>

            {/* Text label clearly below the portrait */}
            <h1
              className={`mt-4 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-center ${currentSlide.accentClass} drop-shadow-md`}
            >
              {getIntroLabel(currentSlide, lang)}
            </h1>

            {/* Reserved action/progress zone so the layout stays completely steady */}
            <div className="mt-3 min-h-[76px] w-full max-w-xs flex flex-col items-center justify-center gap-2">
              {isFinal ? (
                <>
                  <button
                    type="button"
                    onClick={handleEnterMainApp}
                    className="w-full min-h-[52px] px-8 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-base sm:text-lg flex items-center justify-center gap-2 shadow-2xl shadow-amber-500/40 active:scale-95 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
                  >
                    <span>{continueLabel}</span>
                    <ChevronRight className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <div
                    data-testid="intro-auto-countdown"
                    className="text-xs font-semibold text-emerald-200/80 font-mono-num text-center"
                  >
                    {autoContinueLabel}
                  </div>
                </>
              ) : (
                <div
                  aria-hidden="true"
                  className="w-48 h-1.5 rounded-full bg-white/15 overflow-hidden"
                >
                  <div
                    key={`bar_${currentSlide.id}`}
                    className="h-full w-full rounded-full bg-amber-300/90 animate-intro-slide-bar"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Step Indicators (clickable to revisit any portrait) */}
      <div className="relative z-10 shrink-0 min-h-[40px] flex items-center justify-center gap-1">
        {step.phase === 'slides' &&
          INTRO_SLIDES.map((slide, idx) => {
            const active = idx === step.slideIndex;
            const visited = idx < step.slideIndex;
            const label = getIntroLabel(slide, lang);
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => setStep({ phase: 'slides', slideIndex: idx })}
                aria-label={label}
                aria-current={active ? 'step' : undefined}
                className="min-h-[40px] min-w-[36px] px-1.5 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-md"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all duration-300 ${
                    active
                      ? 'w-7 bg-amber-300'
                      : visited
                        ? 'w-3.5 bg-amber-300/45'
                        : 'w-2.5 bg-white/20 hover:bg-white/40'
                  }`}
                />
              </button>
            );
          })}
      </div>
    </div>
  );
};
