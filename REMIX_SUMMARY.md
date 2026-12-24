# Canasta Hand & Foot v1.04 — Pre-Remix Project Summary

**App Name:** Canasta Hand & Foot v1.04 (Rimouski Rules)  
**Version / Date:** Version 1.04 · Date: 24/12/2026  
**Designers:** Gilles Therreault · Johanne Boudreault  
**Stack:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Firebase (Firestore + Google Auth), PWA (`vite-plugin-pwa`), `lucide-react`  
**Languages Supported:** English (`en`), French (`fr`), Spanish (`es`), German (`de`), Italian (`it`)

---

## 1. Core Gameplay & Rimouski Rules

- **Match Structure:** Standard 4 rounds toward a 10,000-point target, 4 players (2 teams of 2: Human + Partner Bot vs. 2 Opponent Bots).
  - **Automatic Deciding 5th Round:** If both teams finish Round 4 with fewer than 10,000 points (for example after unpicked Feet and heavy negative penalties), the game automatically unlocks Round 5 (`maxRounds = 5`), announces the deciding 5th round in `RoundSummaryModal` and `CutDeckModal`, rotates the starting player clockwise cleanly, updates all `Round X/Y` indicators dynamically, and ends the match after Round 5. If either team reaches `>= 10,000` points by Round 4 (or earlier), the match still ends normally.
