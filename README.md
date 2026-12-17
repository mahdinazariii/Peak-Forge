# Peak-Forge — Sports Coaching Platform

A full-stack platform that connects athletes and coaches: training and nutrition
programs, daily adherence tracking, direct & group chat, progress analytics,
personal records, and a gamification system — with a Free/Premium tier model.

Built as a Software Engineering course project.

> 📋 **مستندات ارائه فاز اول (تحلیل و طراحی):** **[README_PHASE1.md](README_PHASE1.md)**
> 🚀 **گزارش و راهنمای ارائه‌ی دوم (پیشرفت پیاده‌سازی، احراز هویت و تست‌ها):** **[README_PHASE2.md](README_PHASE2.md)**

## Tech Stack

| Layer     | Technology                                                    |
|-----------|---------------------------------------------------------------|
| Frontend  | React 18 + Vite, CSS3, SVG charts                             |
| Backend   | Node.js + Express (REST API)                                  |
| Database  | SQLite (file: `peak_forge.db`)                                |
| Auth      | JWT (7-day tokens) + bcrypt password hashing                  |

## Getting Started

```bash
cd backend
npm install
npm start          # serves the API and the built React app on http://localhost:3000
```

Open <http://localhost:3000/> — the Express server serves `frontend/dist` and `/api/*`.
For frontend development with hot reload:

```bash
cd frontend
npm install
npm run dev        # Vite dev server on http://localhost:5173 (proxies /api to :3000)
npm run build      # updates frontend/dist
```

Demo accounts (password: `123456`):

| Email               | Role    | Tier    |
|---------------------|---------|---------|
| `smoke.coach@pf.ir` | Coach   | Premium |
| `smoke.ath@pf.ir`   | Athlete | Premium |
| `negar.smoke@pf.ir` | Athlete | Free    |

Premium can also be unlocked in-app: any premium-locked (🔒) button opens a
dialog whose "خرید اشتراک" action flips the account tier (simulated payment).

## Architecture

```
Peak-Forge/
├── frontend/               # React + Vite SPA
│   ├── index.html
│   ├── vite.config.js
│   ├── dist/               # خروجی بیلد‌شده‌ی React (سروشده توسط Express)
│   └── src/
│       ├── App.jsx         # مدیریت احراز هویت، سبد خرید، دیالوگ‌ها و Sheetها
│       ├── api.js          # ارتباط متمرکز با API و توکن JWT
│       ├── styles/app.css  # استایل یکپارچه‌ی دارک/نارنجی
│       ├── components/     # PremiumModal, SearchBox, SheetModal (پروفایل، لیگ، فروشگاه، سبد)
│       └── pages/          # AuthPage, AthleteApp, CoachApp
├── icons/                  # آیکون‌های ناوبری و ماژول‌ها
├── docs/                   # user stories، قرارداد API، نمودارهای طراحی، پروتوتایپ
└── backend/
    └── src/
        ├── server.js       # Express bootstrap, mounts /api/* and serves frontend/dist
        ├── db.js           # SQLite connection (PRAGMA foreign_keys=ON), schema init
        ├── game.js         # XP awarding helpers
        ├── rules.js        # Pure business rules (adherence, XP/level/coins, digit normalization)
        ├── middleware/
        │   └── auth.js     # JWT sign (with jti)/verify, revoked_tokens check, live role/tier load
        └── routes/
            ├── auth.js     # signup / login / logout / me / forgot / reset
            ├── profile.js  # profile CRUD, weight/body-fat logs, personal records,
            │               # analytics (7-day adherence, measurement series, streak),
            │               # gamification state (GET /game), tier upgrade
            ├── workouts.js # programs, exercises (CRUD + copy), assignments, exercise
            │               # logs, per-set details, coach athlete list
            ├── diet.js     # diet plans, meals (with kcal/alt), assignments, meal logs
            ├── chat.js     # conversations, direct messages, group forums + members,
            │               # unread, priority messages with answered-flow
            ├── coach.js    # athlete dashboard (adherence, weight delta, records),
            │               # add-by-email with free-tier cap, category tagging,
            │               # settings, weekly schedule, honors
            └── social.js   # search, public profiles, coaching requests (request/accept/reject),
                            # competitive leagues, coach storefront & cart orders, athlete medals
```

