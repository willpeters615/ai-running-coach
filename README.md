# AI Running Coach

Mobile app + API for AI‑assisted running plans, adaptations, and coaching. This repo is a monorepo with a React Native (Expo) app, a Node/Express API, shared types, and training logic utilities.

**Status**: Active development  
**Platforms**: iOS/Android via Expo, Web (Expo web)  

**Codebase Layout**
```
.
├─ apps/
│  ├─ api/                # Express API (Supabase + AI providers)
│  └─ mobile/             # Expo app (React Native)
├─ packages/
│  ├─ shared-types/       # Shared TypeScript types
│  └─ training-logic/     # Plan/analytics rules engine
├─ supabase/              # Local Supabase config + migrations
├─ prd_ai_running_coach_app.md
├─ IMPROVEMENT_PLAN.md
├─ package.json           # Turbo workspace root
└─ turbo.json
```

## Prerequisites
1. Node.js >= 18 (repo uses npm workspaces).
2. Supabase CLI (for local DB).
3. Docker (Supabase local stack).

## Environment
### API
`apps/api/.env` is required. Typical local values:
```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=<from supabase status>
SUPABASE_SERVICE_ROLE_KEY=<from supabase status>
PUBLIC_API_URL=http://127.0.0.1:3001
```

### Mobile
`apps/mobile/.env` is required. Typical local values:
```
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_ANON_KEY=<from supabase status>
EXPO_PUBLIC_API_URL=http://127.0.0.1:3001
```

## Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start Supabase:
   ```bash
   cd supabase
   supabase start
   supabase status
   ```
3. Apply migrations:
   ```bash
   supabase db push
   ```

## Run the API
From the repo root:
```bash
npm run api
```

Health endpoints:
```
GET http://127.0.0.1:3001/health
GET http://127.0.0.1:3001/ready
```

## Run the Mobile App
### Web
```bash
cd apps/mobile
npx expo start --web
```

### iOS / Android
```bash
cd apps/mobile
npx expo start
```

Use the Expo CLI to open the simulator or scan the QR code with a device.

## Tests
Run all workspace tests:
```bash
npm test
```

Run specific package tests:
```bash
cd apps/api && npm test
cd apps/mobile && npm test
cd packages/training-logic && npm test
```

## Useful Scripts (Root)
```bash
npm run dev        # turbo run dev
npm run build      # turbo run build
npm run lint       # turbo run lint
npm run test       # turbo run test
npm run api        # start API (apps/api)
npm run mobile     # start Expo (apps/mobile)
```

## Notes
1. Local Supabase ports are shown by `supabase status`.
2. The API uses Supabase admin auth server-side and user JWTs for RLS.
3. Mobile and API both rely on local Supabase during development.
