# Greenlight — Job Matching

A mobile-first, Tinder-style job-matching web app with an emerald-green identity. Upload a resume, swipe through roles ranked by resume match, and get direct application links emailed whenever you swipe right.

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4 (theme tokens in `src/index.css`)
- Framer Motion for spring-based drag physics and transitions
- Lucide icons, Plus Jakarta Sans

## Getting started

```bash
npm install
npm run dev      # start the dev server
npm run build    # type-check + production build
npm run lint     # oxlint
```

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

- Jobs are mock data in `src/data/jobs.ts`; match scores are static.
- Sending the email is simulated in `src/lib/email.ts`. Replace `sendApplicationLink` with a real API call when a backend is available.
- Profile, matches, saved, and passed jobs persist in `localStorage` (`greenlight:*` keys). Resume files are not uploaded anywhere; only the file name and size are stored.
