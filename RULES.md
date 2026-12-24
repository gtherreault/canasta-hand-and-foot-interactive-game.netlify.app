# RULES.md — Architectural & Gameplay Guardrails (v1.03)

> Strict specification of **Canasta • Hand and Foot v1.03** (Rimouski rules). Future edits or remixes **must preserve** these behaviors, formulas, visual conventions, and persistence schemas unless explicitly asked to change them.

---

## 1. App Purpose & Scope
- **Core Product**: iPhone-first, offline-capable **2v2 Canasta • Hand and Foot** card game (1 Human + 3 AI Bots) faithful to the **Rimouski scoring rules**.
- **Brand Identity**: Home screen displays the JG Interactive Gaming logo (`src/assets/images/jg_logo.webp`) instead of a plain text title.
- **Languages**: Full 5-language UI & localized default player rosters (`en`, `fr`, `es`, `de`, `it`) defined in `src/i18n/translations.ts` and `src/data/players.ts`.
- **No Unsolicited AI/Chatbots**: Pure deterministic game engine (`src/engine/canastaRules.ts`); no LLM chat panels or external API calls are used at runtime.

---

## 2. Tech Stack & Build Constraints
- **Frontend**: React 19, TypeScript, Vite 8 (`vite --port=3000 --host=0.0.0.0`), Tailwind CSS v4 (`@import "tailwindcss";` in `src/index.css`), `lucide-react` icons.
- **PWA / Offline**: `vite-plugin-pwa` with Workbox (`registerType: 'autoUpdate'`, `display: 'standalone'`, `orientation: 'portrait'`, `theme_color: '#082A1A'`), `OfflineBadge`, and `PWAInstallButton`.
- **Fast Asset Loading**:
  - Logo (`jg_logo.webp`) and all 6 skill-based default avatars (`avatar_{expert|inter|beg}_{male|female}.webp`) live in `src/assets/images/` and are imported statically via ES imports so Vite bundles/inlines them (`assetsInlineLimit: 16384`) for instant rendering.
  - Do **not** revert to unoptimized multi-MB PNGs or external URLs for logos/avatars.
- **Audio**: Procedural Web Audio API sound effects (`src/utils/sound.ts`) with mute toggle; no external audio files.
- **Fonts**: `Fraunces` (display), `Plus Jakarta Sans` (body), `JetBrains Mono` (`.font-mono-num` tabular figures).

---

## 3. UI Layout Structure & Visual Guardrails
- **Viewport Discipline**: Active play table uses `h-[100dvh] overflow-hidden` felt surface (`.felt-table`) with sticky header, scrollable center arena, and fixed bottom thumb-zone hand + action bar respecting iOS safe-area insets.
- **Team Color Coding (Strict)**:
  - **Team 1 (You & Partner)**: **Light Orange** (`bg-orange-100/95` unopened → `bg-orange-200/95` / `bg-orange-300` opened, bold `bg-orange-700 text-white` counter pill).
  - **Team 2 (Opponents)**: **Light Purple** (`bg-purple-100/95` unopened → `bg-purple-200/95` / `bg-purple-300` opened, bold `bg-purple-700 text-white` counter pill).
  - Applied consistently across: Top 3 player boxes, Header score pills, Main Play **Both/Team Meld Boxes**, Team Setup (2 vs 2), and Full Table View (`TableOverviewModal`).
- **Player Name Color Coding (Strict)**:
  - **Green** (`text-emerald-400` dark / `text-emerald-800` light) = Active / current player.
  - **Pink** (`text-pink-400` dark / `text-pink-800` light) = Female players.
  - **Blue** (`text-sky-400` dark / `text-blue-800` light) = Male players.