### Database schema (main tables)

`users` · `revoked_tokens` · `athlete_profiles` · `coach_profiles` · `coach_athletes` (link table,
auto-populated when a program/diet is assigned) · `programs` → `exercises` ·
`diet_plans` → `meals` · `program_assignments` / `diet_assignments` ·
`exercise_logs` / `meal_logs` (daily ticks, XP-award flags) · `exercise_sets`
(per-set weight/reps) · `weight_logs` (weight + body fat) · `personal_records` ·
`messages` (DMs + forum posts, priority/read/answered) · `forums` ·
`athlete_game` (XP) · `coach_settings` · `coach_schedule` · `coach_honors` ·
`coaching_requests` · `store_products` · `store_orders` · `athlete_medals`.

### How adherence is measured

- **Exercise:** ticks in the last 7 days ÷ total exercises of the assigned
  programs (each planned exercise is expected once per week).
- **Diet:** ticks in the last 7 days ÷ (meals per day × 7) — meals are daily.
- Overall = average of the available metrics; per-day values power the weekly chart.

### Gamification

XP is awarded server-side: +10 first exercise tick of the day, +5 first meal
tick, +10 weight log, +50 personal record. A per-row `xp_awarded` flag makes
untick/retick farming impossible. Level = `⌊xp / 500⌋ + 1`, coins = `⌊xp / 50⌋`,
rank = position among all athletes. Milestone badges (7/30-day streak, first
record, 100 ticks) are computed on demand.

## Feature Map

### Free tier
- Auth (signup/login), athlete & coach profiles
- Programs: create workout programs + exercises, diet plans + meals, assign to athletes
- Daily tick lists for exercises & meals
- Direct chat + group forums with the linked coach/athletes
- Coach dashboard: linked athletes, adherence bars, inactivity alerts, add-by-email

### Premium (athlete)
- Weight & body-fat trend charts, personal records, printable progress report, per-set training details
- Calorie & food-alternative display per meal, weekly adherence chart
- Priority messages to the coach, XP/level/coins/rank/badges panel

### Premium (coach)
- Unlimited athletes, category tags + filters, per-athlete detail (trend chart,
  records, assigned plans), priority inbox, bulk send, program/diet copy & rename,
  weekly schedule calendar, server-persisted settings & honors

## Documentation

- **[Presentation 1 Comprehensive Package (مستندات ارائه فاز اول)](README_PHASE1.md)**
- **[Presentation 2 Progress Package (گزارش و چک‌لیست ارائه دوم)](README_PHASE2.md)**
- [User stories and acceptance criteria](docs/user-stories.md)
- [API contract](docs/api.md)
- [Design views (Use Case, Activity, Architecture, ERD) + hosting rationale](docs/design.md)
- [Clickable prototype](docs/prototype.html) — سفر اصلی با حالت‌های موفق/خطا (شبیه‌ساز خطا بالا-چپ فریم)

## Testing

Run the full automated suite (unit, auth/authorization, chat, coach, social, and end-to-end user journey) with a single command (auto-starts a server on port 3000 if not already running):

```bash
cd backend
npm test
```

Individual suites can also be run against a live server on port 3000:

```bash
cd backend
node test-unit.js     # unit tests for pure business rules (rules.js)
node test-auth.js     # signup, login, logout revocation, password reset & role/ownership permissions
node test-chat.js     # chat, forums, priority flow, access control
node test-coach.js    # linking, adherence math, caps, detail endpoint
node test-social.js   # search, coaching requests, leagues, store, orders, medals
node test-journey.js  # full primary user workflow + persistence across logout/login
```

## Known Limitations / Next Steps

- Payment is simulated (no gateway); the coach storefront is a local demo.
- Automated background cron reminders are not yet scheduled server-side (manual and on-demand reminders send real chat messages).

## Project Status

**Status:** Functional — all planned core and premium features implemented and
covered by API tests and browser smoke tests.
