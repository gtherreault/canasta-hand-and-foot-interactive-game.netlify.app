import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { GameState, Language, Player } from '../types/canasta';
import { getActivePile, isThreeCard, sortCards } from '../engine/canastaRules';
import { PlayerAvatar } from './PlayerAvatar';
import { PlayingCard } from './PlayingCard';

export type PassAndPlayHandoffState =
  | {
      reason: 'TURN';
      targetSeatIndex: 0 | 1 | 2 | 3;
      lastActionText?: string;
    }
  | {
      reason: 'GO_OUT_ASK';
      targetSeatIndex: 0 | 1 | 2 | 3;
      requesterSeatIndex: 0 | 1 | 2 | 3;
      requesterName: string;
      pendingFinish?: { kind: 'meld'; mode: 'new' | 'extend' } | { kind: 'extend'; meldId: string };
    }
  | {
      reason: 'GO_OUT_REPLY';
      targetSeatIndex: 0 | 1 | 2 | 3;
      partnerName: string;
      approved: boolean;
      pendingFinish?: { kind: 'meld'; mode: 'new' | 'extend' } | { kind: 'extend'; meldId: string };
    };

interface PassAndPlayShieldProps {
  handoff: PassAndPlayHandoffState;
  game: GameState;
  lang: Language;
  onConfirmReady: () => void;
  onPartnerGoOutAnswer: (approved: boolean) => void;
}

