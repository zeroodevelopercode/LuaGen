# VPS Placer

A mobile-first VPS control center for web and Android.

## Stack
- React + Vite
- Capacitor for Android
- Node.js API (SSH integration is the next implementation phase)
- Lucide icons

## Development
```bash
npm install
npm run dev
```

## Production web build
```bash
npm run build
npm run preview
```

## Android
```bash
npm run android:add
npm run android:sync
npm run android:open
```

The current dashboard is an interface foundation. Server entries are local UI records; a server is not considered connected until the secure SSH backend is implemented and verifies it. Never enter production SSH credentials into an untrusted build.

## Environment
Copy `.env.example` to `.env` when configuring the API. Keep secrets server-side only.