- **Round Setup (`CutDeckModal.tsx` & `firstPlayerCut.ts`):**
  - Personal deck shuffle and interactive **Cut 22 for the Foot** with proportional slider and exact-cut bonus.
  - **Round 1 Cut for First Player:** Immediately after Cut 22, each player cuts their personal deck and reveals a face-up card using proper Rimouski card strength (**Wilds strongest**): `3 < 4 < 5 < 6 < 7 < 8 < 9 < 10 < J < Q < K < A < 2 < Joker` (suit-agnostic). Highest card starts Round 1. Exact-rank ties automatically isolate **only the tied players** for a tie-breaker cut until a single winner emerges.
  - **Rounds 2–5 Starter Rotation:** Automatically rotates clockwise to the player on the left (`+1 mod 4`) each round, previewed in Round 1 and called out at the start of each subsequent round (Round 5 wraps clockwise back to Round 1's starter).
- **Meld, Go-Out & Scoring Engine (`canastaRules.ts`):**
  - Dynamic opening point thresholds based on team score, requiring 1 Pure + 1 Impure meld to open.
  - 3 Pure Canastas (500 pts) + 3 Impure Canastas (300 pts) go-out condition, Classique bonus, per-player Foot bonuses, and blocked discard pile mechanics.
  - **3-in-Hand (`-100` Penalty) Strategy & Partner Go-Out Permission (`assessPartnerGoOutWithThrees`, `evaluateBotPartnerGoOutAnswer`, `executeBotTurn`):**
    - Bots prioritize discarding a `3` immediately on their turn before other cards to avoid the `-100` penalty.
    - When asked by a partner for permission to go out while holding a `3`, a bot partner **refuses** by default unless an exception applies: (a) at least one opponent has **not** picked up their Foot yet (heavy negative penalty for opponents), or (b) the opposing team has very few Canastas (`<= 2`) so the `-100` penalty is more than compensated.
    - When a bot asks the human player for permission to go out while the human holds a `3`, the prompt displays a clear warning banner explaining the `-100` penalty (or noting when an exception applies).
  - Interactive `ImpureMeldBuilderModal` and smart player hints.

---

## 2. Main Gameplay & Full Table View UX

- **Main Gameplay Arena (`App.tsx` & `TeamBoardCard.tsx`):**
  - **Unified Two-Team Boxes:** Side-by-side linked team cards — **Left (Warm Orange)** = Your Team (Human + Partner Bot + Team 1 Canastas & Melds), **Right (Royal Purple)** = Bot Team (2 Opponent Bots + Team 2 Canastas & Melds).
  - **In-Box Live Points:** Each team's current points (`X pts`) sit prominently directly below the team name inside its box alongside opening status (`Open: 50` / `Opened (1/2)`) and the `P:x/3 · I:x/3` tally.
  - **Clean Top Header:** Compact `Save`, `Quit`, `Round X/4` (or `Round X/5` when deciding round is unlocked), and utility controls (`Table Actions`, `Language`, `Sound`, `Rules`, `Standings`, `Admin`) with no crowded score pills.
  - **View Switcher:** `Both`, `Our Melds (N)`, and `Opp. Melds (N)` buttons plus quick `Table ▲` toggle.
- **Full Table View (`TableOverviewModal.tsx`):**
  - Mirrors the unified two-team layout so players and their Canastas & Melds stay merged in one box per team (Your Team on left, Bot Team on right), with each team's live points directly below the team name.
  - **Pinned Switcher Bar:** `Both`, `Our Melds (N)`, and `Opposing Melds (N)` pinned directly below the modal header so mobile users can jump to either team immediately without scrolling.
  - **Shared Info Strip:** Displays total Personal Decks cards, top Discard card + count + last discarder + blocked state, and `Now Playing`.

---

## 3. Persistent Players, Saved Team Names & Firebase Cloud Save

- **Custom Human Players & Avatars (`AvatarPhotosModal.tsx`, `AvatarGalleryPicker.tsx`, `players.ts`):**
  - Create, edit, and delete custom human players with avatars, gender, and skill tags; persisted locally and synced to the cloud.
- **Saved Human & AI Bot Team Names (`savedTeams.ts`):**
  - Create and manage reusable custom team names for both Human teams and AI Bot teams (shown ahead of built-in bot team presets).
- **Cloud Persistence (`firebase.ts`, `cloudSync.ts`, `firestore.rules`, `firebase-blueprint.json`):**
  - Optional Google Sign-In via **Cloud Save** in the title bar and player management modal.
  - Stores each user's custom players, saved team names, and standings under their own Firestore user document (`/users/{uid}`), keeping data private per signed-in user and surviving app updates/rebuilds.
  - Supports optional `VITE_FIREBASE_AUTH_DOMAIN` override and `/__/auth/*` Netlify proxy for iOS standalone PWA sign-in, with `localStorage` fallback when offline or signed out.

---

## 4. AI Bot Simulator, Standings & Reports

- **16 Persistent AI Bots (`players.ts`, `botLeague.ts`):**
  - 4 skill tiers (`Beginner`, `Intermediate`, `Expert`, `Guru`) with consistent player names across all 5 languages.
- **All-Combos Team Level Simulator (`AdminModal.tsx`, `LeagueStatsViewer.tsx`):**
  - Supports running simulations across all combinations of player skill levels teamed together (e.g., Guru + Beginner vs. Intermediate + Expert) to compare win rates, Canastas, Cut-22 accuracy, and point averages.
- **Unified Printable Reports (`reportHtml.ts`):**
  - Consistent table columns (`Won/Played`, `%`, `Cut 22`, 4-column Canasta breakdown, `Foot`, `Points`) for Human standings, Multi-Tier Bot reports, and All-Combos reports. Human match recording automatically tracks actual `roundsPlayed` (including 5-round matches).

---

## 5. Key Project Files

| Area | Files |
| :--- | :--- |
| **App Shell & Gameplay** | `src/App.tsx`, `src/components/TeamBoardCard.tsx`, `src/components/TableOverviewModal.tsx`, `src/components/PlayingCard.tsx`, `src/components/MeldGroup.tsx` |
| **Round Setup & Rules** | `src/engine/canastaRules.ts`, `src/engine/firstPlayerCut.ts`, `src/components/CutDeckModal.tsx`, `src/components/RoundSummaryModal.tsx`, `src/components/RulesModal.tsx`, `RULES.md` |
| **Players, Teams & Cloud** | `src/data/players.ts`, `src/data/savedTeams.ts`, `src/data/cloudSync.ts`, `src/firebase.ts`, `src/components/AvatarPhotosModal.tsx`, `firestore.rules`, `firebase-blueprint.json` |
| **Bot League & Reports** | `src/data/botLeague.ts`, `src/data/reportHtml.ts`, `src/components/AdminModal.tsx`, `src/components/StandingsModal.tsx`, `src/components/LeagueStatsViewer.tsx` |
| **i18n & Types** | `src/i18n/translations.ts`, `src/types/canasta.ts` |
| **PWA, Netlify & Deploy** | `vite.config.ts`, `.npmrc`, `netlify.toml`, `.env.example`, `DEPLOY.md`, `src/components/PWAInstallButton.tsx`, `src/components/OfflineBadge.tsx`, `src/components/IntroSequenceOverlay.tsx`, `src/components/ErrorBoundary.tsx` |

---

## 6. Verification & Build Commands

```bash
# Type-check (0 errors)
npm run lint

# Production build (Vite + PWA)
npm run build

# Unit tests (all 38 tests passing)
npx --yes tsx --test src/engine/firstPlayerCut.test.ts src/engine/goOutDecision.test.ts src/data/savedTeams.test.ts src/data/botLeague.test.ts src/data/players.test.ts src/data/introSequence.test.ts
```

---

## 7. Notes Before Remixing & Deploying to Netlify

- **Keep Versioned Remixes Separate from Your Live URL:** You can name your AI Studio remixes with version numbers for reference (e.g., `v1.04`, `v1.05`) while always deploying to **one permanent, version-free Netlify site** (e.g., `canasta-hand-and-foot-interactive-game.netlify.app`). See **`DEPLOY.md`** for the full one-time setup and relinking checklist.
- **Do Not Delete Netlify/Firebase Compatibility Files:**
  - `.npmrc` (`legacy-peer-deps=true`) and `netlify.toml` (`NPM_FLAGS = "--legacy-peer-deps"`, `SECRETS_SCAN_SMART_DETECTION_ENABLED = "false"`, `SECRETS_SCAN_OMIT_PATHS`, and `/__/auth/*` Firebase proxies) prevent Netlify exit code 2 build failures and support Firebase Auth.
  - `vite.config.ts` sets `workbox.maximumFileSizeToCacheInBytes: 6 * 1024 * 1024` and excludes `/__/` from the PWA navigation fallback so the service worker never intercepts Firebase Auth.
- **Firebase Authorized Domains:** Add your single permanent `.netlify.app` hostname (plain hostname only, no `https://` or path) once under Google Cloud Identity Platform → Security → Authorized domains (`gen-lang-client-0502311013`).
- **No Uncommitted Temporary Artifacts:** `.playwright-cli/` is gitignored and excluded from production builds.
