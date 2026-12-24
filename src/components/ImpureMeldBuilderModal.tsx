import React, { useMemo, useRef, useState } from 'react';
import { Check, Hand, Sparkles, X } from 'lucide-react';
import { Card, Language, Rank } from '../types/canasta';
import { getCardPoints, isWildCard, RANK_ORDER } from '../engine/canastaRules';
import { PlayingCard } from './PlayingCard';

interface ImpureMeldBuilderModalProps {
  selectedNaturals: Card[];
  availableWilds: Card[];
  initialAssignments: Record<string, Rank>;
  isOpened: boolean;
  openingThreshold: number;
  lang: Language;
  onCancel: () => void;
  onConfirm: (finalCardIds: string[], wildAssignments: Record<string, Rank>) => void;
}

interface DragState {
  card: Card;
  x: number;
  y: number;
  overTarget: Rank | 'TRAY' | null;
}

export const ImpureMeldBuilderModal: React.FC<ImpureMeldBuilderModalProps> = ({
  selectedNaturals,
  availableWilds,
  initialAssignments,
  isOpened,
  openingThreshold,
  lang,
  onCancel,
  onConfirm,
}) => {
  const fr = lang === 'fr';
  const [assignments, setAssignments] = useState<Record<string, Rank>>(initialAssignments);
  const [pickedWildId, setPickedWildId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const naturalGroups = useMemo(() => {
    const map = new Map<Rank, Card[]>();
    for (const c of selectedNaturals) {
      if (isWildCard(c)) continue;
      const list = map.get(c.rank) || [];
      list.push(c);
      map.set(c.rank, list);
    }
    return Array.from(map.entries()).sort((a, b) => RANK_ORDER[a[0]] - RANK_ORDER[b[0]]);
  }, [selectedNaturals]);

  const placedWildIds = useMemo(() => new Set(Object.keys(assignments)), [assignments]);
  const trayWilds = useMemo(
    () => availableWilds.filter((w) => !placedWildIds.has(w.id)),
    [availableWilds, placedWildIds]
  );

  const canPlaceWildOnRank = (wildId: string, rank: Rank): { ok: boolean; reason?: string } => {
    const group = naturalGroups.find(([r]) => r === rank);
    if (!group) return { ok: false };
    const naturalsCount = group[1].length;
    const currentWildIds = Object.entries(assignments)
      .filter(([id, r]) => r === rank && id !== wildId)
      .map(([id]) => id);
    const nextWildCount = currentWildIds.length + 1;
    if (nextWildCount > 3) {
      return {
        ok: false,
        reason: fr ? 'Maximum 3 wilds par Canasta Impure.' : 'Maximum 3 wilds per Impure Canasta.',
      };
    }
    if (nextWildCount >= naturalsCount) {
      return {
        ok: false,
        reason: fr
          ? `Il faut toujours plus de ${rank} naturels que de wilds.`
          : `Natural ${rank}s must always outnumber wild cards.`,
      };
    }
    return { ok: true };
  };

  const assignWildToRank = (wildId: string, rank: Rank) => {
    const check = canPlaceWildOnRank(wildId, rank);
    if (!check.ok) {
      if (check.reason) setErrorNote(check.reason);
      return;
    }
    setErrorNote(null);
    setAssignments((prev) => ({ ...prev, [wildId]: rank }));
    setPickedWildId(null);
  };

  const unassignWild = (wildId: string) => {
    setErrorNote(null);
    setAssignments((prev) => {
      const next = { ...prev };
      delete next[wildId];
      return next;
    });
    setPickedWildId(null);
  };

  const detectDropTarget = (clientX: number, clientY: number): Rank | 'TRAY' | null => {
    const els = document.elementsFromPoint(clientX, clientY);
    for (const el of els) {
      const target = (el as HTMLElement).closest?.('[data-builder-drop-rank]') as HTMLElement | null;
      if (target) {
        const val = target.getAttribute('data-builder-drop-rank');
        if (val === 'TRAY') return 'TRAY';
        if (val) return val as Rank;
      }
    }
    return null;
  };

  const handleWildPointerDown = (card: Card, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    dragStartRef.current = { x: startX, y: startY, moved: false };

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!dragStartRef.current?.moved && Math.hypot(dx, dy) < 8) return;
      if (dragStartRef.current) dragStartRef.current.moved = true;
      const overTarget = detectDropTarget(ev.clientX, ev.clientY);
      setDrag({ card, x: ev.clientX, y: ev.clientY, overTarget });
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      const moved = dragStartRef.current?.moved ?? false;
      dragStartRef.current = null;
      setDrag(null);

      if (!moved) {
        // Short tap toggles quick tap-to-place mode
        if (assignments[card.id]) {
          unassignWild(card.id);
        } else {
          setPickedWildId((prev) => (prev === card.id ? null : card.id));
        }
        return;
      }

      const drop = detectDropTarget(ev.clientX, ev.clientY);
      if (drop === 'TRAY') {
        unassignWild(card.id);
      } else if (drop) {
        assignWildToRank(card.id, drop);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Compute live validation & score summary
  const summary = useMemo(() => {
    let pureCount = 0;
    let impureCount = 0;
    let allGroupsValid = naturalGroups.length > 0;
    let totalPoints = selectedNaturals.reduce((s, c) => s + getCardPoints(c), 0);

    for (const w of availableWilds) {
      if (assignments[w.id]) totalPoints += getCardPoints(w);
    }

    const groupStatus = naturalGroups.map(([rank, nats]) => {
      const assignedWilds = availableWilds.filter((w) => assignments[w.id] === rank);
      const total = nats.length + assignedWilds.length;
      const valid =
        total >= 3 &&
        nats.length >= 2 &&
        assignedWilds.length <= 3 &&
        assignedWilds.length < nats.length;
      if (!valid) allGroupsValid = false;
      const isImpure = assignedWilds.length > 0;
      if (valid) {
        if (isImpure) impureCount += 1;
        else pureCount += 1;
      }
      return { rank, nats, assignedWilds, valid, isImpure };
    });

    const meetsOpening = isOpened || (pureCount >= 1 && impureCount >= 1 && totalPoints >= openingThreshold);
    const hasAtLeastOneImpure = impureCount >= 1;
    const canConfirm = allGroupsValid && meetsOpening && (isOpened ? hasAtLeastOneImpure || Object.keys(assignments).length === 0 : true);

    return {
      groupStatus,
      pureCount,
      impureCount,
      totalPoints,
      allGroupsValid,
      meetsOpening,
      canConfirm,
    };
  }, [naturalGroups, availableWilds, assignments, selectedNaturals, isOpened, openingThreshold]);

  const handleConfirm = () => {
    if (!summary.canConfirm) return;
    const finalCardIds = [
      ...selectedNaturals.map((c) => c.id),
      ...availableWilds.filter((w) => Boolean(assignments[w.id])).map((w) => w.id),
    ];
    onConfirm(finalCardIds, assignments);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-2xl bg-gradient-to-b from-emerald-950 to-slate-950 border border-emerald-400/45 shadow-2xl overflow-hidden flex flex-col max-h-full">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-950/80 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" />
              {!isOpened
                ? fr
                  ? 'Créer vos Canastas initiales'
                  : 'Build Initial Canastas'
                : fr
                  ? 'Créer une Canasta Impure'
                  : 'Create Impure Canasta'}
            </h3>
            <p className="text-[11px] text-emerald-200/85 mt-0.5 leading-snug">
              {fr
                ? 'Glissez un wild à côté de 2 cartes naturelles ou plus pour créer votre Canasta Impure.'
                : 'Drag a wild card beside 2 or more natural cards to create your Impure Canasta.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Opening / Points Checklist */}
        <div className="px-4 py-2 bg-slate-900/70 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded-md font-bold ${
                summary.pureCount >= 1
                  ? 'bg-yellow-300 text-slate-950'
                  : 'bg-yellow-200/15 text-yellow-200 border border-yellow-200/40'
              }`}
            >
              Pure: {summary.pureCount}
              {!isOpened ? '/1+' : ''}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md font-bold ${
                summary.impureCount >= 1
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-emerald-300/15 text-emerald-200 border border-emerald-300/40'
              }`}
            >
              Impure: {summary.impureCount}
              {!isOpened ? '/1+' : ''}
            </span>
          </div>
          <div
            className={`font-extrabold ${
              isOpened || summary.totalPoints >= openingThreshold
                ? 'text-emerald-300'
                : 'text-amber-300'
            }`}
          >
            {summary.totalPoints}
            {!isOpened ? ` / ${openingThreshold}` : ''} pts
          </div>
        </div>

        {/* Natural Groups Felt Area — Drop Wild Cards Beside Any Group */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
          {summary.groupStatus.map(({ rank, nats, assignedWilds, valid, isImpure }) => {
            const isHovered = drag?.overTarget === rank;
            const boxStyle = isHovered
              ? 'bg-emerald-400/25 border-emerald-300 ring-2 ring-emerald-300'
              : isImpure
                ? 'bg-emerald-300/15 border-emerald-300/60'
                : valid
                  ? 'bg-yellow-200/15 border-yellow-200/55'
                  : 'bg-slate-900/75 border-amber-400/60';

            return (
              <div
                key={rank}
                data-builder-drop-rank={rank}
                onClick={() => {
                  if (pickedWildId) assignWildToRank(pickedWildId, rank);
                }}
                className={`rounded-2xl border-2 p-2.5 transition-all ${boxStyle} ${
                  pickedWildId ? 'cursor-pointer' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                  <span className="font-extrabold text-white font-mono-num">
                    {rank}s ({nats.length + assignedWilds.length})
                  </span>
                  <span
                    className={`text-[10px] font-extrabold uppercase tracking-wide px-1.5 py-0.5 rounded ${
                      isImpure
                        ? 'bg-emerald-400 text-slate-950'
                        : valid
                          ? 'bg-yellow-300 text-slate-950'
                          : 'bg-amber-400/25 text-amber-200'
                    }`}
                  >
                    {isImpure
                      ? fr
                        ? 'Impur'
                        : 'Impure'
                      : valid
                        ? fr
                          ? 'Pur'
                          : 'Pure'
                        : fr
                          ? 'Glissez 1 wild ici'
                          : 'Drag 1 wild here'}
                  </span>
                </div>

                {/* Cards laid side-by-side + live Drop Zone right beside them */}
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center">
                    {nats.map((c, idx) => (
                      <PlayingCard key={c.id} card={c} size="md" overlap={idx > 0} />
                    ))}
                  </div>

                  {/* Placed wild cards sitting directly beside the natural cards */}
                  {assignedWilds.map((w) => (
                    <div key={w.id} className="relative">
                      <PlayingCard
                        card={w}
                        size="md"
                        touchDragEnabled
                        isDragging={drag?.card.id === w.id}
                        pairedBadge="IMP"
                        onPointerDown={(e) => handleWildPointerDown(w, e)}
                      />
                    </div>
                  ))}

                  {/* Drop slot right beside the group */}
                  {assignedWilds.length < 3 && assignedWilds.length + 1 < nats.length && (
                    <div
                      className={`w-12 h-[68px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center px-1 transition-all ${
                        isHovered || pickedWildId
                          ? 'border-emerald-300 bg-emerald-400/25 text-emerald-100 scale-105'
                          : 'border-white/25 bg-slate-950/40 text-slate-400'
                      }`}
                    >
                      <span className="text-sm font-black leading-none">+</span>
                      <span className="text-[9px] font-bold leading-tight mt-0.5">
                        {fr ? 'Wild' : 'Wild'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {errorNote && (
            <div className="rounded-xl bg-rose-950/85 border border-rose-400/60 px-3 py-1.5 text-xs font-bold text-rose-200">
              {errorNote}
            </div>
          )}
        </div>

        {/* Wild Card Tray — Choose & Drag Your Desired Wild Card */}
        <div
          data-builder-drop-rank="TRAY"
          className={`px-4 py-3 bg-slate-950/90 border-t border-white/15 space-y-2 transition-colors ${
            drag?.overTarget === 'TRAY' ? 'bg-slate-900 ring-2 ring-inset ring-amber-400/60' : ''
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span className="font-bold flex items-center gap-1.5">
              <Hand className="w-3.5 h-3.5 text-amber-300" />
              {fr
                ? 'Vos cartes wild (glissez à côté d’un groupe) :'
                : 'Your wild cards (drag beside a group above):'}
            </span>
            {pickedWildId && (
              <span className="text-emerald-300 font-bold">
                {fr ? 'Touchez un groupe ↑' : 'Tap a group ↑'}
              </span>
            )}
          </div>

          {trayWilds.length === 0 ? (
            <div className="text-[11px] text-slate-400 py-2 text-center border border-dashed border-white/15 rounded-xl">
              {fr
                ? 'Tous vos wilds sont placés (glissez-en un ici pour le retirer).'
                : 'All wild cards placed (drag one back here or tap it to remove).'}
            </div>
          ) : (
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pt-2 pb-1">
              {trayWilds.map((w) => (
                <div key={w.id} className="flex flex-col items-center gap-1 shrink-0">
                  <PlayingCard
                    card={w}
                    size="md"
                    selected={pickedWildId === w.id}
                    touchDragEnabled
                    isDragging={drag?.card.id === w.id}
                    onPointerDown={(e) => handleWildPointerDown(w, e)}
                  />
                  <span className="text-[10px] font-mono-num font-bold text-amber-300">
                    +{getCardPoints(w)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Footer Action Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs sm:text-sm cursor-pointer"
            >
              {fr ? 'Annuler' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!summary.canConfirm}
              className={`min-h-[44px] rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all ${
                summary.canConfirm
                  ? 'bg-emerald-400 hover:bg-emerald-300 active:scale-[0.98] text-slate-950 cursor-pointer'
                  : 'bg-slate-800 text-slate-500 border border-white/10 cursor-not-allowed'
              }`}
            >
              <Check className="w-4 h-4" />
              {fr ? 'Étaler sur la table' : 'Place on Table'}
            </button>
          </div>
        </div>
      </div>

      {/* Floating Lifted Ghost Card Following Thumb / Cursor */}
      {drag && (
        <div
          className="fixed z-[80] pointer-events-none -translate-x-1/2 -translate-y-1/2 rotate-3 scale-110 drop-shadow-2xl"
          style={{ left: drag.x, top: drag.y }}
        >
          <PlayingCard card={drag.card} size="md" selected />
        </div>
      )}
    </div>
  );
};