- **Home Screen & Team Setup**:
  - Hero CTA presents a clean 3-step pre-match flow: **`1 · Create Players`** (opens `AvatarPhotosModal` with a **Done** button), **`2 · Create Team`** (opens the **Team Selection modal** with a matching **Done** button), a compact **Team Setup (2 vs 2)** summary card directly above the start button (tapping opens the Team Selection modal), and **`3 · New 4-Round Match`**. The redundant inline "Choose your player" picker is removed from the Home screen since player creation and selection live inside the Players modal.
  - **Team Selection Modal (2 vs 2)** includes a custom **Your Team Name** input (Light Orange) and a selectable predetermined **Bot Team Name** dropdown + shuffle button (Light Purple), plus the active Human player (`Play As (You)` in Light Orange) directly above the 3-player setup (`Your Partner` in Light Orange, `Opponent 1` & `Opponent 2` in Light Purple), closing cleanly via top `X` or footer **Done** button. Team names propagate to the active HUD scores, Meld boxes, Full Table View, Post-Round banner, and Round Summary.
  - **Custom Players & Photos (`AvatarPhotosModal`)**: Users can create multiple saved players, tag/toggle any custom player as **Human** or **AI Bot**, pick skill tier (`Beginner` = casual, `Intermediate` = teacher, `Expert` = scientist/engineer), upload personal photos, and tap **Play As** to switch the active human player.
- **Active Play Screen**:
  - **Top HUD**: Save, Quit (with Save/Quit/Keep Playing confirmation), Round/Scores, Full Table View (`Eye`), Action Log (`Bell` with subtle count badge), Language selector, Mute, Rules.
  - **Top Player Strip**: 3 non-human seats (`West`, `Partner`, `East`) in team colors using a 2-row non-overflowing card layout: avatar + gender/active-colored name + skill badge (`BEG`/`INT`/`EXP`) on top, and a **centered bottom row** holding the lock/check opening icon, Hand/Foot label, card/deck counter (`count·deck`), and `+100` cut bonus.
  - **Melds & Canastas Panel**:
    - Stretches full-width and full-height lengthwise across the center play arena (`flex-1 min-h-0`) with a **toggle handle bar** (`Hide Info & Discard · More Melds` / `Show`) directly below it that collapses **only** the Turn Status + Discard strip above the Hand, keeping the player's Hand always visible.
    - Defaults to **`Both`** view showing **Our Melds** (Light Orange) and **Opp. Melds** (Light Purple) **side by side** in a 2-column full-height grid (`grid-cols-2`, each with its own scrollable meld area) to eliminate dead space on iPad and mobile, with optional full-width single-team focus tabs (`Our Melds` / `Opp. Melds`).
    - Displays Pure (`P:X/3`) & Impure (`I:Y/3`) Canasta counts for both teams at all times.
    - Completed Canastas (7+ cards) render as compact yellow (Pure) / emerald (Impure) chips; in-progress melds render as 7-segment progress tiles (`MeldGroup`).
  - **Bottom Thumb Zone (Always Visible)**: Single-row Hand header, fanned touch hand on the left, and a **dynamic bottom-right slot** that shows the **Personal Card Pile (`Deck` / `Paquet`)** (lighting up emerald with **`Draw` (+2)** directly inside the deck during `DRAW` phase) and swaps cleanly into a **vertical stack of `Meld`, `Undo`, and `Discard 1`** during `PLAY` phase after drawing, then redisplays the Deck pile once the turn ends.
  - **Notifications**:
    - Red table-action notification (~3s), rule-violation alert (4.2s), and 11-card Foot pickup alert appear centered in the **middle of the screen** (`top-1/2 -translate-y-1/2`) so they never obscure the top HUD, player boxes, or bottom hand.
  - **Turn Undo**: Sequential **Undo** button reverts cards melded during the current `PLAY` phase via `turnMeldHistory` snapshots; cleared permanently once the player discards or ends turn.
  - **Post-Round Table Review & Round Summary (`RoundSummaryModal`)**:
    - When a round finishes (`ROUND_SUMMARY` / `GAME_OVER`), the table stays open in **`Both`** teams view first so the player can inspect both teams' final melds/Canastas alongside a **Round Finished banner** showing who ended the round and how it was done, with buttons for **Full Table** and **View Round Statistics**.
    - Tapping **View Round Statistics** opens `RoundSummaryModal` (with a **Table** back button), displaying **Melded Cards (+)** and **Negative Points (Hand/Foot)** on separate lines plus a per-player leftover breakdown.

