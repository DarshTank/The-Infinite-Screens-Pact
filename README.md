<p align="center"><img src="docs/brand/logo.png" alt="The Infinite Screens Pact: A Lifetime of Cinema" width="360"></p>

# The Infinite Screens Pact: A Lifetime of Cinema

A private app that lets two friends watch the same movie in sync on their own laptops, in different places, with either of them in control. The full design is in [SPEC.md](SPEC.md).

- A **projector agent** (Python tray app) on each laptop drives that laptop's VLC.
- The **controller** (Next.js, installable on Android as a PWA) plays, pauses, seeks and syncs both laptops, and shows both positions live.
- **Firebase** (free Spark plan) is the message bus, presence system and shared clock. There is no custom server.

Every command is written to the database with a future server time (`executeAt`); both agents act at that moment, so network lag never shows on screen.

## Layout

| Path | What |
| --- | --- |
| `apps/web` | Next.js controller and PWA (deployed to Vercel) |
| `packages/protocol` | Shared message types, constants and timing maths, plus `schema.json` |
| `firebase` | Security-rules template, rule builder, emulator config, rule tests |
| `agent` | Python projector agent, PyInstaller spec, Inno Setup installer |
| `scripts` | Test-movie generator, PWA icon renderer, session revoke script |
| `.github/workflows` | `web-ci.yml` (lint, typecheck, tests) and `agent-release.yml` (Windows exe) |

## Prerequisites

