import React from 'react';
import { X } from 'lucide-react';
import { Language } from '../types/canasta';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
}

export const RulesModal: React.FC<RulesModalProps> = ({ open, onClose, lang }) => {
  if (!open) return null;
  const fr = lang === 'fr';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm pt-[calc(env(safe-area-inset-top)+0.75rem)] px-0 pb-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-lg max-h-full sm:max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-slate-700/80 p-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] sm:pb-5 text-slate-100 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-white">
            {fr ? 'Barème & Règles — Rimouski' : 'Scoring & Rules — Rimouski'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200"
            aria-label={fr ? 'Fermer' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <section className="space-y-2">
          <h3 className="text-xs font-bold text-amber-400 tracking-wide">
            {fr ? 'Seuils de descente (selon pointage cumulatif)' : 'Opening Thresholds (by Cumulative Score)'}
          </h3>
          <p className="text-xs text-slate-300">
            {fr
              ? 'Chaque joueur doit descendre individuellement à chaque manche en atteignant les points requis (selon le pointage de son équipe) avec au moins 1 jeu Pur et 1 jeu Impur, même si son partenaire a déjà ouvert.'
              : 'Every player must open individually each round by meeting their team’s required points with at least 1 Pure meld and 1 Impure meld — even if their teammate has already opened.'}
          </p>
          <div className="grid grid-cols-1 gap-1.5 text-sm font-mono-num">
            {[
              ['0 – 1 999 pts', '50 pts'],
              ['2 000 – 3 999 pts', '90 pts'],
              ['4 000 – 5 999 pts', '120 pts'],
              ['6 000 – 7 999 pts', '150 pts'],
              ['8 000 – 9 999+ pts', '190 pts'],
            ].map(([range, req]) => (
              <div key={range} className="flex items-center justify-between py-1.5 px-3 rounded-lg bg-slate-800/70">
                <span className="text-slate-300">{range}</span>
                <span className="font-bold text-amber-300">{req}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold text-sky-400 tracking-wide">
            {fr ? 'Valeur des cartes & Canastas' : 'Card Values & Canastas'}
          </h3>
          <div className="grid grid-cols-2 gap-2 text-xs sm:text-sm">
            <div className="p-3 rounded-xl bg-slate-800/70 space-y-1">
              <div className="font-bold text-emerald-400">Canasta Pure (7+ sans wild)</div>
              <div className="font-mono-num font-bold text-white">+500 pts</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-800/70 space-y-1">
              <div className="font-bold text-amber-400">Canasta Impure (1–3 wilds)</div>
              <div className="font-mono-num font-bold text-white">+300 pts</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-800/70 space-y-1">
              <div className="font-bold text-sky-300">Sortie (Fermer le Pied)</div>
              <div className="font-mono-num font-bold text-white">+100 pts</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-800/70 space-y-1">
              <div className="font-bold text-amber-300">Bonus (+100 / {fr ? 'joueur' : 'player'})</div>
              <div className="text-slate-300">{fr ? 'Couper pile 22 cartes' : 'Cut exact 22 cards'}</div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-700/40 text-xs sm:text-sm">
            <span className="font-bold text-emerald-300">
              {fr ? 'Fin de manche (Classique) : ' : 'Round Completion (Minimum): '}
            </span>
            <span className="text-slate-200">
              {fr
                ? 'Minimum 3 Pure (1 500) + 3 Impure (900) + Sortie (100) = 2 500 pts.'
                : 'Minimum 3 Pure (1,500) + 3 Impure (900) + Sortie (100) = 2,500 pts.'}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-800/70 text-xs space-y-1 font-mono-num text-slate-300">
            <div><strong className="text-rose-400">3&apos;s :</strong> -100 pts ({fr ? 'non étalables; bloquent la pile' : 'cannot meld; block discard pile'})</div>
            <div><strong className="text-amber-300">Jokers :</strong> +50 pts &nbsp;·&nbsp; <strong className="text-sky-300">2&apos;s &amp; As :</strong> +20 pts</div>
            <div><strong className="text-white">8 – K :</strong> +10 pts &nbsp;·&nbsp; <strong className="text-white">4 – 7 :</strong> +5 pts</div>
          </div>
        </section>

        <section className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
          <h3 className="text-xs font-bold text-emerald-400 tracking-wide">
            {fr
              ? 'Déroulement (4 manches ou 10 000 pts · 5e manche si < 10 000)'
              : 'How to Play (4 Rounds or 10,000 pts · 5th Round if < 10,000)'}
          </h3>
          <p>
            {fr
              ? '1. Les 5 paquets sont séparés en 4 paquets personnels équilibrés (les cartes en trop sont réparties au hasard). Coupez 22 cartes (+100 pts si exact; ajusté sinon en 2 piles de 11). La pile gauche va à votre gauche (Main), la droite devient votre Pied, et chacun pige dans son propre paquet. En manche 1, chacun coupe ensuite une carte de sa pile pour décider qui commence (Wilds Joker > 2, puis A, K–J, 10–8, 7–3; égalité = on recoupe), puis chaque manche suivante tourne vers le joueur à gauche.'
              : '1. All 5 decks split into 4 balanced personal decks (extra cards go randomly into the personal decks; there is no center stock). Cut 22 cards (+100 bonus if exact; adjusted otherwise into two 11-card piles). Left pile goes left (Hand), right becomes your Foot, and each player draws from their own personal deck. In Round 1, each player then cuts a card from their pile to decide who starts (Wilds Joker > 2, then A, K–J, 10–8, 7–3; ties cut again), and each next round rotates to the player on the left.'}
          </p>
          <p>
            {fr
              ? '2. Un jeu Pur n’accepte jamais de wild (7 cartes naturelles de même rang). Dans un jeu Impur, les wilds (2x?, Jx?) doivent toujours être moins nombreux que les cartes naturelles (jusqu’à 4 naturelles + 3 wilds). Une fois une Canasta complétée (7+), vous décidez si de nouvelles cartes créent un nouveau jeu ou s’ajoutent à l’ancien.'
              : '2. A Pure meld can never receive a wild card (7 natural cards of the same rank only). In an Impure meld, wilds (shown as 2x?, Jx?) must stay fewer than naturals (up to 4 naturals + 3 wilds). Once a Canasta (7+) is complete, you choose whether new cards start a fresh meld or add to the completed one.'}
          </p>
          <p>
            {fr
              ? '3. La défausse n’est jamais jouée tant que les paquets personnels ont des cartes. Si un paquet personnel se vide, le joueur pige dans le paquet suivant; si les 4 paquets personnels sont tous vides, la défausse est remélangée et distribuée également dans chaque paquet (avec un avis à l’écran). Pour finir une manche : demandez d’abord Oui/Non à votre partenaire, ayez 3 Pure + 3 Impure, et étalez toutes vos dernières cartes (0 carte en main — jamais de wild sur une Canasta complète et jamais en défaussant votre dernière carte).'
              : '3. The discard pile is never played while personal decks have cards. If your own deck runs empty, you draw from the next available deck; if all 4 personal decks run empty, the discard pile is automatically reshuffled and equally dealt back into each player’s deck (with an on-screen notice). To finish a round: ask your teammate Yes/No first, have at least 3 Pure + 3 Impure Canastas, and meld out to 0 cards (never placing a wild on a completed Canasta and never discarding your last card to end the round).'}
          </p>
        </section>
      </div>
    </div>
  );
};
