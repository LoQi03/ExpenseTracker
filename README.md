# ExpenseTracker

Háztartási és személyes kiadáskövető, telefonra telepíthető webalkalmazás (PWA): közös kiadások tételesen, monogramos „ki vette” jelöléssel, személyes bevétel és kiadás, blokk beolvasás (DeepSeek), havi kimutatás. Angular 22 + Tailwind CSS 4 + daisyUI 5 frontend, NestJS 12 backend, MongoDB. Az IOTSystem projekt felépítését követi.

<p align="center"><img src="docs/brand/logo.svg" width="120" alt="ExpenseTracker logó"></p>

## Felépítés

| Mappa | Tartalom |
|---|---|
| `apps/api` | NestJS REST API (`/api/v1`) |
| `apps/web` | Angular PWA, daisyUI, mobil-first |
| `packages/shared` | Közös típusok, zod sémák, `splitEvenly`, `initialsOf` |
| `e2e` | Playwright tesztek (telefon és asztali nézet) |
| `docs/brand` | Logó (SVG, maskable változat) |

## Futtatás Dockerrel

```bash
docker compose up --build
```

Ezután: <http://localhost:8080>, és a felületen lehet regisztrálni. Telefonon a PWA telepítéséhez HTTPS kell: `https://<gép IP-címe>:8443`. Élesben `COOKIE_SECURE=true` és egy hosszú, véletlen `JWT_SECRET` kell.

## Fejlesztés

Node.js 24.15 vagy újabb (az Angular 22 CLI ezt kéri) és MongoDB kell:

```bash
docker compose up -d mongo
npm install
npm run build:shared
cp apps/api/.env.example apps/api/.env   # majd töltsd ki
npm run dev:api                          # http://localhost:3000/api/v1/health
npm run dev:web                          # http://localhost:4200
```

A service worker csak production buildben fut (`npm run build -w web`).

Tesztek: `npm test` (unit), `npm run test:e2e` (API, valódi MongoDB-vel; `MONGODB_TEST_URI` felülírja az alapértelmezett `mongodb://localhost:27017/?replicaSet=rs0`-t), `npm run test:ui` (Playwright, telefon és asztali méretben; előtte `npm run build -w api`).

## Tervezési dokumentumok (BMAD)

| Dokumentum | Hely |
|---|---|
| PRD | [prd.md](_bmad-output/planning-artifacts/prds/prd-ExpenseTracker-2026-12-06/prd.md) |
| Architektúra | [ARCHITECTURE-SPINE.md](_bmad-output/planning-artifacts/architecture/architecture-ExpenseTracker-2026-12-06/ARCHITECTURE-SPINE.md) |
| Epicek és storyk | [epics.md](_bmad-output/planning-artifacts/epics.md) |
