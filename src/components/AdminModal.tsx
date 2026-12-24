import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Cpu,
  Download,
  Layers,
  Play,
  Printer,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Language } from '../types/canasta';
import { COPY } from '../i18n/translations';
import { updateAdaptiveAIWeights } from '../engine/canastaRules';
import {
  AiTrainingStore,
  PlayerStatRecord,
  TRAINING_LEAGUE_IDS,
  TeamStatRecord,
  TrainingLeagueId,
  createEmptyAiTrainingStore,
  loadAiTrainingStore,
  runAllCombosSimulationOnStore,
  runBotTrainingSimulationOnStore,
  sanitizeAiTrainingStore,
  saveAiTrainingStore,
} from '../data/botLeague';
import { LeagueStatsViewer, printLeagueReportHtml } from './LeagueStatsViewer';

export interface AdminModalProps {
  open: boolean;
  lang: Language;
  onClose: () => void;
}

export const AdminModal: React.FC<AdminModalProps> = ({ open, lang, onClose }) => {
  const [selectedTrainingId, setSelectedTrainingId] = useState<TrainingLeagueId | null>(null);
  const [trainingStore, setTrainingStore] = useState<AiTrainingStore>(() => loadAiTrainingStore());
  const [simMode, setSimMode] = useState<'fixed' | 'all_combos'>('fixed');
  const [simCount, setSimCount] = useState<number>(1000);
  const [comboCycles, setComboCycles] = useState<number>(25);
  const [simulateTierSparring, setSimulateTierSparring] = useState<boolean>(false);
  const [simulating, setSimulating] = useState<boolean>(false);

  const sortedTeamsRef = useRef<TeamStatRecord[]>([]);
  const sortedPlayersRef = useRef<PlayerStatRecord[]>([]);

  useEffect(() => {
    if (open) {
      setTrainingStore(loadAiTrainingStore());
    }
  }, [open]);

  const handleSortedChange = useCallback(
    (teams: TeamStatRecord[], players: PlayerStatRecord[]) => {
      sortedTeamsRef.current = teams;
      sortedPlayersRef.current = players;
    },
    []
  );

  if (!open) return null;

  const t = COPY[lang];
  const fr = lang === 'fr';

  const trainingLabels: Record<TrainingLeagueId, { en: string; fr: string; descEn: string; descFr: string }> = {
    ai_bot_training: {
      en: 'AI Bot Training Statistics',
      fr: 'Statistiques d’Entraînement des Bots IA',
      descEn: 'All 16 AI bots (8 fixed teams) across balanced round-robin simulations',
      descFr: 'Les 16 bots IA (8 équipes fixes) en simulations équilibrées toutes catégories',
    },
    all_combos: {
      en: 'All-Combos Mixed Teams (120 Pairings)',
      fr: 'Toutes Combinaisons Mixtes (120 Paires)',
      descEn: 'All 120 unique 2-bot pairings across every skill mix (Guru + Beginner, Expert + Intermediate, etc.)',
      descFr: 'Les 120 paires uniques de 2 bots à travers tous les niveaux (Guru + Débutant, Expert + Intermédiaire, etc.)',
    },
    guru: {
      en: 'Guru Bot Sparring',
      fr: 'Entraînement Bots Guru',
      descEn: 'Guru vs Guru AI-only training benchmarks',
      descFr: 'Matchs d’entraînement Guru contre Guru',
    },
    expert: {
      en: 'Expert Bot Sparring',
      fr: 'Entraînement Bots Expert',
      descEn: 'Expert vs Expert AI-only training benchmarks',
      descFr: 'Matchs d’entraînement Expert contre Expert',
    },
    intermediate: {
      en: 'Intermediate Bot Sparring',
      fr: 'Entraînement Bots Intermédiaire',
      descEn: 'Intermediate vs Intermediate AI-only training benchmarks',
      descFr: 'Matchs d’entraînement Intermédiaire contre Intermédiaire',
    },
    beginner: {
      en: 'Beginner Bot Sparring',
      fr: 'Entraînement Bots Débutant',
      descEn: 'Beginner vs Beginner AI-only training benchmarks',
      descFr: 'Matchs d’entraînement Débutant contre Débutant',
    },
  };

  const handleSimulate = () => {
    setSimulating(true);
    window.setTimeout(() => {
      const current = loadAiTrainingStore();
      const nextStore =
        simMode === 'all_combos'
          ? runAllCombosSimulationOnStore(current, comboCycles, (skill) =>
              updateAdaptiveAIWeights(skill)
            )
          : runBotTrainingSimulationOnStore(current, simCount, simulateTierSparring, (skill) =>
              updateAdaptiveAIWeights(skill)
            );
      saveAiTrainingStore(nextStore);
      setTrainingStore({ ...nextStore });
      setSimulating(false);
    }, 250);
  };

  const handleExportTrainingJson = () => {
    try {
      const dataStr =
        'data:text/json;charset=utf-8,' +
        encodeURIComponent(JSON.stringify(trainingStore, null, 2));
      const a = document.createElement('a');
      a.setAttribute('href', dataStr);
      a.setAttribute(
        'download',
        `canasta_ai_bot_training_${new Date().toISOString().slice(0, 10)}.json`
      );
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      // ignore
    }
  };

  const handleImportTrainingJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.readAsText(file, 'UTF-8');
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string) as Partial<AiTrainingStore>;
        if (parsed && typeof parsed === 'object') {
          const { store } = sanitizeAiTrainingStore(parsed);
          saveAiTrainingStore(store);
          setTrainingStore(store);
        }
      } catch {
        // ignore invalid json
      }
    };
  };

  const handleClearTrainingStats = () => {
    const fresh = createEmptyAiTrainingStore();
    saveAiTrainingStore(fresh);
    setTrainingStore({ ...fresh });
  };

  const handlePrint = () => {
    if (!selectedTrainingId) return;
    const title = trainingLabels[selectedTrainingId][fr ? 'fr' : 'en'];
    printLeagueReportHtml(
      title,
      fr ? 'Rapport d’Entraînement IA' : 'AI Bot Training Report',
      sortedTeamsRef.current,
      sortedPlayersRef.current,
      lang
    );
  };

  const activeData = selectedTrainingId
    ? trainingStore[selectedTrainingId]
    : trainingStore.ai_bot_training;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-5 sm:pt-[calc(env(safe-area-inset-top)+1.25rem)] sm:pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={fr ? 'Administration — Entraînement des Bots IA' : 'Admin — AI Bot Training'}
        className="w-full max-w-5xl max-h-full rounded-2xl bg-slate-900 border border-sky-400/40 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 bg-slate-950/75">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedTrainingId ? (
              <button
                type="button"
                onClick={() => setSelectedTrainingId(null)}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-sky-300 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                aria-label={fr ? 'Retour à Admin' : 'Back to Admin'}
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-sky-400/20 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
                <Shield className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                {selectedTrainingId
                  ? trainingLabels[selectedTrainingId][fr ? 'fr' : 'en']
                  : fr
                    ? 'Admin · Entraînement des Bots IA'
                    : 'Admin · AI Bot Training'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {selectedTrainingId
                  ? trainingLabels[selectedTrainingId][fr ? 'descFr' : 'descEn']
                  : fr
                    ? 'Totalement séparé des statistiques des joueurs humains.'
                    : 'Completely isolated from Human vs AI player standings.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedTrainingId && (
              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[34px] px-2.5 sm:px-3 rounded-xl bg-sky-400/20 hover:bg-sky-400/30 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                title={fr ? 'Imprimer / Rapport PDF' : 'Print / PDF Report'}
                aria-label={fr ? 'Imprimer / PDF' : 'Print / PDF'}
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>{fr ? 'Imprimer / PDF' : 'Print / PDF'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              aria-label={t.closeLabel}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {selectedTrainingId === null ? (
          <div className="p-4 overflow-y-auto flex-1 space-y-5">
            {/* Primary Card: AI Bot Training Statistics */}
            <div className="space-y-2.5">
              <div className="text-xs font-extrabold text-sky-300 uppercase tracking-wider">
                {fr ? 'Statistiques d’Entraînement des Bots IA' : 'AI Bot Training Statistics'}
              </div>

              {(() => {
                const mainData = trainingStore.ai_bot_training;
                const teams = Object.values(mainData.teams);
                const players = Object.values(mainData.players);
                const gamesPerTeam = teams[0]?.matchesPlayed ?? 0;
                return (
                  <button
                    type="button"
                    onClick={() => setSelectedTrainingId('ai_bot_training')}
                    className="w-full rounded-xl p-4 bg-slate-950/85 hover:bg-slate-950 border border-sky-400/40 hover:border-sky-300 flex items-center justify-between gap-3 text-left transition-all group shadow-md cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-sky-400/20 border border-sky-400/40 flex items-center justify-center text-sky-300 group-hover:scale-105 transition-transform shrink-0">
                        <Cpu className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-extrabold text-white group-hover:text-sky-200 transition-colors">
                          {trainingLabels.ai_bot_training[fr ? 'fr' : 'en']}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
                          {teams.length} {fr ? 'équipes' : 'teams'} · {players.length}{' '}
                          {fr ? 'bots IA' : 'AI bots'} · {gamesPerTeam.toLocaleString()}{' '}
                          {fr ? 'matchs / équipe' : 'matches / team'}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-sky-300 group-hover:translate-x-1 transition-transform shrink-0">
                      {fr ? 'Ouvrir →' : 'View →'}
                    </span>
                  </button>
                );
              })()}

              {/* Primary Card 2: All-Combos Mixed Teams (120 Pairings) */}
              {(() => {
                const comboData = trainingStore.all_combos;
                const teams = Object.values(comboData.teams);
                const players = Object.values(comboData.players);
                const gamesPerCombo = teams[0]?.matchesPlayed ?? 0;
                return (
                  <button
                    type="button"
                    onClick={() => setSelectedTrainingId('all_combos')}
                    className="w-full rounded-xl p-4 bg-slate-950/85 hover:bg-slate-950 border border-violet-400/45 hover:border-violet-300 flex items-center justify-between gap-3 text-left transition-all group shadow-md cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-violet-400/20 border border-violet-400/40 flex items-center justify-center text-violet-300 group-hover:scale-105 transition-transform shrink-0">
                        <Layers className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-extrabold text-white group-hover:text-violet-200 transition-colors">
                          {trainingLabels.all_combos[fr ? 'fr' : 'en']}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
                          {teams.length} {fr ? 'équipes mixtes' : 'combo teams'} · {players.length}{' '}
                          {fr ? 'bots IA' : 'AI bots'} · {gamesPerCombo.toLocaleString()}{' '}
                          {fr ? 'matchs / combinaison' : 'matches / combo'}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-violet-300 group-hover:translate-x-1 transition-transform shrink-0">
                      {fr ? 'Ouvrir →' : 'View →'}
                    </span>
                  </button>
                );
              })()}

              {/* Secondary Tier Sparring Cards (only AI-vs-AI inside Admin) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TRAINING_LEAGUE_IDS.filter(
                  (id) => id !== 'ai_bot_training' && id !== 'all_combos'
                ).map((id) => {
                  const data = trainingStore[id];
                  const tCount = Object.keys(data.teams).length;
                  const pCount = Object.keys(data.players).length;
                  const matches = Object.values(data.teams)[0]?.matchesPlayed ?? 0;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedTrainingId(id)}
                      className="rounded-xl p-3 bg-slate-950/65 hover:bg-slate-950 border border-white/10 hover:border-sky-400/45 flex items-center justify-between gap-2 text-left transition-all group cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-100 group-hover:text-sky-200 truncate">
                          {trainingLabels[id][fr ? 'fr' : 'en']}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono-num">
                          {tCount} {fr ? 'équipes' : 'teams'} · {pCount} {fr ? 'bots' : 'bots'} ·{' '}
                          {matches.toLocaleString()} {fr ? 'matchs' : 'matches'}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-slate-400 group-hover:text-sky-300 shrink-0">
                        →
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AI Bot Game Simulator */}
            <div className="pt-4 border-t border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-amber-300 uppercase tracking-wider">
                    {fr ? 'Simulateur de Parties des Bots IA' : 'AI Bot Game Simulator'}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {fr
                      ? 'Simule des matchs complets de 4 manches entre bots IA uniquement. Ne modifie jamais les statistiques des joueurs humains.'
                      : 'Simulates full 4-round AI-only matches to train and benchmark bots. Never writes into Human Standings.'}
                  </p>
                </div>

                {/* Mode selector: Fixed 8 Teams vs All 120 Player Combos */}
                <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-950 border border-white/15 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSimMode('fixed')}
                    className={`min-h-[32px] px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                      simMode === 'fixed'
                        ? 'bg-sky-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {fr ? '8 Équipes Fixes' : 'Fixed 8 Teams'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimMode('all_combos')}
                    className={`min-h-[32px] px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                      simMode === 'all_combos'
                        ? 'bg-violet-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {fr ? 'Toutes les 120 Paires' : 'All 120 Player Combos'}
                  </button>
                </div>
              </div>

              <div className="rounded-xl p-3.5 bg-slate-950/80 border border-white/10 flex flex-wrap items-center justify-between gap-3">
                {simMode === 'fixed' ? (
                  <div className="flex items-center gap-3 flex-wrap">
                    <label className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5" />
                      <span>{fr ? 'Matchs par équipe :' : 'Matches per team:'}</span>
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        value={simCount}
                        onChange={(e) =>
                          setSimCount(Math.max(1, Math.min(5000, parseInt(e.target.value, 10) || 1)))
                        }
                        className="w-24 min-h-[34px] px-2 rounded-lg bg-slate-900 border border-white/20 text-xs font-mono-num font-bold text-white text-center focus:outline-none focus:border-amber-400"
                      />
                    </label>

                    <label className="flex items-center gap-1.5 text-xs text-slate-300 font-bold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={simulateTierSparring}
                        onChange={(e) => setSimulateTierSparring(e.target.checked)}
                        className="rounded border-slate-700 text-sky-400 focus:ring-sky-400"
                      />
                      {fr ? 'Inclure sparring par niveau' : 'Also run per-tier bot sparring'}
                    </label>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 flex-wrap">
                    <label className="text-xs font-bold text-violet-300 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      <span>{fr ? 'Matchs / paire :' : 'Matches / combo team:'}</span>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={comboCycles}
                        onChange={(e) =>
                          setComboCycles(
                            Math.max(1, Math.min(200, parseInt(e.target.value, 10) || 1))
                          )
                        }
                        className="w-20 min-h-[34px] px-2 rounded-lg bg-slate-900 border border-violet-400/40 text-xs font-mono-num font-bold text-white text-center focus:outline-none focus:border-violet-400"
                      />
                    </label>
                    <span className="text-[11px] text-slate-400 font-mono-num">
                      {comboCycles} × 60 = {(comboCycles * 60).toLocaleString()}{' '}
                      {fr ? 'matchs' : 'matches'} · {(comboCycles * 15).toLocaleString()} / bot
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSimulate}
                  disabled={simulating}
                  className={`min-h-[38px] px-4 rounded-xl text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-lg transition-all disabled:opacity-50 ${
                    simMode === 'all_combos'
                      ? 'bg-gradient-to-r from-violet-400 to-fuchsia-400 hover:from-violet-300 hover:to-fuchsia-300 shadow-violet-500/25'
                      : 'bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 shadow-amber-500/25'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {simulating
                      ? fr
                        ? 'Simulation...'
                        : 'Simulating...'
                      : simMode === 'all_combos'
                        ? fr
                          ? `Simuler Toutes les 120 Paires (${comboCycles}×)`
                          : `Simulate All 120 Combos (${comboCycles}×)`
                        : fr
                          ? `Simuler ${simCount} Match(s) / Équipe`
                          : `Simulate ${simCount} Match(es) / Team`}
                  </span>
                </button>
              </div>
            </div>

            {/* Training Data Management */}
            <div className="pt-4 border-t border-white/10">
              <div className="rounded-xl p-3 bg-slate-950/70 border border-white/10 flex items-center justify-between gap-2 flex-wrap">
                <div className="text-[11px] font-bold text-slate-400">
                  {fr
                    ? 'Gestion des données d’entraînement IA :'
                    : 'AI Training Data Management:'}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleExportTrainingJson}
                    className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-sky-300" />
                    <span>{fr ? 'Sauvegarder JSON' : 'Backup Training JSON'}</span>
                  </button>
                  <label className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-emerald-300" />
                    <span>{fr ? 'Restaurer JSON' : 'Restore Training JSON'}</span>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleImportTrainingJson}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleClearTrainingStats}
                    className="min-h-[34px] px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{fr ? 'Réinitialiser Entraînement' : 'Reset Training Stats'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <LeagueStatsViewer
            leagueData={activeData}
            lang={lang}
            emptyTeamsMessage={
              fr
                ? "Aucune simulation enregistrée ici. Lancez le simulateur IA depuis la page Admin."
                : 'No AI bot training matches recorded here yet. Run the simulator from the Admin dashboard.'
            }
            emptyPlayersMessage={
              fr
                ? "Aucune statistique de bot IA enregistrée ici."
                : 'No AI bot statistics recorded here yet.'
            }
            onSortedChange={handleSortedChange}
          />
        )}
      </div>
    </div>
  );
};
