# Deploying Updates to One Permanent Netlify URL

Using **one version-free URL** (for example `canasta-hand-and-foot-interactive-game.netlify.app`) means:

- Players who installed the game on their iPhone Home Screen receive updates automatically without reinstalling.
- Local browser saves and Firebase Cloud Save stay on the same domain across every new version.
- You only authorize the domain in Firebase **once**, no matter how many future versions you release.

---

## 1. Set Up One Permanent Netlify Site Name (One-Time)

1. Open your project in **Netlify** → **Project configuration** (or **Site configuration**) → **General** → **Site details** → **Change site name**.
2. Enter your permanent, version-free name (e.g. `canasta-hand-and-foot-interactive-game`) and save.
   - Your permanent live URL becomes: `canasta-hand-and-foot-interactive-game.netlify.app`
3. When you create a **new GitHub repo** for a future remix/version, you do **not** need a new Netlify project:
   - Go to your existing Netlify project → **Project configuration → Build & deploy → Repository → Manage repository → Link to a different repository** and point it to the new repo.
   - Your permanent `.netlify.app` link stays identical.

---

## 2. Authorize That Domain in Firebase (One-Time)

1. Open [Google Cloud Identity Platform → Settings](https://console.cloud.google.com/customer-identity/settings?project=gen-lang-client-0502311013) (easier to use on iPhone than Firebase Console).
2. Go to the **Security** tab → **Authorized domains** → **Add domain**.
3. Enter **only the plain hostname** — no `https://`, no `/overview`, and no trailing `/`:
   ```text
   canasta-hand-and-foot-interactive-game.netlify.app
   ```
4. Tap **Save**.

---

## 3. Optional: Enable Cloud Save Inside the Installed iPhone Home Screen App

Standard Safari and desktop browsers work immediately after Step 2. If you also want Google Sign-In to work directly inside the installed iPhone Home Screen (standalone PWA) icon:

1. In [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials?project=gen-lang-client-0502311013), open the Web OAuth 2.0 Client ID and add this exact entry under **Authorized redirect URIs**:
   ```text
   https://canasta-hand-and-foot-interactive-game.netlify.app/__/auth/handler
   ```
2. In **Netlify → Project configuration → Environment variables**, add:
   - **Key:** `VITE_FIREBASE_AUTH_DOMAIN`
   - **Value:** `canasta-hand-and-foot-interactive-game.netlify.app`
3. Trigger a redeploy in Netlify.

---

## 4. Already Pre-Configured in This Repo (Keep on Future Remixes)

Do not delete these files/settings when remixing—they prevent Netlify exit code 2 and PWA auth conflicts:

- **`.npmrc`**: Sets `legacy-peer-deps=true` so `npm install` on Netlify doesn't fail on peer dependency conflicts.
- **`netlify.toml`**:
  - Sets `NPM_FLAGS = "--legacy-peer-deps"`.
  - Sets `SECRETS_SCAN_SMART_DETECTION_ENABLED = "false"` and `SECRETS_SCAN_OMIT_PATHS = "firebase-applet-config.json,dist/**"` so Netlify doesn't falsely block the public Firebase web client key.
  - Proxies `/__/auth/*` and `/__/firebase/init.json` to Firebase before the `/* -> /index.html` SPA redirect.
- **`vite.config.ts`**: Excludes `/__/` from the Workbox PWA navigation fallback so the service worker never intercepts Firebase Auth.

> If Netlify's dashboard ever overrides `netlify.toml` and blocks a build on secret scanning, add `SECRETS_SCAN_SMART_DETECTION_ENABLED` = `false` in **Netlify → Project configuration → Environment variables**.

---

## 5. Releasing a New Version (Every Future Update)

1. Push your updated code to GitHub (or relink the single Netlify project to your new remix repo).
2. Wait for Netlify to finish building `dist`.
3. Open your permanent URL—Cloud Save and existing players continue working with zero Firebase changes.