- Node.js 22 or newer, and pnpm (`npm i -g pnpm`)
- Python 3.12 or newer
- Java 21 or newer (only for the Firebase emulator that runs the rule tests)
- VLC 3.x on each laptop ([videolan.org](https://www.videolan.org/vlc/))
- ffmpeg, only to make the test movie (`winget install Gyan.FFmpeg`)

## Run it locally

```sh
pnpm install
pnpm dev                 # controller at http://localhost:3000
pnpm test                # protocol + web unit tests, then security-rule tests in the emulator
pnpm test:e2e            # Playwright smoke tests on a production build (demo Firebase config)
pnpm lint && pnpm typecheck
```

`test:e2e` uses your installed Chrome locally and Playwright's Chromium in CI
(`pnpm --filter @pact/web exec playwright install chromium` to get it locally). It
builds the app into `apps/web/.next` with a throwaway config, so run `pnpm build`
again before deploying from your own machine.

The agent, from source:

```powershell
cd agent
python -m venv .venv
.venv\Scripts\python -m pip install -e ".[dev]"
.venv\Scripts\python -m pytest
$env:PACT_FIREBASE_API_KEY = "<apiKey>"
$env:PACT_FIREBASE_DATABASE_URL = "<databaseURL>"
$env:PACT_FIREBASE_PROJECT_ID = "<projectId>"
$env:PACT_CONTROLLER_URL = "http://localhost:3000"
.venv\Scripts\python -m pact_agent.main
```

## Firebase setup (Spark plan, no billing)

1. Create a Firebase project. Do not enable billing.
2. **Authentication → Sign-in method**: enable **Google**. Under **Settings → Authorised domains**, keep `localhost` and add your Vercel domain.
3. **Realtime Database**: create one instance.
4. **Project settings → Your apps**: add a Web app and copy its config into `apps/web/.env.local` (see `apps/web/.env.example`). Analytics is not used.
5. **API key**: leave it without website restrictions. The agent calls Google's token service directly, not from a web page.
6. **Security rules**, see below.

### The allowed accounts

There are two kinds of account:

- **The two members**, Darsh (the owner) and Hitarth. Their addresses are baked into the rules and are **not committed**:
  1. Put them in `firebase/.allowed-emails` (git-ignored), one per line, **owner first**.
  2. `pnpm rules:build` writes `firebase/database.rules.json` (also git-ignored) from `database.rules.template.json`.
  3. Deploy: `cd firebase && npx firebase login && npx firebase deploy --only database`.
- **Guests**, managed by the owner in the app: **Settings → Guest list** (only the owner sees it). Add a Google address and the name to show in the booth, or remove one; it takes effect at once, with no rebuild or deploy. The list lives at `/allow/<email with dots as commas>` in the database. The rules let only the owner read or change it, and a guest read just their own entry. Removing a guest also clears what they left in the room.

The controller recognises the two members by the SHA-256 of their address (`apps/web/src/config/pact.ts`), so those addresses are not in the public JavaScript either; anyone else gets in only through the guest list. A guest takes a seat when Darsh's or Hitarth's is empty, so one person can also rehearse with a second Google account added as a guest.

## Deploy the controller (Vercel Hobby)

1. Import the GitHub repo into Vercel and set the **root directory** to `apps/web`.
2. Add every `NEXT_PUBLIC_FIREBASE_*` variable for Production and Preview. Set `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` to the app's **own** domain (for example `screens-pact.vercel.app`); `next.config.ts` rewrites `/__/auth/*` to Firebase, which keeps sign-in working in Chrome and in the installed PWA.
3. Optionally set `NEXT_PUBLIC_AGENT_REPO` (default `DarshTank/The-Infinite-Screens-Pact`).
4. Add the Vercel domain to Firebase's authorised domains.

Every push to `main` deploys to production.

## Ship the agent (GitHub Releases)

The controller's **Download for Windows** button goes to `/download`, which redirects to `https://github.com/<repo>/releases/latest/download/TISP-Setup.exe`. The release workflow builds and uploads that file.

One-time setup, under **Settings → Secrets and variables → Actions → Variables**:

| Variable | Value |
| --- | --- |
| `PACT_CONTROLLER_URL` | `https://<your-app>.vercel.app` |
| `PACT_FIREBASE_API_KEY` | the web config `apiKey` |
| `PACT_FIREBASE_DATABASE_URL` | the Realtime Database URL |
| `PACT_FIREBASE_PROJECT_ID` | the project id |

These are public web-config values; no secret ships in the exe. The repo must be **public** for the download to work without a GitHub login.

To release: `git tag agent-v0.1.0 && git push origin agent-v0.1.0` (or run the workflow by hand with a version). It tests the agent, builds `TISP.exe` with PyInstaller, runs the frozen build's `--self-test`, wraps it in `TISP-Setup.exe` (Inno Setup, per-user, no admin rights), and attaches both with `SHA256SUMS.txt` to the release.

### First run on Windows

The exe is unsigned, so SmartScreen warns on first run: click **More info**, then **Run anyway**. The installer:

- installs to `%LOCALAPPDATA%\Programs\TISP` with no UAC prompt;
- optionally starts the agent with Windows;
- adds **Open with The Infinite Screens Pact** to the right-click menu for `.mkv`, `.mp4`, `.avi` and `.mov`.

The agent opens the browser to link the laptop to your Google account, then lives in the system tray: **Open movie…**, **Open controller**, **Start with my computer**, **Relink account**, **Open logs**, **Quit**.

## VLC findings (verified on VLC 3.0.24, Windows)

| Question | Finding |
| --- | --- |
| Launch flags | All of `--no-one-instance --no-input-fast-seek --start-paused --audio-language=en,eng,english --sub-language=en,eng,english --play-and-pause` are accepted, alone and together. After launch, `status.json` briefly shows `stopped` with length 0; the agent waits for length > 0. |
| Seek granularity | `seek&val=30` works. `30.5` is misparsed (landed on 5 s) and `45500ms` is rejected. **A percentage with decimals works to about one frame**: `25.4321%` of a 120.021 s file landed on 30.519 s. |
| What the agent does | After load it seeks to 1 s and derives the precise length (`1 / position`, 120.021 s for the test movie), then seeks by percentage. Measured: targets 30 600, 45 250 and 61 000 ms all landed within 1 ms. Controllers still round commands to whole seconds; the finer seeks serve personal offsets and re-syncs. |
| Position reporting | `time` is whole seconds and steps irregularly (0.95–1.12 s apart). `position × length` refreshes about every 255 ms, each reading up to ±0.12 s off a straight line. The agent fits a fixed-slope line through recent change points: measured jitter 19 ms. |
| Track numbering | `information.category` lists streams as `Stream N`; `audio_track` and `subtitle_track` take that same N. Test movie: video 0, audio hin 1 / eng 2, subtitles hin 3 / eng 4. `subtitle_track&val=-1` turns subtitles off. |
| Current track | `status.json` does not report the selected track, and `Decoded_format` stays on a stream after switching away. The agent sets both tracks explicitly after load and remembers its choice. |
| Language field | VLC reports `Language` as a name (`English`), not a code. |
| Rate | `rate&val=1.05` is applied (reported as 1.0504…); audio pitch is preserved. |

## The test movie

```powershell
powershell -ExecutionPolicy Bypass -File scripts\make-test-video.ps1      # Windows
```

```sh
scripts/make-test-video.sh                                                 # macOS / Linux
```

Writes `test-media/pact-sync-test.mkv`: 10 minutes, the running timecode `HH:MM:SS.mmm` burned in large, two audio tracks (`hin` default at 440 Hz, `eng` as 660 Hz beeps) and two subtitle tracks (`hin` default, `eng`). Photograph both laptop screens side by side to read the sync accuracy directly.

## Lost laptop: revoke a member's sessions

1. Firebase console → Project settings → Service accounts → **Generate new private key**. Save it as `scripts/.secrets/service-account.json` (git-ignored; never commit it).
2. `node scripts/revoke-sessions.ts someone@gmail.com`

The lost laptop's agent shows "Link revoked" at its next token refresh (within an hour). Delete the key file afterwards.

## Usage on the free plan

Firebase console → Realtime Database → **Usage** shows storage, downloads and connections. Expect roughly 25–60 MB downloaded per 5-hour movie and about 4 connections; the Spark limits are 10 GB a month and 100 connections. Only the latest command and state are stored; nothing about a session is kept.

## Decisions and deviations from SPEC.md

- **Allowed emails** come from a git-ignored file, and the client matches email hashes (see above). A third, test-only account is allowed at the owner's request.
- **Retry** after a failed ack re-sends positional commands to both laptops, so they land together; a retried play continues from the room timeline without a second countdown. Track retries go only to the laptop that failed.
- **Another VLC already open:** the agent asks before closing it (it runs its own VLC with `--no-one-instance`, so saying No still works; you would just hear two copies).
- **Lighthouse** (simulated mobile, production build): accessibility 100, best practices 100, performance 84–88. SEO stays at 60 on purpose because the app sends `noindex`. Lighthouse 12 no longer has a PWA category; the e2e suite checks the manifest, icons and service worker instead.
- **Logo**: original artwork (a reel, an angled screen, a strip of film and two seats) in `apps/web/public/brand/`. `node scripts/make-icons.mjs` renders it into the PWA icons, the favicon, the agent's tray/exe icons (`agent/pact_agent/assets/`) and `docs/brand/logo.png`.
- **Command `target`** (optional uid): lets the Tracks sheet change one laptop without "Apply to both". Track commands run on arrival rather than at `executeAt`, so "English for both" (two commands) never supersedes itself.
- **Nudge** carries both the absolute `positionMs` the laptops act on and `deltaMs` for the toast.
- **Play lead time** is 3 s (the leader countdown); every other command uses 700 ms.
- **Seeking** is sub-second via percentages (see VLC findings), not whole seconds only.
- **Rejoining**: an agent that opens a movie joins the room only if the session is recent (a paused room within 20 minutes, a playing one within 6 hours and inside the file's length), so an old session never drags a new movie.
- **Service worker**: a small hand-written `public/sw.js` (app shell only) instead of `@serwist/next`, which needs webpack while Next 16 builds with Turbopack.
- **`--grade-break`** is `#D35A44`: the spec's `#B5432F` measured 3.6:1 on `--ink`, below 4.5:1. `test/contrast.test.ts` checks every pair.
- **Toolchain**: TypeScript 6.0 (typescript-eslint and eslint-config-next support below 6.1), ESLint 9 (Next's React plugins don't support 10 yet), firebase-tools 15 (16 needs Java 25).
