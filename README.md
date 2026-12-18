# MediCare Web — Clinical Care & Appointment Platform

Modern, bilingual (English LTR / Arabic RTL), Dark/Light/System-themed React web application for the **MediCare** clinical healthcare platform. Powered directly by **Firebase Authentication** and **Cloud Firestore** (Firebase Spark plan compatible) with zero separate API server required in production, and designed for zero-config static SPA deployment on **Vercel**.

## Architecture

- **Frontend Stack**: React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, React Router v7, Lucide Icons, Vitest + Testing Library.
- **Cloud Bridge (`src/firebase/`)**:
  - `firebaseConfig.ts`: Initializes Firebase Auth (`browserLocalPersistence`), Cloud Firestore (`persistentLocalCache` with automatic in-memory fallback), and a secondary isolated `FirebaseApp` for administrator provisioning (`POST /api/v1/admin/users/admins`) so creating a new Admin never signs out the active Admin.
  - `firebaseApiBridge.ts`: Implements the MediCare API contract directly against Firebase Auth + Cloud Firestore, including atomic `runTransaction` double-booking prevention (`slot_locks/doc_{doctorId}_{epochSec}` and `pat_{patientId}_{epochSec}`), `doctor_patient_links/{doctorId}_{patientId}`, bilingual notifications, clinical visit notes, prescriptions, doctor review aggregation, audit logs, and Spark-plan client-side `<canvas>` JPEG avatar resizing (`<= 160x160`, `< 150 KB` in `user_photos/{uid}`).
  - `slotEngine.ts`: Time-zone-aware slot generator and schedule validator using `Intl.DateTimeFormat`, enforcing 1-hour minimum lead time, 90-day booking horizon, 2-hour cancellation/reschedule cutoff, working schedule blocks, and time-off intervals.
- **Optional Local Spring Mode**: Set `VITE_API_MODE=spring` in `.env.local` if developing against a local Spring Boot server on `http://localhost:8080`. Production defaults to Firebase Cloud Bridge (`VITE_API_MODE` unset).

## Environment Variables

Copy `.env.example` to `.env.local` (never commit `.env` or `.env.local`):

```bash
cp .env.example .env.local
```

Required Firebase Web SDK variables:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

## Local Development

```bash
npm install
npm run dev
```

## Testing & Production Build

```bash
npm test -- --run
npm run build
```

## Deploying to Vercel

1. Push this repository (or connect the `medicare-web-standalone` repo) to GitHub.
2. Import the project in **Vercel** (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
3. Add the six `VITE_FIREBASE_*` environment variables in **Vercel Project Settings -> Environment Variables**.
4. Deploy. `vercel.json` configures security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) and the SPA fallback rewrite (`/(.*) -> /index.html`).