export const PassAndPlayShield: React.FC<PassAndPlayShieldProps> = ({
  handoff,
  game,
  lang,
  onConfirmReady,
  onPartnerGoOutAnswer,
}) => {
  const fr = lang === 'fr';
  const [partnerUnlockedCards, setPartnerUnlockedCards] = useState(false);

  useEffect(() => {
    setPartnerUnlockedCards(false);
  }, [handoff.reason, handoff.targetSeatIndex]);

  const targetPlayer: Player | undefined = game.players[handoff.targetSeatIndex];
  if (!targetPlayer) return null;

  const teamName =
    targetPlayer.teamId === 'team1'
      ? game.teamNames?.team1 || (fr ? 'Équipe 1' : 'Team 1')
      : game.teamNames?.team2 || (fr ? 'Équipe 2' : 'Team 2');

  const isOrangeTeam = targetPlayer.teamId === 'team1';
  const partnerActiveCards =
    handoff.reason === 'GO_OUT_ASK' ? sortCards(getActivePile(targetPlayer), 'asc') : [];
  const partnerThreeCount = partnerActiveCards.filter(isThreeCard).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={fr ? `Passez l'appareil à ${targetPlayer.name}` : `Pass device to ${targetPlayer.name}`}
      className="fixed inset-0 z-[75] bg-slate-950/98 backdrop-blur-xl flex flex-col items-center justify-center px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-center"
    >
      <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 border border-emerald-400/35 shadow-2xl p-6 space-y-5">
        {/* Top Privacy Badge */}
        <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide uppercase text-emerald-300">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            {fr ? 'Mode Passer & Jouer · Mains Masquées' : 'Pass & Play · Cards Hidden'}
          </span>
        </div>

        {/* Target Player Avatar & Name */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="p-1.5 rounded-full bg-slate-900 border-2 border-amber-400/60 shadow-lg">
            <PlayerAvatar player={targetPlayer} size="lg" active />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400 flex items-center justify-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {handoff.reason === 'GO_OUT_REPLY'
                  ? fr
                    ? 'Redonnez l’appareil à'
                    : 'Pass device back to'
                  : fr
                    ? 'Passez l’appareil à'
                    : 'Pass device to'}
              </span>
            </div>
            <h2 className="font-display text-3xl font-black text-white mt-0.5 tracking-tight">
              {targetPlayer.name}
            </h2>
            <div
              className={`text-xs font-extrabold mt-0.5 ${
                isOrangeTeam ? 'text-orange-300' : 'text-purple-300'
              }`}
            >
              {teamName} · {fr ? `Manche ${game.roundNumber}/${game.maxRounds}` : `Round ${game.roundNumber}/${game.maxRounds}`}
            </div>
          </div>
        </div>

        {/* Context Content */}
        {handoff.reason === 'TURN' && (
          <>
            {handoff.lastActionText && (
              <div className="rounded-xl bg-white/[0.05] border border-white/10 px-3.5 py-2.5 text-xs text-slate-200 leading-relaxed">
                <span className="text-slate-400 font-bold mr-1">
                  {fr ? 'Dernier coup :' : 'Last play:'}
                </span>
                {handoff.lastActionText}
              </div>
            )}

            <div className="text-xs text-slate-300">
              {targetPlayer.inFoot
                ? fr
                  ? `Vous jouez dans votre Pied (${targetPlayer.foot.length} cartes).`
                  : `You are playing from your Foot (${targetPlayer.foot.length} cards).`
                : fr
                  ? `Votre Main compte ${targetPlayer.hand.length} cartes.`
                  : `Your Hand has ${targetPlayer.hand.length} cards.`}
            </div>

            <button
              type="button"
              onClick={onConfirmReady}
              className="w-full min-h-[54px] px-5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.98] text-slate-950 font-extrabold text-base flex items-center justify-center gap-2.5 shadow-xl cursor-pointer transition-all"
            >
              <Eye className="w-5 h-5 shrink-0" />
              <span>
                {fr
                  ? `Je suis ${targetPlayer.name} — Voir ma main`
                  : `I'm ${targetPlayer.name} — Reveal My Hand`}
              </span>
            </button>
          </>
        )}

        {handoff.reason === 'GO_OUT_ASK' && !partnerUnlockedCards && (
          <>
            <div className="rounded-xl bg-amber-400/15 border border-amber-400/40 px-4 py-3 text-sm font-bold text-amber-100 leading-snug">
              {fr
                ? `${handoff.requesterName} demande la permission de terminer la manche !`
                : `${handoff.requesterName} is asking: "May I go out and finish the round?"`}
            </div>
            <button
              type="button"
              onClick={() => setPartnerUnlockedCards(true)}
              className="w-full min-h-[54px] px-5 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-extrabold text-base flex items-center justify-center gap-2 shadow-xl cursor-pointer transition-all"
            >
              <Eye className="w-5 h-5 shrink-0" />
              <span>
                {fr
                  ? `Je suis ${targetPlayer.name} — Voir mes cartes`
                  : `I'm ${targetPlayer.name} — Check My Hand`}
              </span>
            </button>
          </>
        )}

        {handoff.reason === 'GO_OUT_ASK' && partnerUnlockedCards && (
          <div className="space-y-4">
            <div className="text-xs font-bold text-amber-200">
              {fr
                ? `${handoff.requesterName} veut finir la manche. Voici vos cartes (${targetPlayer.inFoot ? 'Pied' : 'Main'}) :`
                : `${handoff.requesterName} wants to go out. Here is your ${targetPlayer.inFoot ? 'Foot' : 'Hand'}:`}
            </div>

            {partnerThreeCount > 0 && (
              <div className="rounded-xl bg-rose-500/20 border border-rose-400/45 px-3 py-2 text-xs font-extrabold text-rose-200 flex items-center justify-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {fr
                    ? `Attention : vous avez ${partnerThreeCount} trois (-100 à -500 pts chacun) !`
                    : `Heads up: you have ${partnerThreeCount} three(s) in hand!`}
                </span>
              </div>
            )}

            <div className="flex items-center justify-center flex-wrap gap-1 max-h-36 overflow-y-auto p-2 rounded-xl bg-slate-950/70 border border-white/10">
              {partnerActiveCards.map((c) => (
                <div key={c.id} className="scale-90 -mx-1">
                  <PlayingCard card={c} size="sm" />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onPartnerGoOutAnswer(true)}
                className="min-h-[48px] px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{fr ? 'Oui, termine !' : 'Yes, Go Out!'}</span>
              </button>
              <button
                type="button"
                onClick={() => onPartnerGoOutAnswer(false)}
                className="min-h-[48px] px-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{fr ? 'Non, continue' : 'No, Keep Playing'}</span>
              </button>
            </div>
          </div>
        )}

        {handoff.reason === 'GO_OUT_REPLY' && (
          <>
            <div className="text-xs text-slate-300">
              {fr
                ? `${handoff.partnerName} a répondu à votre demande.`
                : `${handoff.partnerName} has answered your request.`}
            </div>
            <button
              type="button"
              onClick={onConfirmReady}
              className="w-full min-h-[54px] px-5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.98] text-slate-950 font-extrabold text-base flex items-center justify-center gap-2 shadow-xl cursor-pointer transition-all"
            >
              <Eye className="w-5 h-5 shrink-0" />
              <span>
                {fr
                  ? `Je suis ${targetPlayer.name} — Voir la réponse`
                  : `I'm ${targetPlayer.name} — Continue Turn`}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
