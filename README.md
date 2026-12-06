# Greenlight — Job Matching

A mobile-first, Tinder-style job-matching web app with an emerald-green identity. Upload a resume, swipe through roles ranked by resume match, and get direct application links emailed whenever you swipe right.

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4 (theme tokens in `src/index.css`)
- Framer Motion for spring-based drag physics and transitions
- Lucide icons, Plus Jakarta Sans

## Repository layout

| Path | What |
| --- | --- |
| `src/` | React app (web + Android UI) |
| `android/` | Capacitor Android project (Google Play) |
| `server/` | NestJS API on Cloud Run ([server/README.md](server/README.md)) |
| `infra/terraform/` | GCP infrastructure |
| `.github/workflows/` | CI, API deploy, Android release to Play |
| `docs/ARCHITECTURE.md` | **System architecture, scaling plan, Play publishing checklist** |

## Getting started

```bash
npm install
npm run dev      # start the dev server
npm run build    # type-check + production build
npm run lint     # oxlint
```

## Android

Requires JDK 21 and the Android SDK (platform 37).

```bash
npm run build && npx cap sync android
npx cap open android                     # Android Studio, or:
cd android && ./gradlew assembleDebug     # app/build/outputs/apk/debug/app-debug.apk
./gradlew bundleRelease                   # signed AAB for Play (see android/keystore.properties.example)
```

Releases to Google Play run from CI when you push a `vX.Y.Z` tag. See [docs/ARCHITECTURE.md §9](docs/ARCHITECTURE.md).

## Screens

| Screen | Component |
| --- | --- |
| Resume upload & onboarding (PDF/DOCX drag-and-drop, email, animated matching progress) | `src/components/Onboarding.tsx` |
| Swipe deck (3-card depth stack, header with badge, floating action bar) | `src/components/SwipeDeck.tsx`, `SwipeCard.tsx`, `ActionBar.tsx`, `Header.tsx` |
| Full job description slide-up sheet | `src/components/JobDetailSheet.tsx` |
| Match & email-sent toast ("Open Link Now" / "Keep Swiping") | `src/components/MatchToast.tsx` |
| Matches / saved history with "Email Sent" status and Apply ↗ links | `src/components/MatchesView.tsx` |
| Profile / resume and stats | `src/components/ProfileView.tsx` |

## Interactions

- **Drag** a card: it tilts with horizontal offset; an `APPLY` stamp fades in when dragging right, `PASS` when dragging left, `SAVE` when dragging up. Past the threshold (or with a quick flick) the card flings off-screen; otherwise it springs back.
- **Buttons**: Rewind, Pass, Save, Match.
- **Keyboard**: `→` match, `←` pass, `↑` save, `Backspace` rewind, `Esc` closes the description sheet.

## Data & integrations

- The UI still runs on mock data (`src/data/jobs.ts`) and a simulated email (`src/lib/email.ts`). The backend in `server/` implements the real flow; connecting the UI to it is the next step ([docs/ARCHITECTURE.md §12](docs/ARCHITECTURE.md)).
- Profile, matches, saved, and passed jobs persist in `localStorage` (`greenlight:*` keys). Resume files are not uploaded anywhere; only the file name and size are stored.