---

## 4. Core Game Logic, Rules & Exact Formulas (`src/engine/canastaRules.ts`)
- **Deck & Dealing**:
  - **5 standard decks + 10 Jokers = 270 cards**, split via `buildBalancedFourPiles()` into 4 balanced personal decks (67–68 cards each; 5 copies of every rank + 2–3 Jokers per player) and shuffled via `shufflePersonalDeck()` to evenly space wilds and 3s.
  - **Cut Phase (`resolveCutPhase`)**: Each player cuts 10–34 cards (`CutDeckModal`). Cutting **exact 22 cards** awards `bonusEarned = true` (**+100 pts**). Excess/missing cards adjust against the personal deck; the 22 cards split into 11 (passed left as neighbor's **Hand**) and 11 (own **Foot**). Max 2 threes per 11-card pile; starting Hand guaranteed ≥1 wild if available.
- **Draw & Discard Pile**:
  - Normal turn draws **2 cards** from the player's own `personalDeck` (rolling clockwise to other personal decks if empty). **Never reshuffles** the discard pile back into personal decks; once all 4 personal decks hit `0` and nobody picks up the discard pile, the round scores and ends cleanly (no endless loops).
  - **Discard Pile Lock Rule**: The discard pile is **never playable** (`notInPlay`) while `totalPersonalDeckCount(state) > 0`. Once all 4 personal decks are empty, pickup requires non-blocked pile (top ≠ `3` and ≠ wild), 2 matching naturals in hand, and meeting opening rules if unopened. Discarding a `3` blocks the pile (`pileBlocked = true`).
- **Card Point Values (`getCardPoints` / `getUnmeldedCardPenalty`)**:
  - `3`: **-100 pts** penalty if left in Hand/Foot (cannot be melded).
  - `JOKER`: **50 pts**
  - `2` & `A`: **20 pts**
  - `8, 9, 10, J, Q, K`: **10 pts**
  - `4, 5, 6, 7`: **5 pts**
- **Dynamic Opening Thresholds (`getOpeningThreshold`)** based on team cumulative score:
  - `0 – 1,999` → **50 pts**
  - `2,000 – 3,999` → **90 pts**
  - `4,000 – 5,999` → **120 pts**
  - `6,000 – 7,999` → **150 pts**
  - `8,000+` → **190 pts**
- **Per-Player Opening Requirement (`hasPlayerOpened`)**:
  - **Every individual player** must open each round (even if their teammate already opened) with **≥ opening threshold points** AND at least **1 Pure meld + 1 Impure meld**.
  - Opening melds merge with compatible incomplete team melds of the same rank & purity (`placeOpeningMeldsOnTeamTable`).
- **Meld & Canasta Rules**:
  - Minimum 3 cards per new meld; `3`s cannot be melded; naturals must be same rank (`4`–`A`); **wilds ≤ 3** and **wilds < naturals** strictly enforced at all times.
  - **Pure Melds/Canastas**: Never accept wild cards (`pure_no_wild`).
  - **Completed Impure Canastas (7+ cards)**: Accept additional natural cards of the same rank, **never wilds** (`impure_complete_no_wild`).
  - **Going Out (Sortie / Classique)**: Team must have **≥ 3 Pure Canastas AND ≥ 3 Impure Canastas** (`canTeamGoOut`), player must be in their **Foot**, and player must ask teammate permission before finishing (`evaluateBotPartnerGoOutAnswer` / `pendingGoOutRequest`).
- **Round Scoring Formula (`computeTeamRoundBreakdown`)**:
  - `purePoints = pureCount * 500`
  - `impurePoints = impureCount * 300`
  - `bonusPoints = exactCut22Count * 100`
  - `sortiePoints = wentOut ? 100 : 0`
  - `cartesPoints = meldedCardsPoints - unmeldedPenaltyPoints` (sum of all cards remaining in both teammates' Hand + Foot, with each `3` = 100 penalty)
  - `roundTotal = purePoints + impurePoints + bonusPoints + sortiePoints + cartesPoints`
  - Match ends when either team reaches **`targetScore = 10,000`** OR after **`maxRounds = 4`** rounds.
- **Bot AI & Strategic Hints**:
  - 3 selectable bot tiers (`beginner`, `intermediate`, `expert`) controlling opening discipline, **Pure Canasta (+500) protection** (Expert & Intermediate preserve natural pairs and incomplete Pure melds while `< 3` Pure instead of over-converting pairs into excess Impure melds), meld/canasta completion priority, and safe discarding.
  - **End-Round ASAP**: Bots always finish the round as soon as they legally can once they hold 3 Pure + 3 Impure Canastas (`allowGoOut = true` for opponents; partner bot still asks human Yes/No first). In Foot when ready to go out, bots preserve at least 1 meldable card while shedding dead cards (`3`s, unmelded ranks, stranded wilds) and can form new Impure melds on completed ranks to absorb stray wilds and reach 0 cards.

---

## 5. Persistence & Storage Schema (No Backend Database)
- **Architecture**: **100% client-side `localStorage`** — there is **no SQL, Firestore, or server database**, and no backend API queries. Do not introduce server auth or cloud DB dependencies unless explicitly requested.
- **Strict `localStorage` Keys (Do Not Rename or Break Backward Compatibility)**:
  1. `canasta_iphone_active_game_v1` (`src/App.tsx`): Serialized `GameState` for mid-match Save / Resume (cleared when match completes or user quits without saving).
  2. `canasta_iphone_stats_v1` (`src/App.tsx`): `MatchStats` (`{ gamesPlayed, gamesWon, bestScore }`).
  3. `canasta_iphone_lang_v1` (`src/App.tsx`): Active `Language` (`'en' | 'fr' | 'es' | 'de' | 'it'`).
  4. `canasta_iphone_player_v1` (`src/App.tsx`): Active `HumanPlayerSetup` (`{ name, gender, avatarId, customAvatarDataUrl? }`).
  5. `canasta_iphone_lineup_v1` (`src/App.tsx`): 3-tuple `[westBotName, partnerBotName, eastBotName]`.
  6. `canasta_iphone_custom_players_v1` (`src/data/players.ts`): `SavedCustomPlayer[]` (`{ id, name, gender, skillLevel?, defaultAvatarId, isHumanProfile? }`). Legacy avatar IDs (`alain`, `gilles`, `gerald`, `johanne`, `moorea`, `nicole`) must continue mapping via `LEGACY_AVATAR_MAP`.
  7. `canasta_iphone_player_photos_v1` (`src/data/players.ts`): `Record<normalizedLowercaseName, dataImageUrl>` storing user-uploaded custom photos (validated to start with `data:image/`).
  8. `canasta_iphone_team_names_v1` (`src/App.tsx`): `{ team1: string, team2: string }` storing the user's custom team name and chosen predetermined bot team name.
  9. `canasta_iphone_stats_history_v1` (`src/utils/matchStatsStore.ts`): `StatsStoreState` (`{ tournaments, matches }`) archiving every completed 4-round match with human & bot rosters, exact per-player exact-22 cut bonuses (`playerBonuses`), round breakdowns, v1.02-compatible standings formulas, JSON export/import (compatible with the standalone v1.02 scoresheet app), and 2x Retina Canvas PNG + TXT/Facebook report exports (`StatsModal`).
- **Backward Compatibility Rules**:
  - All `localStorage` reads must be wrapped in `try/catch` with safe fallbacks.
  - `hasPlayerOpened()` must continue falling back to `state.teamOpened[player.teamId]` if loading older saved matches missing `player.hasOpened`.
