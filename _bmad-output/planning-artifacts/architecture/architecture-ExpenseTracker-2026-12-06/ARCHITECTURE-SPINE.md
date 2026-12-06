---
name: 'ExpenseTracker'
template: arch-spine
type: architecture-spine
paradigm: 'moduláris monolit, rétegzett domainmodulokkal (controller → service → Mongoose modell), az IOTSystem mintájára'
scope: 'A teljes ExpenseTracker: Angular PWA (daisyUI), NestJS REST API, MongoDB, DeepSeek vision'
status: draft
created: '2026-12-06'
updated: '2026-12-06'
binds: [E01, E02, E03, E04, E05, E06, INV-1, INV-2, INV-3, INV-4, INV-5, INV-6]
sources:
  - ../../prds/prd-ExpenseTracker-2026-12-06/prd.md
  - D:\repo\IOTSystem\_bmad-output\planning-artifacts\architecture\architecture-IOTSystem-2026-10-07\ARCHITECTURE-SPINE.md
---

# Architecture Spine — ExpenseTracker

## Table of Contents

- [Context and inherited invariants](#context-and-inherited-invariants)
- [Design paradigm and boundaries](#design-paradigm-and-boundaries)
- [AI and probabilistic boundaries](#ai-and-probabilistic-boundaries)
- [Invariants and decisions](#invariants-and-decisions)
- [Consistency conventions](#consistency-conventions)
- [Stack](#stack)
- [Structural seed and operations](#structural-seed-and-operations)
- [Capability map](#capability-map)
- [Explicitly deferred decisions](#explicitly-deferred-decisions)
- [Open questions](#open-questions)

## Context and inherited invariants

A [PRD](../../prds/prd-ExpenseTracker-2026-12-06/prd.md) invariánsai kötnek: **Háztartás elszigetelés** (INV-1), **Személyes adat magánszféra** (INV-2), **Pénz egészben** (INV-3), **Meghívó lejár** (INV-4), **Ember hagy jóvá** (INV-5), **Kulcs a szerveren** (INV-6). Célszámok: **Gyors rögzítés** (OKR-1, Passable ≤ 90 s, Good ≤ 45 s), **Pontos beolvasás** (OKR-2, Passable ≥ 70 %, Good ≥ 85 %).

Az IOTSystem architektúrájából átvett döntések `[ADOPTED]` jelölést kapnak. Eltérés az IOTSystemtől: daisyUI az Angular Material helyett, PWA, önregisztráció, háztartás-alapú jogosultság a szerepkörök helyett, és egy külső AI szolgáltatás.

## Design paradigm and boundaries

**Moduláris monolit** `[ADOPTED]`. Egy NestJS API, benne domainenként egy modul; egy Angular PWA, benne menüpontonként egy lazy feature; egy MongoDB. Közös zod sémák a `packages/shared` csomagban.

```mermaid
flowchart LR
  subgraph web["apps/web (Angular PWA + daisyUI)"]
    F1[features/haztartas]
    F2[features/kiadasok]
    F3[features/szemelyes]
    F4[features/kimutatasok]
    F5[features/profil]
    F6[features/auth]
    CORE[core: auth, http, layout, pwa]
    UI[shared/ui: amount-input, member-picker, receipt-capture]
  end
  subgraph api["apps/api (NestJS)"]
    AUTH[auth]
    USERS[users]
    HH[households]
    INV[invites]
    HEX[household-expenses]
    PT[personal-transactions]
    RS[receipt-scan]
    REP[reports]
  end
  SH[(packages/shared)]
  DB[(MongoDB rs0)]
  DS[DeepSeek API]
  F1 & F2 & F3 & F4 & F5 & F6 --> CORE & UI
  web -- "REST /api/v1" --> api
  AUTH --> USERS
  INV --> HH
  HEX --> HH
  REP --> HEX & PT & USERS
  RS --> DS
  api --> DB
  web -.-> SH
  api -.-> SH
```

Fordított függőségi irány tilos. A `reports` csak olvas; a `receipt-scan` csak a saját használati számlálóját írja (AD-7 korlátok), kiadást nem.

## AI and probabilistic boundaries

- A DeepSeek csak egy dolgot csinál: képből tétel-javaslatot ad (`name`, `quantity`, `unitPriceHuf`, `totalHuf`, plusz `store`, `date`, `total`). Minden más (jogosultság, összegzés, mentés) determinisztikus kód.
- A válasz a `packages/shared` `receiptScanResultSchema` zod sémáján megy át. Hibás JSON, időtúllépés (20 s) vagy szolgáltatáskiesés esetén a felhasználó üres tétellistát kap és kézzel rögzít; a kiadás rögzítése soha nem függ a DeepSeektől.
- A modell azonosítója konfigban van (`DEEPSEEK_MODEL`, jelenleg `deepseek-flash`), nem a kódban.
- A felület jelzi, ha a tételek összege eltér a blokk végösszegétől.

## Invariants and decisions

### AD-1 — Modul birtokolja a gyűjteményét `[ADOPTED]`
- **Binds:** all
- **Prevents:** hogy két modul ugyanazt a gyűjteményt eltérő szabállyal írja.
- **Rule:** `users`→users, `households`→households, `invites`→invites, `householdExpenses`→household-expenses, `personalTransactions`→personal-transactions. Más modul csak a tulajdonos service-én át olvas vagy ír.

### AD-2 — Hitelesítés: rövid access token + httpOnly refresh cookie `[ADOPTED]`
- **Binds:** E01, INV-1, INV-2
- **Prevents:** XSS-sel ellopható hosszú életű token.
- **Rule:** Az IOTSystem AD-8 változatlanul: argon2id, 15 perces JWT a memóriában, 30 napos forgatott refresh token `httpOnly; Secure; SameSite=Strict` cookie-ban, `tokenVersion` jelszócserénél. Eltérés: van nyilvános `POST /auth/register` (e-mail, név, jelszó min. 8 karakter), nincs `admin`/`technician` szerepkör. A refresh élettartama 30 nap, mert a telepített app ritkán nyílik meg.
- **Why:** telefonon telepített appnál nem akarunk hetente újra belépést.

### AD-3 — Háztartás-hatókör guardban
- **Binds:** E02, E03, E05, E06, INV-1
- **Prevents:** hogy egy végpont elfelejtse ellenőrizni a tagságot.
- **Rule:** Minden háztartási végpont `/api/v1/households/:householdId/...` alatt van. Egy `HouseholdMemberGuard` betölti a háztartást, és `403`-at ad, ha a felhasználó nem tag; a service minden lekérdezése `householdId` szűrővel fut. Tulajdonosi művelet (meghívó, tag eltávolítása, háztartás törlése) `@HouseholdRole('owner')`.
- **Több háztartás:** egy felhasználó több háztartás tagja lehet. A `GET /api/v1/me/households` adja a „Háztartásaim” listát. Az aktív háztartás nem szerverállapot: a frontend `HouseholdContext` szolgáltatásában él (a `/kiadasok` oldal ezt használja, a fejléc választójával váltható), az utoljára választottat a kliens `localStorage`-ben jegyzi meg. (Módosítva 2026-12-06: route helyett szolgáltatás, mert így a dock linkjei egyszerűek maradnak.) Egy háztartásos felhasználónál a választó nem jelenik meg.

### AD-4 — Személyes adat csak a tulajdonosé
- **Binds:** E04, E06, INV-2
- **Prevents:** hogy háztartási tag lássa a másik fizetését.
- **Rule:** `personalTransactions` és a `users.income` csak `/api/v1/me/...` alatt érhető el, mindig `userId = aktuális felhasználó` szűrővel. Nincs olyan végpont, amely más felhasználó személyes adatát adja vissza. A háztartási kimutatás más tagról csak a háztartási tételeket mutatja.

### AD-5 — Meghívó: véletlen token, hash-elve tárolva
- **Binds:** E02, INV-4
- **Prevents:** kitalálható vagy örökké élő meghívó.
- **Rule:** A link `https://<host>/meghivo/<token>`, a token 32 bájt véletlen (base64url), az adatbázisban csak SHA-256 hash-e van, `expiresAt` (alapból 7 nap), `revokedAt`, `maxUses` (alapból korlátlan). Csatlakozás: `POST /api/v1/invites/:token/accept` bejelentkezve; bejelentkezés nélkül a frontend a tokent megőrzi, regisztráció vagy belépés után folytatja.

### AD-6 — Háztartási kiadás tételekkel, a „ki vette” tételenként
- **Binds:** E03, E06, INV-3
- **Prevents:** hogy a kiadás összege és a tételek összege elcsússzon.
- **Rule:** `HouseholdExpense`: `householdId`, `date` (`YYYY-MM-DD`), `store`, `items[]` (`name`, `quantity`, `unitPriceHuf`, `totalHuf`, `purchasedBy: userId[]`, legalább egy), `totalHuf`, `createdBy`, `deletedAt`. A `totalHuf` mindig a tételek összege, a service számolja, a kliens nem küldi. `purchasedBy` csak a háztartás aktuális vagy korábbi tagja lehet; kilépett tag tételei megmaradnak, név-pillanatképpel. Közös tételnél az ár egyenlően oszlik: a `splitEvenly(totalHuf, n)` függvény (`packages/shared`) egész forintokra bont, a maradék forintok a lista elején álló tagokhoz kerülnek, így a részek összege mindig pontosan a tétel ára. A felület a tagokat monogramos daisyUI `avatar placeholder` ikonnal jelöli (pl. NM, HD), a monogram a névből számolt, tagonként egyedi színnel. Nincs külön „ki fizette” mező (Máté döntése, 2026-12-06).

### AD-7 — Blokk beolvasás a szerveren, költségkorláttal
- **Binds:** E05, INV-5, INV-6
- **Prevents:** kiszivárgó API kulcs, elszálló költség, mentés ellenőrzés nélkül.
- **Rule:** `POST /api/v1/receipt-scans` (multipart, JPEG/PNG/WebP, max 10 MB). A kliens feltöltés előtt a hosszabbik oldalt 2000 px-re kicsinyíti. Az API OpenAI-kompatibilis Chat Completions hívással küldi a DeepSeeknek, JSON választ kér, zod-dal validál, és csak javaslatot ad vissza; a kép nem tárolódik. Korlát: felhasználónként 30 beolvasás naponta, globálisan `DEEPSEEK_MONTHLY_SCAN_LIMIT`. A mentés a normál `POST .../household-expenses` vagy `/me/transactions` hívás, a felhasználó jóváhagyása után.

### AD-8 — A kimutatás számított, nem tárolt
- **Binds:** E06
- **Prevents:** eltérés a kimutatás és a rögzített adat között.
- **Rule:** `GET /api/v1/me/reports/monthly?month=YYYY-MM` aggregációval számol: bevétel (profil jövedelem + egyszeri személyes bevételek, `personalTransactions.type = income`), személyes kiadás, háztartási kiadás (a saját részem: az általam megjelölt tételek `splitEvenly` szerinti részeinek összege), a kettő aránya, és a háztartás teljes kiadása. A háztartásnak nincs bevétele. Több háztartásnál a háztartási rész az összes háztartásom összege, háztartásonkénti bontással. A hónap határa Europe/Budapest naptári nap. Az arányszámítás egy függvény a `packages/shared`-ben (`computeShares`).

### AD-9 — PWA: Angular service worker, online-first
- **Binds:** E01, OKR-4
- **Prevents:** elavult app a telefonon, és adatütközés offline írás miatt.
- **Rule:** `@angular/pwa` (`ngsw-config.json`, `manifest.webmanifest`, ikonok 192/512 + maskable). Az app shell és a statikus fájlok előre gyorsítótárazva; az `/api` hívások **nem** gyorsítótárazódnak. Új verziónál `SwUpdate` jelez, a felhasználó egy gombbal frissít. Offline állapotban a felület jelzi, hogy nincs kapcsolat; offline írás nincs v1-ben. HTTPS kötelező.

### AD-10 — UI: Tailwind CSS 4 + daisyUI 5, Material nélkül
- **Binds:** all frontend
- **Prevents:** vegyes UI kit és két téma rendszer.
- **Rule:** Egyetlen UI alap a daisyUI 5 komponensosztályai Tailwind 4 felett, a téma a `styles.css`-ben (`@plugin "daisyui"`, saját világos és sötét téma). Angular Material és CDK overlay nem kerül be; dialog a natív `<dialog>` + daisyUI `modal`. **Mobil-first (INV-7):** minden képernyőt először 360 px szélességre tervezünk, a nagyobb méret csak kiegészítés (Tailwind `md:`/`lg:` prefixek, alap stílus a telefoné). Alsó navigáció (`dock`) telefonon, oldalsó menü (`drawer`) asztalon. Érintési felület legalább 44×44 px, fő művelet (pl. „+ Új kiadás”) a hüvelykujj zónájában, alul. Űrlapokon `inputmode="numeric"` az összegeknél, kamera a `capture="environment"` fájlválasztóval. Listák kártyaként, nem táblázatként. Szerkesztés telefonon teljes képernyős nézetben vagy alsó lapon (`modal-bottom`). A `safe-area-inset` értékeket a keret figyelembe veszi (notch, iOS kezdőképernyő sáv). Minden Playwright e2e teszt először mobil (Pixel 7, iPhone 14) nézetben fut. Az IOTSystem AD-11 többi része `[ADOPTED]`: standalone komponensek, signal-alapú állapot, zoneless, lazy feature route-ok.

### AD-11 — API szerződés `[ADOPTED]`
- **Binds:** all
- **Prevents:** végpontonként eltérő formátum.
- **Rule:** Az IOTSystem AD-9: `/api/v1`, JSON, camelCase, `id` string, ISO dátum, pénz egész forint `...Huf` utótaggal, lista `items/total/page/pageSize`, hiba RFC 9457 problem+json, zod DTO a `packages/shared`-ben.

## Consistency conventions

| Concern | Convention |
|---|---|
| Nyelv | Kód, API, adatbázis angol; felület szövegei és URL-ek magyar (`/haztartas`, `/kiadasok`, `/kimutatasok`). `[ADOPTED]` |
| Fájlnevek | Az IOTSystem szerint: `*.store.ts`, `*.api.ts`, `households.controller.ts`, `household.schema.ts`. `[ADOPTED]` |
| Enumok | angol snake_case: `owner`, `member`, `income`, `expense`. |
| Időbélyegek | `createdAt`, `updatedAt` mindenhol; `createdBy` a kiadásokon. |
| Validáció | zod a `packages/shared`-ben, backend `ZodValidationPipe`, frontend ugyanabból. `[ADOPTED]` |
| Hibakezelés | problem+json; frontend interceptor → daisyUI `toast`; 401 → egy refresh, majd login. |
| Konfiguráció | env, induláskor zod-dal ellenőrizve: `MONGODB_URI`, `JWT_SECRET`, `COOKIE_SECURE`, `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL`, `DEEPSEEK_MONTHLY_SCAN_LIMIT`, `PUBLIC_APP_URL`. |
| Naplózás | Nest `ConsoleLogger` JSON-ban; jelszó, token, cookie, API kulcs és blokk kép nem kerül logba. |
| Locale | `hu`, pénz `HUF` 0 tizedes, időzóna Europe/Budapest. |
| Tesztek | Vitest unit + `mongodb-memory-server` replica set; Playwright e2e mobil (Pixel) és asztali méretben; a DeepSeek hívás tesztben mindig mockolt. `[ADOPTED]` |

## Stack

| Name | Version |
|---|---|
| Node.js (LTS) | 24.x |
| TypeScript | 6.0.x |
| Angular (core, CLI, router, forms, service-worker) | 22.2.x |
| Tailwind CSS | 4.x |
| daisyUI | 5.x (5.6 a daisyui.com szerint) |
| NestJS | 12.1.x |
| @nestjs/mongoose / Mongoose | 12.0.x / 9.11.x |
| MongoDB szerver | 8.0 (replica set) |
| zod | 4.6.x |
| argon2 | 0.45.x |
| DeepSeek API | `deepseek-flash` (vision), OpenAI-kompatibilis Chat Completions |
| Docker Compose | v2 |

A verziók az IOTSystemből (2026-10-07) jönnek; a daisyUI és a DeepSeek 2026-12-06-án ellenőrizve. Az E01 első storyja ellenőrzi a legfrissebb patch-eket.

## Structural seed and operations

```text
ExpenseTracker/
  package.json            # npm workspaces: apps/*, packages/*
  docker-compose.yml      # mongo (rs0), api, web (nginx)
  .drone.yml              # az IOTSystem pipeline mintájára
  apps/
    api/src/modules/      # auth users households invites household-expenses personal-transactions receipt-scan reports
    web/src/app/
      core/               # auth, http, layout (dock / drawer), pwa (SwUpdate)
      shared/ui/          # amount-input, member-picker, receipt-capture, month-picker
      features/           # auth haztartas kiadasok szemelyes kimutatasok profil meghivo
    web/public/           # manifest.webmanifest, ikonok
  packages/shared/        # zod sémák, computeShares
  e2e/
```

- **Telepítés** `[ADOPTED]`: nginx szolgálja a buildelt PWA-t és proxyzza az `/api`-t, azonos origin (SameSite=Strict cookie működik). Drone → registry → Portainer webhook, ahogy az IOTSystemnél.
- **HTTPS kötelező** a PWA telepítéshez és a Secure cookie-hoz.
- **Mentés**: napi `mongodump`, 14 nap. `[ADOPTED]`
- **Költség**: DeepSeek képenként kb. 1000 token; a havi felső korlátot az AD-7 tartja.

```mermaid
erDiagram
  USER ||--o{ HOUSEHOLD_MEMBER : ""
  HOUSEHOLD ||--|{ HOUSEHOLD_MEMBER : "members[]"
  HOUSEHOLD ||--o{ INVITE : ""
  HOUSEHOLD ||--o{ HOUSEHOLD_EXPENSE : ""
  HOUSEHOLD_EXPENSE ||--|{ EXPENSE_ITEM : "items[]"
  USER ||--o{ EXPENSE_ITEM : "purchasedBy"
  USER ||--o{ PERSONAL_TRANSACTION : ""
```

## Capability map

| Epic | Hol él | Szabályok |
|---|---|---|
| E01 Alap, fiók, PWA | api `auth`, `users`; web `features/auth`, `features/profil`, `core/pwa` | AD-2, AD-9, AD-10, AD-11 |
| E02 Háztartás, meghívó | api `households`, `invites`; web `features/haztartas`, `features/meghivo` | AD-3, AD-5 |
| E03 Háztartási kiadás | api `household-expenses`; web `features/kiadasok`, `shared/ui/member-picker` | AD-3, AD-6 |
| E04 Személyes | api `personal-transactions`; web `features/szemelyes` | AD-4 |
| E05 Blokk beolvasás | api `receipt-scan`; web `shared/ui/receipt-capture` | AD-7, AI határok |
| E06 Kimutatás | api `reports`; web `features/kimutatasok` | AD-4, AD-8 |

## Explicitly deferred decisions

- **Kategóriák** – E03 vagy későbbi epic, ha a kategória szerinti kimutatás bekerül.
- **Offline írás és szinkron** – AD-9 online-first; akkor jön vissza, ha a boltban mért kapcsolat ezt indokolja.
- **Push értesítés** – a service worker kész rá, de nincs v1 funkció, ami igényelné.
- **Elszámolás (ki tartozik kinek)** – külön epic, ha kérik.
- **Fiók törlése, adatexport (GDPR)** – E01 kiegészítés, mielőtt más is használja a rendszert.

## Open questions

- A PRD nyitott kérdései (Máté): OQ-5 (jövedelem formája), OQ-6 (blokk kép tárolása), OQ-7 (meghívó szabályai), OQ-8 (hosztolás).
- Domain és tanúsítvány az éles PWA-hoz (Máté, E01 vége).
