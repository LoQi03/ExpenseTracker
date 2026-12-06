---
title: ExpenseTracker
template: prd
status: draft
created: 2026-12-06
updated: 2026-12-06
sources:
  - Máté kérése a projekt chatben (2026-12-06)
  - D:\repo\IOTSystem (stack és konvenciók mintája)
---

# PRD: ExpenseTracker
*Munkacím, megerősítendő.*

## Table of Contents

- [Problem and users](#problem-and-users)
- [OKRs](#okrs)
- [Scope and non-goals](#scope-and-non-goals)
- [Invariants](#invariants)
- [Shared nouns and seams](#shared-nouns-and-seams)
- [Journeys](#journeys)
- [Capabilities Matrix](#capabilities-matrix)
- [Epic map](#epic-map)
- [Deferred decisions and risks](#deferred-decisions-and-risks)

## Problem and users

Ez a dokumentum az ExpenseTracker követelményeit rögzíti az architektúra és az epic/story bontás számára. Az alap Máté 2026-12-06-i kérése a projekt chatben. A stack és a konvenciók az IOTSystem projektből jönnek, lásd az [architektúrát](../../architecture/architecture-ExpenseTracker-2026-12-06/ARCHITECTURE-SPINE.md). A következtetéseket `[ASSUMPTION]` jelöli; ezek a végén nyitott kérdésként (OQ) is szerepelnek.

**Probléma.** Egy közös háztartásban élők (pár, család, lakótársak) nem látják egy helyen, mennyit költenek közösen és mennyit külön. A blokkokat kézzel bevinni lassú, ezért a nyilvántartás abbamarad. Hónap végén nem lehet megmondani, ki mit vett, és a saját pénz hány százaléka ment a közös kiadásokra.

**Mi ez.** Telefonra telepíthető webalkalmazás (PWA). A felhasználó létrehoz egy háztartást, linkkel meghívja a többieket, rögzíti a közös kiadásokat tételesen (ki vette az adott terméket), és külön a személyes bevételeit és kiadásait. A blokkról készült fotóból a DeepSeek API kiolvassa a tételeket. A havi kimutatás megmutatja a közös és a személyes kiadást, és ezek arányát.

**Kinek.** Háztartás tagjai, akik főleg telefonról, a bolt után azonnal rögzítenek; és ugyanők asztali gépen, amikor a havi kimutatást nézik.

**Nem célfelhasználó (v1).** Könyvelő, vállalkozás, banki adatot importáló felhasználó.

## OKRs

*Minden sáv Claude javaslata, Máté reakciójára vár.*

**O1 — A háztartás a blokk után egy percen belül rögzíti a vásárlást.**

| ID | Mérés | Most | Passable | Good | Excellent | Hogyan mérjük | Epicek |
|---|---|---|---|---|---|---|---|
| **OKR-1 — Gyors rögzítés** | Fotótól a mentett kiadásig eltelt idő (medián) | nincs | ≤ 90 s | ≤ 45 s | ≤ 20 s | kliens időbélyeg a fotó és a mentés között | E04, E05 |
| **OKR-2 — Pontos beolvasás** | A beolvasott tételek közül javítás nélkül elfogadottak aránya | nincs | ≥ 70 % | ≥ 85 % | ≥ 95 % | a mentett és a javasolt tételek összevetése | E05 |

**O2 — Hónap végén mindenki látja, mennyi ment közösre és mennyi magára.**

| ID | Mérés | Most | Passable | Good | Excellent | Hogyan mérjük | Epicek |
|---|---|---|---|---|---|---|---|
| **OKR-3 — Használat** | Háztartások, ahol az elmúlt 30 napban minden tag rögzített | nincs | ≥ 1 (a saját háztartás) | minden meghívott háztartás | – | adatbázis lekérdezés havonta | E02, E03 |
| **OKR-4 — Telepíthető** | Lighthouse PWA installálhatóság és Android/iOS főképernyőre tehetőség | nincs | telepíthető Androidon | Android + iOS | offline is megnyílik | Lighthouse + kézi próba kiadás előtt | E01 |

**Ellensúly.** Az OKR-1 nem mehet az OKR-2 rovására: a gyors mentés nem hagyhatja ki a tételek ellenőrzését (lásd INV-5).

## Scope and non-goals

**Most (v1):**
- Regisztráció, bejelentkezés, profil (név, jelszócsere, személyes jövedelem).
- Háztartás létrehozása, meghívó link, tagság.
- Háztartási kiadás tételekkel; tételenként megjelölhető, melyik tag vette.
- Személyes bevétel és kiadás.
- Blokk fotó beolvasása DeepSeek API-val, a tételek ellenőrzése mentés előtt.
- Havi kimutatás: közös és személyes összkiadás, a kettő aránya.
- Telepíthető PWA (telefon főképernyő).

**Később:**
- Kategóriák és kategória szerinti kimutatás; egy kategóriakezelés kérése hozza be.
- Elszámolás („ki mennyivel tartozik kinek”); ha a tagok ezt kérik.
- Offline rögzítés és szinkron; ha a boltban gyenge a térerő.
- Ismétlődő kiadások (rezsi, előfizetés), költségkeret, értesítések.
- Több pénznem.

**Soha:**
- Banki kapcsolat, kártyaadat, valódi pénzmozgás.
- Könyvelési vagy adózási funkció.

## Invariants

- **INV-1 — Háztartás elszigetelés:** The system shall return or change household data only for members of that household.
- **INV-2 — Személyes adat magánszféra:** The system shall show a user's personal income and personal expenses only to that user.
- **INV-3 — Pénz egészben:** The system shall store every amount as an integer number of forints (HUF).
- **INV-4 — Meghívó lejár:** IF an invite link is expired or revoked, THEN the system shall refuse to join the household with it.
- **INV-5 — Ember hagy jóvá:** IF a receipt is read by the AI, THEN the system shall save the items only after the user reviews and confirms them.
- **INV-6 — Kulcs a szerveren:** The system shall keep the DeepSeek API key on the server and never send it to the client.
- **INV-7 — Telefon az elsődleges:** The web app shall support every function on a 360 px wide phone screen with one hand, without horizontal scrolling and without pinch zoom (Máté: „FONTOS, a frontend telefon barát legyen”, 2026-12-06).

## Shared nouns and seams

| Fogalom | Mi ez | Fő állapotok | Hol él |
|---|---|---|---|
| **Felhasználó** | Regisztrált személy: e-mail, név, jelszó, személyes jövedelem | aktív | `users` |
| **Háztartás** | Közös költési egység, tagokkal | aktív | `households` |
| **Tagság** | Felhasználó és háztartás kapcsolata, szerepkörrel | tulajdonos, tag | `households.members[]` |
| **Meghívó** | Link, amellyel be lehet lépni egy háztartásba | érvényes, felhasznált, lejárt, visszavont | `invites` |
| **Háztartási kiadás** | Egy vásárlás a háztartásban: dátum, bolt, összeg, tételek | rögzített, törölt | `householdExpenses` |
| **Tétel** | Egy termék a kiadáson belül: név, mennyiség, ár, ki vette | – | `householdExpenses.items[]` |
| **Személyes tranzakció** | Saját bevétel vagy kiadás | bevétel, kiadás | `personalTransactions` |
| **Személyes jövedelem** | A profilban megadott rendszeres jövedelem | – | `users` |
| **Blokk beolvasás** | Egy fotóból kapott tétel-javaslat | feldolgozás alatt, kész, hibás | nem tárolt `[ASSUMPTION]` |
| **Havi kimutatás** | Egy hónap számított összesítése | – | számított, nem tárolt |

```mermaid
erDiagram
  USER ||--o{ MEMBERSHIP : "tag"
  HOUSEHOLD ||--|{ MEMBERSHIP : "tagjai"
  HOUSEHOLD ||--o{ INVITE : "meghívó"
  HOUSEHOLD ||--o{ HOUSEHOLD_EXPENSE : "kiadás"
  HOUSEHOLD_EXPENSE ||--|{ ITEM : "tételek"
  USER ||--o{ ITEM : "vette"
  USER ||--o{ PERSONAL_TRANSACTION : "saját"
```

**Külső kapcsolatok:**

```mermaid
flowchart LR
  P[Telefon / böngésző PWA] -- "HTTPS REST" --> API[ExpenseTracker API]
  API -- "blokk kép → tétel JSON" --> DS[DeepSeek API]
  API --> DB[(MongoDB)]
```

DeepSeek API: a kép megy ki, strukturált tétel-lista jön vissza. A másik oldalt a DeepSeek birtokolja; a fiók és a kulcs Mátéé.

## Journeys

- **UJ-1 — Máté létrehozza a háztartást és meghívja a párját.** Regisztrál (E01) → létrehozza a „Kossuth u.” háztartást (E02) → meghívó linket másol, elküldi Messengeren (E02) → a pár megnyitja, regisztrál vagy belép, és a háztartás tagja lesz (E02).
- **UJ-2 — Vásárlás után a parkolóban rögzít.** Megnyitja a telepített appot → Új háztartási kiadás → lefotózza a blokkot (E05) → a tételek megjelennek, kettőt javít, a tejet a párjához rendeli, a többit magához (E03) → menti (E03).
- **UJ-3 — Saját kiadás és bevétel.** Rögzít egy személyes kiadást (edzőterem) és egy bevételt (fizetés) (E04).
- **UJ-4 — Hónap végén megnézi a kimutatást.** Kimutatások → november: közös kiadás, személyes kiadás, a kettő aránya és a jövedelméhez mért arány (E06).

## Capabilities Matrix

| ID | Capability | Owning Epics | OKRs Moved |
|---|---|---|---|
| **CAP-1 — Fiók** | Regisztráció, belépés, profil, személyes jövedelem | E01 | OKR-3 |
| **CAP-2 — Telepíthető app** | PWA, daisyUI felület, mobil elrendezés | E01 | OKR-4 |
| **CAP-3 — Háztartás** | Létrehozás, meghívó link, tagok | E02 | OKR-3 |
| **CAP-4 — Közös kiadás** | Tételes kiadás, ki vette | E03 | OKR-1, OKR-3 |
| **CAP-5 — Személyes pénzügy** | Személyes bevétel és kiadás | E04 | OKR-1 |
| **CAP-6 — Blokk beolvasás** | Fotó → tételek DeepSeek-kel | E05 | OKR-1, OKR-2 |
| **CAP-7 — Kimutatás** | Havi összesítés és arányok | E06 | OKR-3 |

## Epic map

### E01: Alap, fiók és telepíthető app
CAP-1, CAP-2. A monorepo váz (IOTSystem minta), daisyUI téma, PWA manifest és service worker, regisztráció, belépés, profil (név, jelszócsere, személyes jövedelem). Kész, ha a telefonon telepíthető app-ba regisztrálni és belépni lehet. OKR-4. Nincs függősége.
Saved for this epic:
- „Profil (jelszó változtatás, Név, személyes jövedelem hozzáadása)”.
- „fontos hogy pwa legyen hogy telefonra lehessen telepíteni”.
- daisyUI, nem Angular Material.

### E02: Háztartás és meghívó
CAP-3. Háztartás létrehozása, meghívó link generálása és visszavonása, belépés linkkel, taglista. Egy felhasználó több háztartás tagja lehet; a „Háztartásaim” részben listázza és kiválasztja őket. Kész, ha két felhasználó egy háztartásban van, és egy harmadik háztartás között is lehet váltani. OKR-3. Kell hozzá: E01.
Saved for this epic:
- „Háztartás létrehozása / Háztartás meghívó küldése (link)”.
- „lehessen többem még is, igazából legyen egy háztartásaim rész ahol ki lehet választani” (Máté, 2026-12-06).

### E03: Háztartási kiadások
CAP-4. Kiadás rögzítése kézzel, tételekkel; tételenként egy vagy több tag jelölhető meg monogramos ikonnal (pl. NM, HD), közös tételnél az ár egyenlően oszlik; lista, szerkesztés, törlés. Kész, ha a háztartás minden tagja látja a közös kiadásokat. OKR-1, OKR-3. Kell hozzá: E02.
Saved for this epic:
- „A háztartás kiadásánál, hozzá lehet írni hogy ki vette az adott terméket, meg lehet jelölni.”
- „lesz olyan tétel amit többen vesznek együtt”; „kis ikonokkal legyen jelölve monogrammokkal pl NM HD” (Máté, 2026-12-06).

### E04: Személyes bevétel és kiadás
CAP-5. Saját bevétel és kiadás rögzítése, listája, szerkesztése. A bevétel lehet egyszeri is (eladás, ajándék, visszatérítés), nem csak a profil rendszeres jövedelme. Kész, ha a felhasználó csak a saját tételeit látja. OKR-1. Kell hozzá: E01.
Saved for this epic:
- „bevételt is meg lehessen adni ne csak kiadást pl eladok valamit és akkor kapok érte pénzt” (Máté, 2026-12-06).

### E05: Blokk beolvasás
CAP-6. Fotó vagy kép feltöltése, a DeepSeek API kiolvassa a tételeket, a felhasználó ellenőrzi, és az E03 (vagy E04) űrlapjába kerülnek. Kész, ha egy valódi blokkból javítható tétellista lesz. OKR-1, OKR-2. Kell hozzá: E03.
Saved for this epic:
- „DeepSeek Api ami a képről kiírja a tételeket”.

### E06: Havi kimutatások
CAP-7. Hónapra bontott összesítés: közös és személyes összkiadás, a kiadások hány %-a egyéni és hány % háztartási, valamint a havi bevétel (jövedelem + egyszeri bevételek) és az egyenleg. Kész, ha egy hónap számai kézzel ellenőrizhetően egyeznek. OKR-3. Kell hozzá: E03, E04.
Saved for this epic:
- „mennyi volt az összkiadásod a háztartásban is és a személyes is, hány % volt egyéni a kiadásaidnak és hány % a háztartáshoz tartozó kiadások”.

**Első epic: E01**, mert minden más erre épül, és a PWA telepíthetőségét korán érdemes kipróbálni telefonon.

## Deferred decisions and risks

| ID | Kérdés | Ki dönti | Mikor kell |
|---|---|---|---|
| **OQ-1 — Több háztartás** | *Eldöntve (Máté, 2026-12-06):* igen, egy felhasználó több háztartás tagja lehet; a „Háztartásaim” részben választja ki, melyikkel dolgozik. | – | – |
| **OQ-2 — „Megjelölés” jelentése** | *Eldöntve (Máté, 2026-12-06):* a tételen a tagokat monogramos kis ikonok jelölik (pl. NM, HD). | – | – |
| **OQ-3 — A „saját háztartási kiadás” számítása** | *Eldöntve (Máté, 2026-12-06):* „is is”. Egy tételt több tag is vehet együtt; a tétel ára egyenlően oszlik a megjelölt tagok között. A kimutatás a saját részemet és a háztartás teljes kiadását is mutatja. | – | – |
| **OQ-4 — Ki fizetett vs. ki vette** | *Eldöntve (Máté, 2026-12-06):* nincs külön „ki fizette” mező; a tételen a monogramos jelölés mutatja, kié. | – | – |
| **OQ-5 — Jövedelem formája** | A profil jövedelme havi fix összeg, vagy a személyes bevételek adják? | Máté | E01 előtt |
| **OQ-6 — Blokk kép tárolása** | Megőrizzük a blokk fotót a kiadás mellett? `[ASSUMPTION]` nem, csak a tételek. | Máté | E05 előtt |
| **OQ-7 — Meghívó szabályai** | Egyszer vagy többször használható, mennyi ideig él? `[ASSUMPTION]` többször, 7 napig, visszavonható. | Máté | E02 előtt |
| **OQ-9 — Háztartási bevétel** | *Eldöntve (Máté, 2026-12-06):* a háztartásnak nincs bevétele; bevétel csak személyes. | – | – |
| **OQ-8 — Hosztolás** | Ugyanaz a Drone + Portainer szerver, mint az IOTSystemnél? `[ASSUMPTION]` igen. | Máté | E01 vége |

**Kockázatok:**
- *DeepSeek pontosság magyar blokkon* (rövidítések, halvány hőpapír): az E05 elején 10 valódi blokkal mérjük az OKR-2-t; rossz eredménynél másik vision modell kerül a konfigba.
- *iOS PWA korlátok* (telepítés csak Safari „Főképernyőhöz adás”, kamera a fájlválasztón át): az E01-ben iPhone-on is kipróbáljuk.
- *API költség*: képenként kb. 1000 token; havi felső korlátot a szerver tartja (architektúra AD-7).
