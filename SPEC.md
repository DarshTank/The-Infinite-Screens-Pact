# The Infinite Screens Pact: A Lifetime of Cinema — build prompt

Dec 20, 2026 · @Darsh Tank

## How to use this prompt

Export this doc as Markdown, save it as `SPEC.md` in the root of an empty Git repo, and start Claude Code in that folder with:

> Read SPEC.md in full before writing any code. Build it phase by phase as Section “Build phases” lists. At the end of each phase, stop, tell me exactly what to test and how, and wait for my go-ahead before starting the next phase.

Building phase by phase keeps every change small enough to test. Asking for the whole app in one pass produces a large codebase with nothing verified.

Everything from the next section down is written to Claude Code.

## Mission and the two users

You are building **The Infinite Screens Pact: A Lifetime of Cinema**, a private app that lets exactly two friends watch the same movie in sync on their own laptops, in different places, with either of them in control.

**The problem it replaces.** Today they open the movie in VLC on each laptop, join a Google Meet, count down and press Play at the same moment. Any pause, rewind or skip means doing the countdown again, and the two copies drift apart without anyone noticing.

**What the app does instead.**

- A small agent on each laptop drives that laptop’s VLC.
- A controller app (web, installable on Android as a PWA) lets either person play, pause, seek forward or back, and see both playback positions live.
- A Sync control aligns both laptops to a chosen person’s timestamp or a typed time.
- On every movie load, VLC switches to English audio and English subtitles automatically.
- The app works only for these two Google accounts, and the controls unlock only when both laptop agents are online.

Phones are remote controls only. Video never plays on a phone or in a browser.

### The two users

