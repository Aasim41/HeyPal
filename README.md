# HeyPal

A calm, offline-first daily life companion built with **Next.js 16**, **Tailwind CSS v4**, **GSAP**, **Dexie (IndexedDB)**, and **Capacitor 8 (Android)**.

## Features
- **Dynamic Time-of-Day Home**: Adaptive flat SVG horizon scene (Morning, Afternoon, Evening, Night), Daily Completion Ring, 4-KPI strip, interactive HeyPal companion, quick-action cards (`Water`, `Steps`, `Spent`, `Focus`), and `Close day` recap sheet.
- **Companion Chat (On-Device & Safe)**: Customizable buddy name, tone, and avatar, real app-control actions (`spent ...`, `drank ... l water`, `add task ...`), encrypted local memory vault (view/add/delete), proactive follow-ups with frequency controls, voice-to-text microphone input, clear AI disclosure, instant crisis detection with clickable helplines, and under-18 safety guardrails. Zero API keys required.
- **Money**: Streamlined expense tracker (`Overview`, `Expenses`, `Goals`, `Splits`, `Trends`) with paise-exact daily safe-to-spend calculations and recurring bill tracking.
- **Health & Medicines**: Take Health–inspired Daily Health Score ring, animated Water Glass (`L`), Steps, Sleep, Workouts, BMI & daily kcal/protein targets, merged Medicines & Supplements with refill alerts, and female-only Cycle Tracking.
- **Focus, Planner & Mood**: Persistent in-app Focus Timer with 3 distinct offline ambient soundscapes (`Soft Rain`, `Brown Noise`, `Cafe Ambience`), Tasks & 28-day Habit Grid, merged Day Planner (`Schedule` + `Morning & Night` checklists + 3-day `Heads-Up`), Mood & Journal (`Three Good Things` + distinct mood colors + voice typing), and Weekly Review with Monthly PDF export.

## Local Development
```bash
npm install
npm run dev
```

## Build & Android Sync
```bash
npm run build
npx cap sync android
```

## GitHub Actions APK Build
Every push to `main` (or manual trigger in the **Actions** tab) automatically builds and uploads `HeyPal-Android-APK` (`app-debug.apk`).