|  | Darsh | Hitarth |
| --- | --- | --- |
| Letterboxd | [@Darsh05](https://letterboxd.com/Darsh05/) | [@Hitarth72](https://letterboxd.com/Hitarth72/) |
| Films logged | about 970 | about 969 |
| Four favourites | Into the Wild, About Time, The Prestige, Ford v Ferrari | Cinema Paradiso, The Prestige, Anand, About Time |

What this tells you about the product:

- They watch together constantly and log the same films on the same days. Their latest run was David Fincher (The Girl with the Dragon Tattoo, The Game, Panic Room), plus The Nice Guys and Days of Heaven.
- “The Infinite Screens Pact: A Lifetime of Cinema” is already the name of a 49-film Letterboxd list Hitarth keeps. The app is that pact made into software.
- The Prestige and About Time are favourites for both. Both films are about time, and keeping two people’s time in step is exactly what this app does. Use time, clocks and countdowns as the app’s central visual motif.
- They watch everything: Hollywood, Indian cinema, arthouse, comedy. The design must feel like cinema itself, not like one genre or one decade.

Put these personal details in one config file (`apps/web/src/config/pact.ts`): names, Letterboxd URLs, the four favourites per person and the shared favourites. The UI reads them from there. Never fetch or scrape Letterboxd: it has no public API and its terms forbid scraping.

## Architecture and free tech stack

There are three moving parts and no custom backend server. Firebase Realtime Database is the message bus, the presence system and the shared clock.

1. **Desktop agent** (Python, one per laptop). Starts and drives VLC through VLC’s HTTP interface on `127.0.0.1`. Sends a heartbeat with its playback position, and runs scheduled commands at an exact server time.
2. **Controller app** (Next.js PWA). The only user interface. Runs in a laptop browser or installed on an Android phone. Writes commands and shows both laptops’ state live.
3. **Firebase** (free Spark plan). Google sign-in, plus Realtime Database for room state, presence (`onDisconnect`) and clock offset (`.info/serverTimeOffset`).

Every command, from any device, is written to the room. Both agents receive it and run it at the same server time. A phone never talks to a laptop directly, so this works across cities and mobile data.

*Diagram: Every command reaches both laptops through Firebase (architecture · 2 controllers, Firebase, 2 laptop agents)*

No device connects to another directly, so a phone on mobile data controls both laptops the same way a laptop browser does.

### Stack (every item is free)

| Layer | Choice | Notes |
| --- | --- | --- |
| Controller framework | Next.js (App Router), TypeScript strict, React | Client-rendered pages talking to Firebase; no API routes are required |
| Styling | Tailwind CSS + CSS variables for design tokens |  |
| Motion | `motion` (Framer Motion) | Respect `prefers-reduced-motion` |
| PWA | Web app manifest + service worker via `@serwist/next` | Installable from Chrome on Android |
| Icons | `lucide-react` |  |
| Fonts | Google Fonts through `next/font` | Open licences, self-hosted at build time |
| Auth | Firebase Authentication, Google provider |  |
| Realtime data | Firebase Realtime Database, Spark plan | No per-operation quotas; 1 GB stored, 10 GB downloaded a month, 100 connections |
| Desktop agent | Python 3.12: `httpx`, `httpx-sse`, `pystray`, `Pillow`, `keyring`, `platformdirs` | Packaged with PyInstaller |
| Agent distribution | GitHub Releases | Windows `.exe` first; macOS and Linux builds later |
| Hosting | Vercel Hobby plan | Personal, non-commercial use |
| Tests | Vitest, Playwright, pytest, Firebase Emulator Suite |  |

Do not add any paid service, paid API, or anything that needs a credit card. If a feature seems to need one, stop and ask.

## Repository structure

Use a pnpm workspace for the TypeScript parts. The Python agent lives beside it with its own tooling.

```
infinite-screens-pact/
  SPEC.md                      this document
  README.md                    setup, Firebase steps, how to run each part
  pnpm-workspace.yaml
  apps/
    web/                       Next.js controller + PWA (deployed to Vercel)
      src/app/                 routes (see Screens)
      src/components/          UI components, one folder per screen area
      src/components/cinema/   shared cinematic primitives (grain, letterbox, title card, leader countdown)
      src/lib/firebase.ts      client init from NEXT_PUBLIC_ env vars
      src/lib/room.ts          typed RTDB reads/writes for a room
      src/config/pact.ts       the two users, Letterboxd links, favourites
      src/styles/tokens.css    colour, type and motion tokens
      public/manifest.webmanifest, icons/
  packages/
    protocol/                  shared TypeScript types + constants for the RTDB schema and commands
      schema.json              JSON Schema of the same messages, used by the Python agent's tests
  agent/                       Python desktop agent
    pyproject.toml
    pact_agent/
      main.py                  entry point, tray icon, lifecycle
      auth.py                  browser link flow, token refresh, keyring storage
      rtdb.py                  REST streaming listener + writes
      clock.py                 server time offset
      vlc.py                   VLC launch + HTTP control
      sync.py                  command scheduler + drift logic
      tracks.py                English audio/subtitle selection
      filehash.py              same-file fingerprint
    tests/
    build/pact-agent.spec      PyInstaller spec
  firebase/
    database.rules.json        security rules
    firebase.json              emulator config
  .github/workflows/
    web-ci.yml                 lint, typecheck, test
    agent-release.yml          build the Windows exe on a tag and attach it to a GitHub Release
```

`packages/protocol` is the single source of truth for message shapes. When you change a message, update the TypeScript types, `schema.json` and the Python code in the same commit.

## Firebase: Google auth, Realtime Database schema, security rules

Only two Google accounts can ever read or write anything. The allowlist lives in the security rules, so it holds even if the client code is changed.

### Setup the README must walk through

1. Create a Firebase project on the Spark plan. Do not enable billing.
2. Authentication: enable the Google provider. Add the Vercel domain and `localhost` to authorised domains.
3. Create one Realtime Database instance.
4. Copy the web config into `apps/web/.env.local` as `NEXT_PUBLIC_FIREBASE_*` variables, and into the same variables in Vercel.
5. Put the two allowed email addresses into `firebase/database.rules.json`, then deploy the rules with `firebase deploy --only database`. This works on the free plan.

Never use the Firebase Admin SDK or a service-account key in the web app or the agent. The one exception is the local-only admin script described under “Agent sign-in” below, which is never shipped.

### Database layout

There is exactly one shared space, at `/pact`. Times are milliseconds. `*At` fields are server time.

```
/pact
  members/{uid}          { name, photoURL, email, letterboxdUrl, joinedAt }
  presence/{uid}/{deviceId}
                         { kind: "agent" | "controller", platform, connectedAt }
                         written on connect, removed by onDisconnect()
  agents/{uid}           { version, vlcRunning,
                           file: { name, sizeBytes, fingerprint, durationMs } | null,
                           tracks: { audio: [{ id, lang, label }], subtitles: [{ id, lang, label }],
                                     selectedAudio, selectedSubtitle },
                           userOffsetMs }
  state/{uid}            { positionMs, playing, rate, reportedAt }      heartbeat, overwritten
  command                { id, type, positionMs?, deltaMs?, trackId?, rate?,
                           executeAt, issuedBy, issuedFrom, issuedAt }   latest command only
  acks/{uid}             { commandId, status: "done" | "failed", error?, at }
  settings               { autoCorrect, driftToleranceMs, heartbeatMs }
```

Only the latest command is stored. Nothing about a session is kept once it ends. Agents may clear `state/{uid}` and `agents/{uid}/file` when VLC closes.

### Command types

| `type` | Fields | Effect on both agents at `executeAt` |
| --- | --- | --- |
| `play` | `positionMs` | Seek to `positionMs + userOffsetMs`, then resume |
| `pause` | `positionMs` | Pause, then seek to `positionMs + userOffsetMs` so both rest on the same frame |
| `seek` | `positionMs` | Seek; keep the current play/pause state |
| `nudge` | `deltaMs` (for example -10000 or +30000) | Seek relative to the room position the issuer saw |
| `set_audio` / `set_subtitle` | `trackId` or `"english"` | Select that track; `"english"` reruns the English rule |
| `set_rate` | `rate` | Used only by auto-correct, never shown as a button |

Controllers always turn a nudge into an absolute `positionMs` before writing, using the room position they display. That way both laptops land on the same frame even if they had drifted.

### Security rules requirements

- Deny everything by default.
- `/pact` can be read only when `auth != null`, `auth.token.email_verified == true` and `auth.token.email` is one of the two allowed addresses.
- `members/$uid`, `presence/$uid`, `agents/$uid`, `state/$uid` and `acks/$uid`: writable only when `auth.uid == $uid` and the email check passes.
- `command`: writable by either allowed user. Validate that `issuedBy == auth.uid`, that `type` is one of the listed values, that `executeAt` is a number between `now` and `now + 10000`, and that `issuedAt == now`.
- `settings`: writable by either allowed user, with typed and range-checked fields.
- Add `.validate` rules for every field’s type. Reject unknown children with `$other: { ".validate": false }`.
- Write rule tests with `@firebase/rules-unit-testing` against the emulator: an outsider is denied everywhere, a member cannot write the other member’s state, and a command with a past `executeAt` is rejected.

### Agent sign-in (no service account on the laptops)

1. On first start, the agent opens a local HTTP server on a random port and opens the browser at `https://<app>/link-agent?port=<port>&state=<random>`.
2. The user signs in with Google on that page. It checks the account is allowed, then redirects the browser to `http://127.0.0.1:<port>/callback#state=<state>&token=<firebase refresh token>`.
3. The agent’s callback page reads the fragment and posts it to its own `/token` endpoint (same origin). The agent checks `state`, then stores the refresh token in the OS keychain through `keyring`.
4. The agent exchanges the refresh token at `https://securetoken.googleapis.com/v1/token?key=<web API key>` for an ID token, refreshes it about 5 minutes before it expires, and calls the database REST API with `?auth=<idToken>`.
5. The agent therefore acts as that user, and the same security rules apply to it.

Include `scripts/revoke-sessions.ts`, run by hand on the owner’s own machine with a service-account key that is listed in `.gitignore` and never committed, to revoke a user’s refresh tokens if a laptop is lost. The README must explain this.

## Sync engine specification

Target: both laptops within 150 ms of each other after any command, and back within 300 ms after any drift. Every command carries a future server time, so network lag never shows on screen.

### 1. One shared clock

- **Controllers** read `.info/serverTimeOffset` from the Firebase JS SDK. `serverNow() = Date.now() + offset`.
- **Agents** cannot use that over REST. They estimate the offset themselves: 7 times, PUT `{".sv": "timestamp"}` to `/pact/clock/{uid}` and record the local send and receive times. Take the sample with the shortest round trip: `offset = serverTs - (t0 + t1) / 2`. If the PUT response does not contain the resolved timestamp, GET it straight after. Repeat every 10 minutes and after every reconnect. Use `time.monotonic()` for intervals. Add `clock/$uid` to the schema and rules (owner-writable, number only).

### 2. Scheduled commands

- A controller writes `command` with `executeAt = serverNow() + 700` (configurable lead time) and a fresh `id`.
- An agent that receives a command prepares straight away (pre-seek while paused, see section 4), waits until its local estimate of `executeAt`, then acts.
- **Late arrival.** Up to 3 s late: act at once, and if the command is `play`, add the lateness to the target position. More than 3 s late: treat it as a hard re-sync to the room timeline.
- **Superseded.** A newer command replaces any command still waiting. Only the latest `id` counts.
- After acting, the agent writes `acks/{uid}` and an immediate heartbeat.

### 3. The room timeline

The last `play` or `seek` while playing defines where the movie should be: `expected(t) = positionMs + (t - executeAt) x rate`. A pause freezes it at the pause `positionMs`. Each agent corrects itself toward this timeline. No laptop is the leader, so nobody has to decide whose clock wins.

### 4. VLC precision rules

- VLC’s HTTP `seek` takes whole seconds. Controllers round every `positionMs` they write to a whole second. Verify this against the installed VLC; if the interface accepts finer values, use them and record that in the README.
- **Play from paused.** Pre-seek to the target whole second while paused, then send resume exactly at `executeAt`. Both laptops start on the same frame. A fractional `userOffsetMs` is applied by shifting the resume moment, not the seek position.
- **Pause.** Pause at `executeAt`, then seek both laptops to the same whole second.
- **Accurate seeking.** Launch VLC with `--no-input-fast-seek` so seeks land on the exact second, not the nearest keyframe.
- **Position estimator.** VLC’s `status.json` reports `time` in whole seconds. Poll it every 100 ms while playing. The moment `time` steps up is a known instant, accurate to about 50 ms. Extrapolate from the latest step with the monotonic clock and the current rate. Reset after any seek, pause or rate change. Every heartbeat uses this estimate, never the raw `time`.

### 5. Drift display and auto-correct

- Each controller computes, for each laptop, `estimated = positionMs + (playing ? (serverNow() - reportedAt) x rate : 0)`, and shows the gap between the two in seconds to one decimal place.
- Badge colours: in sync under 0.3 s, drifting from 0.3 s to 2 s, out of sync above 2 s.
- Auto-correct (`settings.autoCorrect`, on by default) runs inside each agent against the room timeline:
  - under `driftToleranceMs` (default 300): do nothing;
  - 300 ms to 3 s: set rate to 1.05 if behind or 0.95 if ahead, back to 1.0 once within 100 ms;
  - over 3 s: schedule a hard re-sync (pre-seek, then resume at a time 1.5 s ahead).
- VLC keeps the audio pitch during rate changes, so the nudge should not be noticeable. Never auto-correct during the first 3 s after a command.

### 6. Manual Sync control

The Sync sheet shows both profiles with live timestamps. The user picks one target:

- **Match Darsh**: the room jumps to Darsh’s estimated position;
- **Match Hitarth**: the same for Hitarth;
- **Go to time**: a typed `HH:MM:SS`, validated against the movie length.

The controller writes one `seek` command, or a `play` command if the room was playing, with that position. Both laptops move together, even the one already at that time.

### 7. Same-file check and personal offset

- Fingerprint = file size + SHA-256 of the first 4 MiB and last 4 MiB + duration. Compute it in a background thread when a movie opens.
- Matching fingerprints: show “Same print”. Different fingerprints: show “Different prints” and suggest calibrating.
- Calibration: each user can set `userOffsetMs` (range -60 000 to +60 000, steps of 100 ms) for their own laptop. Use this when two releases differ, for example one has a longer studio logo.

### 8. Presence and gating

- Each agent and controller writes `presence/{uid}/{deviceId}` on connect and registers `onDisconnect().remove()`. Agents cannot register onDisconnect over REST, so they PUT presence with a server-timestamp \`lastSeen\` every 20 s, and controllers treat agent presence older than 45 s as offline.
- Playback controls unlock only when both users have an online agent with VLC running and a movie open. Otherwise the controller shows who is missing and why.
- When an agent comes back mid-movie, it reads `command` and `settings`, then re-syncs to the room timeline.

### 9. Heartbeat

`state/{uid}` is written every `settings.heartbeatMs` (default 2000) while playing, on change while paused, and straight after every command. Agents never listen to the other agent’s `state`: only controllers read it.

## Desktop agent (Python) specification

The agent is a tray app with no main window. It is the only code that touches VLC. Build it on `asyncio`, with one task each for the command stream, VLC polling, heartbeat, clock sync and token refresh.

### Tray menu

- Status line: signed in as, VLC state, sync gap.
- **Open movie...**: a native file picker (`tkinter.filedialog`, bundled with Python), then launch VLC with that file.
- **Open controller**: opens the web app in the browser.
- **Start with my computer**: on Windows, an `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` entry.
- **Relink account**, **Open logs**, **Quit**.

Phase 4 adds an “Open with The Infinite Screens Pact” entry in the Windows right-click menu for `.mkv`, `.mp4`, `.avi` and `.mov`, registered under `HKCU` only so no admin rights are needed.

### Finding and launching VLC

- Find VLC: on Windows, the `InstallDir` value under `HKLM\SOFTWARE\VideoLAN\VLC`, then the default Program Files paths. On macOS, `/Applications/VLC.app/Contents/MacOS/VLC`. On Linux, `vlc` on `PATH`. If none is found, show a tray notification linking to videolan.org.
- If a VLC already runs without the agent’s HTTP interface, ask before closing it.
- Launch with these flags (check each with `vlc -H` for the installed version and drop any it rejects):

```
--no-one-instance
--extraintf=http --http-host=127.0.0.1 --http-port=<free random port>
--http-password=<random per launch, kept in memory only>
--no-input-fast-seek
--start-paused
--audio-language=en,eng,english
--sub-language=en,eng,english
--play-and-pause
```

- Bind only to `127.0.0.1`. Never log the password.

### Controlling VLC

All calls are `GET /requests/status.json?command=...` with basic auth (empty user, the launch password):

| Action | Command |
| --- | --- |
| Resume / pause | `pl_forceresume` / `pl_forcepause` |
| Seek to a whole second | `seek&val=<seconds>` |
| Playback rate | `rate&val=1.05` |
| Audio / subtitle track | `audio_track&val=<id>` / `subtitle_track&val=<id>` |
| Read state | no command: `state`, `time`, `length`, `rate`, `information` |

### English audio and subtitles (`tracks.py`)

1. The launch flags pick English when the file tags its tracks.
2. After the file loads, read the streams from `information.category`. If the selected audio is not English but an English track exists, switch to it. Match on the language field first (`en`, `eng`, `English`), then on track names.
3. Subtitles: prefer a full English track over one labelled Forced or SDH. If only Forced exists, use it. If there is none, turn subtitles off and report “No English subtitles in this file”.
4. Work out how VLC numbers tracks for the `audio_track` command by testing with a multi-track MKV. Write down what you find in `tracks.py` and the README.
5. Publish the track list and the selection to `agents/{uid}/tracks` so the controller can show it.

### Talking to Firebase over REST

- Stream `/pact/command.json` and `/pact/settings.json` with `Accept: text/event-stream` and `?auth=<idToken>`. Handle `put`, `patch` and `keep-alive`. On `cancel` or `auth_revoked`, refresh the token and reconnect with exponential backoff (1 s up to 30 s).
- Writes are PUT or PATCH to `/pact/<path>.json?auth=<idToken>`.
- Bake the Firebase web config (API key, database URL, project ID) into a generated `config.json` at build time. These values are public; no secrets ship in the exe.

### Robustness

- Single-instance lock, so a second launch focuses the first.
- Rotating log files in `platformdirs.user_log_dir`, never containing tokens.
- If VLC is closed by the user, clear `agents/{uid}/file` and `state/{uid}`, and show “VLC closed” to the controllers.
- On sleep and resume, re-run clock sync and reconnect the stream.

### Packaging

- PyInstaller one-file build with a tray icon you design (original artwork, see Design direction).
- The GitHub Actions workflow builds on a version tag and attaches the `.exe` to a GitHub Release.
- The exe is unsigned, so Windows SmartScreen will warn on first run. The README must show the “More info, then Run anyway” steps. Free signing for open-source projects (for example SignPath Foundation) is optional later.

### Tests

- pytest with a fake VLC HTTP server built on `http.server` and an injectable clock.
- Cover: scheduled execution timing, late and superseded commands, the position estimator, each auto-correct band, English track selection on sample stream lists, and token refresh.

## Controller app (Next.js PWA) features

The controller is the same app on a laptop browser and an Android phone. Lay it out phone-first, then widen it for laptops.

### Sign-in and access

- Google sign-in with `signInWithPopup`. On Vercel, also add a rewrite from `/__/auth/:path*` to `https://<project>.firebaseapp.com/__/auth/:path*` and set `authDomain` to the app’s own domain. This keeps sign-in working in Chrome and in the installed PWA despite third-party storage blocking.
- An account that is not one of the two gets a “This screening is private” screen and is signed out. Never show room data to it.
- First sign-in writes `members/{uid}` from the Google profile plus the Letterboxd URL in `pact.ts`.

### Live room view

- One card per person: photo, name, agent online or offline, VLC state, movie file name, a live timestamp ticking with tabular figures, playback rate if not 1.0, and the selected audio and subtitle tracks.
- Between the cards: the gap in seconds with its badge (in sync, drifting, out of sync) and the same-print check.
- Everything updates from one listener on `/pact`. Show the time since each card’s last heartbeat when it is older than 6 s.

### Transport controls

- Play/pause as the largest control.
- Back 10 s and forward 10 s; a long press on either does 30 s.
- A scrub bar over the movie length. Dragging shows the target time; releasing sends one `seek`.
- Laptop keyboard shortcuts: Space play/pause, Left/Right 10 s, Shift+Left/Right 30 s, S opens Sync, T opens Tracks.
- Controls are disabled, with the reason shown, until the gating rule in the sync engine passes.
- On Android, a short vibration (`navigator.vibrate`) confirms each command.

### Feedback

- After each command, a toast names who did what and where: “Hitarth paused at 01:12:44”.
- Each laptop’s ack shows as a tick or a failure with its error.
- An in-memory list of the last 10 commands for the current session. It is never written to the database.

### Sync sheet

The Match Darsh, Match Hitarth and Go to time options from the sync engine, each showing the position it will jump to, plus a confirm button. Opening it does not pause the movie.

### Tracks sheet

Audio and subtitle lists for each laptop, an “English for both” button, and a subtitles-off option. Changing one person’s track does not change the other’s unless “Apply to both” is ticked.

### Settings

- Auto-correct on or off, drift tolerance (100 to 1000 ms), heartbeat interval (1 to 5 s).
- Personal offset for your own laptop, with a nudge control in 100 ms steps.
- “Keep this screen awake” using the Screen Wake Lock API, off by default.
- Agent setup: a download link to the latest GitHub Release and the link-agent steps.
- Sign out.

### PWA requirements

- Manifest: name “The Infinite Screens Pact: A Lifetime of Cinema”, short name “Screens Pact”, `display: standalone`, portrait-first, theme and background colours from the design tokens, maskable icons at 192 and 512 px.
- The service worker caches the app shell only. Room data always comes live. When offline, show a banner and disable the controls.
- Must pass Chrome’s installability check and score 90 or more on Lighthouse for PWA, accessibility and best practices.

### Accessibility

- Touch targets at least 48 px. Visible focus rings. Every icon button has a label.
- Text contrast at least 4.5:1 on the dark theme.
- Live timestamps use `aria-live="off"`; command toasts use `aria-live="polite"`.
- All motion turns off under `prefers-reduced-motion`.

## Design direction: cinema-legend visual language

The app should feel like a projection booth built for two people. It should look like modern prestige filmmaking: the precision, lighting and typography of great directors at work. It must not look like a retro theme.

### Influences, and what to borrow from each

Borrow craft techniques only. Never copy a specific poster, title sequence, logo, still, character or line of dialogue.

| Influence | What to borrow | Where it shows up |
| --- | --- | --- |
| Christopher Nolan | Time as structure: large-format scale, timecode treated as a hero element, parallel timelines that converge | Huge tabular timecodes; the two playback timelines drawn as parallel strips that slide into line on sync |
| David Fincher | Clinical precision: a tight grid, a desaturated green-yellow grade, type that snaps in on exact frames | Layout grid, status states, error screens, the way numbers update |
| Quentin Tarantino | Chapter title cards: bold condensed type on black that splits a story into parts | Section headers and screen transitions (“Chapter One: The Countdown”) |
| Martin Scorsese | The freeze-frame with a name callout, energetic whip-pan cuts | Command toasts: a frozen frame of the timecode with who did it stamped across it |
| Steven Spielberg | Warm backlight and a sense of wonder: a projector beam through haze | The glow behind Play, the empty and waiting states |
| The Godfather era (Coppola, with Pacino and De Niro) | Chiaroscuro: hard top light, deep shadow, warm amber skin tones | Profile cards lit from above, falling into black |
| Star performers (De Niro, Pacino, Downey Jr.) | Presence and confidence | The tone of the copy: short, assured, a little dramatic. Never imitate or quote them |

Do not use: photos or likenesses of real actors or directors, movie posters, film stills, studio or franchise logos, imitations of famous title designs, film quotes, VHS or synthwave looks, neon marquee bulbs, cartoon popcorn and tickets. All imagery must be original: drawn with SVG, CSS, type and light.

### Design tokens (`tokens.css`)

| Token | Value | Use |
| --- | --- | --- |
| `--ink` | #0A0A0B | Page background, the theatre dark |
| `--ink-raised` | #141416 | Cards and sheets |
| `--celluloid` | #EDE6D6 | Main text, warm ivory like a lit screen |
| `--celluloid-dim` | #A39D90 | Secondary text |
| `--tungsten` | #E8A33D | Primary accent: Play, focus rings, the projector glow |
| `--steel` | #8FA3B8 | Time elements, timelines, scrub bar |
| `--grade-sync` | #6FA394 | In sync |
| `--grade-drift` | #D9A441 | Drifting |
| `--grade-break` | #B5432F | Out of sync, errors |
| `--rule` | rgba(237, 230, 214, 0.10) | Hairlines and dividers |

The app is dark only. Check every text and background pair for at least 4.5:1 contrast and adjust values that fail.

### Typography (all Google Fonts, open licences)

- **Display:** Bodoni Moda, for the app name, opening titles and big moments. Classic, high-contrast and serious.
- **Chapter cards and labels:** Barlow Condensed, semibold, uppercase, wide letter spacing.
- **Interface text:** Inter.
- **Timecodes:** JetBrains Mono with tabular figures, formatted `HH:MM:SS` with seconds stepping crisply and never jittering in width.

### Texture, light and framing

- A film-grain overlay made from SVG `feTurbulence`, at about 4% opacity, re-seeded at 12 fps. It is static under reduced motion.
- A soft vignette at the screen edges.
- On laptops, the main stage sits inside a 2.39:1 letterbox, with the black bars holding the status line and navigation. On phones, the bars become a slim top status strip and the bottom control deck.
- Light comes from above: cards carry a faint warm gradient at the top edge and fall into `--ink`.

### Motion

- Easing like a camera dolly: `cubic-bezier(0.22, 1, 0.36, 1)`. Durations 200, 400 and 800 ms. No bouncy springs.
- Transitions between screens use a chapter card: 600 ms in, a beat, 400 ms out. Skip it on repeat visits within a session.
- Every animation has a reduced-motion version that cross-fades or is instant.

### Signature moments (build all of these)

1. **Opening titles.** After sign-in, a title card fades up: “The Infinite Screens Pact”, a beat, then “A Lifetime of Cinema”, then a credit line “A pact between Darsh & Hitarth”. Tap to skip. Shown once per day.
2. **The countdown leader.** When anyone presses Play, every controller shows an original, leader-style countdown: a ring with a sweeping hand and a falling number, timed to finish exactly at `executeAt`. It replaces the countdown the two friends used to do over Google Meet.
3. **Convergence.** On a sync, the two timelines are drawn as film strips with sprocket holes. They slide into line and lock with a short tungsten flash.
4. **Freeze-frame toasts.** A command toast looks like a frozen frame: the timecode large, the person’s name stamped across it at an angle, gone after 2.5 s.
5. **Intermission.** After 2 minutes on pause, the stage shows an “Intermission” card with the paused timecode and who paused.
6. **Slate cards.** Each person’s card is laid out like a clapperboard slate: Production (the app name), Roll (the movie file), Scene (current timecode) and Take (commands this session).
7. **End credits.** When the movie reaches its end, the stage rolls short credits: the film’s file name, running time watched together and “Screened by Darsh & Hitarth”. Nothing is stored.
8. **The favourites shelf.** On the profile screen, each person’s four favourites from `pact.ts` appear as typographic title cards (title and year in display type, no posters). Shared favourites get a tungsten underline.

### Sound (optional, off by default)

A quiet projector-shutter click on each command, generated with the Web Audio API. No audio files.

## Screens and components

### Routes

| Route | Screen name in the UI | Purpose |
| --- | --- | --- |
| `/` | The Lobby | Opening title and the Google sign-in button. Signed-in members go straight to `/booth` |
| `/private` | This screening is private | Shown to any other Google account, then signs it out |
| `/booth` | The Booth | The main control screen: both slates, the gap, the timelines, the control deck |
| `/pact` | The Pact | Both profiles, Letterboxd links, the favourites shelf, personal offsets |
| `/setup` | Pre-production | First-run checklist: VLC installed, agent downloaded, agent linked, test command sent |
| `/link-agent` | Linking the projector | The agent sign-in flow from the Firebase section |
| `/settings` | Settings | Everything under Settings in the controller features |

Sync and Tracks are bottom sheets on phones and side panels on laptops, not separate routes.

### The Booth, phone layout (top to bottom)

1. Status strip in the top letterbox bar: both agents’ online dots, a connection indicator, the settings icon.
2. The two slate cards, stacked, each with its live timecode.
3. The gap badge and the same-print check, centred between the slates.
4. The two timelines as film strips with a shared playhead.
5. The control deck in the bottom bar: back 10, play/pause, forward 10, then the scrub bar, then Sync and Tracks buttons.

The laptop layout puts the two slates side by side inside the 2.39:1 stage, with the timelines and control deck beneath.

### States every screen must design

- Loading: a projector warm-up glow, never a generic spinner.
- Waiting for the other person: their slate shows “Awaiting Hitarth” or “Awaiting Darsh” in dim type, and the controls explain why they are locked.
- VLC closed or no movie open: the slate says so and links to the tray agent’s Open movie.
- Offline: a banner in the top bar, controls disabled.
- Error: clinical and specific (“Hitarth’s laptop could not seek: VLC did not respond”), with a Retry.

### Shared components (`components/cinema/`)

| Component | What it does |
| --- | --- |
| `FilmGrain` | The grain overlay; static under reduced motion |
| `Letterbox` | The 2.39:1 stage with bars that hold content |
| `ChapterCard` | Full-screen chapter title transition |
| `Timecode` | Tabular `HH:MM:SS` display that never shifts width |
| `Slate` | A person’s clapperboard card |
| `GapBadge` | Gap in seconds plus in sync, drifting or out of sync |
| `FilmStripTimeline` | Two strips, sprocket holes, shared playhead, convergence animation |
| `LeaderCountdown` | The countdown ring timed to `executeAt` |
| `FreezeFrameToast` | The command toast |
| `ProjectorGlow` | The warm light behind primary actions and empty states |
| `TitleCard` | Typographic film card for the favourites shelf |

Build each one with a small local preview page at `/dev/components`, removed from production builds, so the look can be checked in isolation.

## Deployment, hosting and distribution

Deploy the controller to Vercel on the free Hobby plan. It is meant for personal, non-commercial projects, which this is. Vercel builds Next.js with no extra setup, which no free alternative matches. The app is mostly client-side, so its usage will stay far inside the free limits.

### Vercel setup

1. Import the GitHub repo into Vercel and set the root directory to `apps/web`.
2. Add every `NEXT_PUBLIC_FIREBASE_*` variable for Production and Preview.
3. In `next.config`, add the `/__/auth/:path*` rewrite to the Firebase auth handler described in Sign-in and access.
4. Optional: a free subdomain of a domain the owner already has, for example `pact.thedarshtank.dev`. Add it to Firebase’s authorised domains.
5. Every push to `main` deploys to production. Pull requests get preview URLs. Add each preview domain pattern you need to Firebase’s authorised domains, or test sign-in on production and `localhost` only.

### Firebase

Deploy security rules with `firebase deploy --only database` from the `firebase/` folder. Keep the project on the Spark plan. No Cloud Functions, because they require the paid plan.

### Agent releases

- `agent-release.yml` runs on tags like `agent-v0.1.0`, builds the Windows exe on a `windows-latest` runner, and attaches it to a GitHub Release. GitHub Actions and Releases are free within the account’s included minutes.
- The controller’s setup page links to `https://github.com/<owner>/<repo>/releases/latest`.

### Free-tier limits to stay inside

| Service | Limit that matters | Expected use |
| --- | --- | --- |
| Firebase Realtime Database | 10 GB downloaded a month, 100 connections | Roughly 25 to 60 MB per 5-hour movie, 4 connections |
| Firebase Authentication | Free for Google sign-in | 2 users |
| Vercel Hobby | Personal, non-commercial use | A small client-side app |
| GitHub Actions | Included free minutes | A few agent builds a month |

Add a small “Usage” note to the README explaining how to check Realtime Database usage in the Firebase console.

## Build phases and acceptance criteria

Build in five phases. Finish each one, run its checks, report what to test by hand, then stop and wait.

### Test movie (make this first)

Add `scripts/make-test-video.sh` (and a `.ps1` version for Windows) that uses ffmpeg (free) to generate a 10-minute MKV with:

- the running timecode burned into the picture in `HH:MM:SS.mmm`, large and centred;
- two audio tracks, tagged `hin` (default) and `eng`, each a different tone;
- two subtitle tracks, tagged `hin` (default) and `eng`, each showing its language and the time.

The Hindi defaults prove the English selection really switches tracks. Placing both laptops’ screens side by side in a phone photo shows the sync accuracy directly.

### Phase 0: Foundations

- [ ] pnpm workspace, TypeScript strict, ESLint, Prettier, Vitest; Python project with ruff and pytest.
- [ ] `packages/protocol` with every message type and `schema.json`.
- [ ] Firebase emulator config, `database.rules.json`, and rule tests that pass.
- [ ] CI runs lint, typecheck and tests on every push.

**Done when:** `pnpm dev` starts the web app, `pnpm test` and `pytest` pass, and the rule tests prove an outsider is denied.

### Phase 1: Sign-in and the look

- [ ] Design tokens, fonts, `FilmGrain`, `Letterbox`, `ChapterCard`, `Timecode`, `Slate` and the `/dev/components` preview.
- [ ] The Lobby with opening titles, Google sign-in, `/private` for other accounts, `members` written on first sign-in.
- [ ] The Booth skeleton showing live controller presence for both users.
- [ ] Deployed to Vercel with sign-in working on the production URL.

**Done when:** both allowed accounts reach the Booth on laptop and phone, a third account lands on `/private`, and the design is shown for review before Phase 2 begins.

### Phase 2: The agent drives VLC

- [ ] Agent: find and launch VLC, HTTP control, the position estimator, the link-agent flow, token storage and refresh, clock sync, presence, heartbeat.
- [ ] Scheduled `play`, `pause`, `seek` and `nudge`, with acks.
- [ ] Controller: transport controls, slates with live timecodes, the gap badge, gating, the countdown leader, freeze-frame toasts.

**Done when:** with the test movie open on two laptops on different networks, play, pause, seek and ±10 s from either laptop or either phone leave the burned-in timecodes within 150 ms of each other, and acks report each command ran within 50 ms of `executeAt`.

### Phase 3: Staying in sync

- [ ] Room timeline, auto-correct bands, the Sync sheet with all three targets, the convergence animation.
- [ ] English track selection with every fallback, the Tracks sheet.
- [ ] Same-print fingerprint and personal offsets.
- [ ] Reconnect and sleep handling.

**Done when:** the test movie opens with English audio and subtitles on both laptops, a deliberate 2 s drift corrects itself within 45 s without a visible jump, a 10 s drift re-syncs at once, and an agent restarted mid-movie rejoins in sync.

### Phase 4: Premiere

- [ ] Every remaining signature moment: intermission, end credits, the favourites shelf on The Pact.
- [ ] Settings, Pre-production checklist, PWA manifest, service worker, icons.
- [ ] Tray extras: start with my computer, the right-click “Open with” entry.
- [ ] The agent release workflow, and a full README.

**Done when:** the PWA installs from Chrome on Android and controls a real movie, Lighthouse scores 90 or more for PWA, accessibility and best practices, a tagged release produces a working exe, and a full movie of at least 3 hours plays through in sync.

## Hard rules for Claude Code

1. **Free only.** No paid service, paid API, trial, or anything needing a credit card. Firebase stays on Spark. If something seems to need payment, stop and ask.
2. **Two users only.** Access is enforced in the security rules, not just in the UI. Never weaken the rules to make something work.
3. **No secrets in the client or the agent.** Only public Firebase web config ships. No service-account keys anywhere except the local revoke script, which stays in `.gitignore`.
4. **VLC stays local.** Its HTTP interface binds to `127.0.0.1` with a random per-launch password. Never expose it to the network.
5. **Original visuals only.** No actor or director photos or likenesses, no posters, stills, studio logos, copied title designs or film quotes. Draw everything with SVG, CSS, type and light.
6. **No scraping.** Do not fetch or scrape Letterboxd or any other site. Personal details come from `pact.ts`.
7. **Nothing kept after a session.** Store only the latest state. No playback history, watch logs or analytics.
8. **Verify what you are unsure of.** For VLC flags, HTTP commands and track numbering, test against a real VLC 3.x and write down what you found. Do not guess.
9. **One phase at a time.** Stop at the end of each phase with a short test script for the owner. Do not start the next phase until told to.
10. **Keep the protocol in step.** Any message change updates `packages/protocol`, `schema.json`, the security rules and the Python agent together.
11. **Tests with the code.** Every sync rule in the sync engine section has a unit test. Rule changes need rule tests.
12. **Ask when something here is unclear or contradicts itself**, instead of choosing silently.
