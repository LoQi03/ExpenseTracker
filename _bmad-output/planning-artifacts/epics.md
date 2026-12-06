---
status: draft
created: 2026-12-06
inputDocuments:
  - _bmad-output/planning-artifacts/prds/prd-ExpenseTracker-2026-12-06/prd.md
  - _bmad-output/planning-artifacts/architecture/architecture-ExpenseTracker-2026-12-06/ARCHITECTURE-SPINE.md
---

# ExpenseTracker – Epic bontás

## Áttekintés

Ez a dokumentum a PRD és az architektúra alapján bontja az ExpenseTrackert epicekre és storykra. Minden story egy fejlesztő ügynök által egyben elvégezhető, és csak a korábbi storykra épít. Az adatbázis-gyűjtemények abban a storyban jönnek létre, amelyik először használja őket. Minden felületi story elfogadási feltétele, hogy 360 px széles telefonon is teljesül (INV-7); ezt a storyk külön nem ismétlik.

## Lefedettség

| PRD | Story |
|---|---|
| CAP-1 Fiók | 1.3, 1.4, 1.5 |
| CAP-2 Telepíthető app | 1.1, 1.2, 1.6 |
| CAP-3 Háztartás (több háztartás, Háztartásaim) | 2.1, 2.2, 2.3, 2.4 |
| CAP-4 Közös kiadás (monogram, közös tétel) | 3.1, 3.2, 3.3, 3.4 |
| CAP-5 Személyes bevétel és kiadás | 4.1, 4.2 |
| CAP-6 Blokk beolvasás | 5.1, 5.2, 5.3 |
| CAP-7 Kimutatás | 6.1, 6.2 |
| INV-1..INV-7 | 2.1 (INV-1), 4.1 (INV-2), 3.1 (INV-3), 2.3 (INV-4), 5.2 (INV-5), 5.1 (INV-6), 1.2 (INV-7) |

## Epic lista

1. **Alap, fiók és telepíthető app** – monorepo, mobil-first daisyUI keret, PWA, regisztráció, belépés, profil.
2. **Háztartások** – létrehozás, Háztartásaim választó, meghívó link, tagok.
3. **Háztartási kiadások** – tételes kiadás, monogramos „ki vette” jelölés, közös tétel.
4. **Személyes bevétel és kiadás** – saját tranzakciók, egyszeri bevétel (pl. eladás).
5. **Blokk beolvasás** – fotó → DeepSeek → ellenőrzött tételek.
6. **Havi kimutatások** – közös és személyes kiadás, arányok, bevétel, egyenleg.

## Epic 1: Alap, fiók és telepíthető app

A felhasználó telefonon telepíti az appot, regisztrál, belép, és kezeli a profilját.

### Story 1.1: Monorepo váz és fejlesztői környezet

As a fejlesztő,
I want az IOTSystem mintájú monorepót (NestJS API, Angular web, shared csomag, MongoDB),
So that minden további story azonos alapra épüljön.

**Acceptance Criteria:**

**Given** a repó friss klónja
**When** lefut az `npm install` és a `docker compose up`
**Then** a MongoDB egycsomópontos replica setként indul, a `/api/v1/health` `200`-at ad, a web betölt
**And** a szerkezet az architektúra forrásfáját követi (`apps/api`, `apps/web`, `packages/shared`)

**Given** az API indul
**When** egy kötelező környezeti változó hiányzik (pl. `JWT_SECRET`, `DEEPSEEK_API_KEY`)
**Then** az API érthető hibával nem indul el

**Given** egy push
**When** lefut a CI (Drone, az IOTSystem `.drone.yml` mintájára)
**Then** lint, unit teszt és mindkét build lefut, hibánál piros

### Story 1.2: Mobil-first keret daisyUI-jal

As a felhasználó,
I want telefonon kényelmes, egy kézzel használható felületet,
So that a bolt után gyorsan rögzíthessek.

**Acceptance Criteria:**

**Given** a web Tailwind 4 + daisyUI 5 alapon, Angular Material nélkül (AD-10)
**When** 360 px széles képernyőn megnyílik
**Then** alul `dock` navigáció látszik: Kiadások, Személyes, Kimutatás, Profil; nincs vízszintes görgetés
**And** 1024 px felett oldalsó `drawer` menü jelenik meg ugyanezekkel a pontokkal

**Given** bármely gomb vagy menüpont
**When** megjelenik
**Then** az érintési felülete legalább 44×44 px, és a keret figyelembe veszi a `safe-area-inset` értékeket

**Given** a rendszer sötét módja
**When** be van kapcsolva
**Then** a saját sötét daisyUI téma jelenik meg; magyar locale, összeg `HUF` 0 tizedessel

### Story 1.3: Regisztráció

As a új felhasználó,
I want e-mail címmel, névvel és jelszóval regisztrálni,
So that saját fiókom legyen.

**Acceptance Criteria:**

**Given** a regisztrációs oldal
**When** érvényes e-mailt, nevet és legalább 8 karakteres jelszót adok meg
**Then** a fiók létrejön (argon2id hash), és be vagyok jelentkezve

**Given** már létező e-mail cím
**When** regisztrálok vele
**Then** mezőszintű hibát kapok, fiók nem jön létre

### Story 1.4: Bejelentkezés, munkamenet, kijelentkezés

As a felhasználó,
I want belépni és hosszan bejelentkezve maradni a telepített appban,
So that ne kelljen minden vásárlásnál újra belépnem.

**Acceptance Criteria:**

**Given** helyes e-mail és jelszó
**When** belépek
**Then** 15 perces access token a memóriában, 30 napos forgatott refresh token httpOnly cookie-ban (AD-2)

**Given** hibás adatok
**When** belépek
**Then** egységes hibaüzenet; 5 hiba után 15 perc zárolás

**Given** lejárt access token
**When** API hívás történik
**Then** a kliens egyszer frissít, sikertelenség esetén a belépő oldalra visz, majd vissza

### Story 1.5: Profil

As a felhasználó,
I want módosítani a nevemet, a jelszavamat és megadni a havi jövedelmemet,
So that a kimutatás a jövedelmemhez mérjen.

**Acceptance Criteria:**

**Given** a Profil oldal
**When** módosítom a nevem
**Then** a név és a monogramom mindenhol frissül

**Given** jelszócsere a régi jelszóval
**When** elmentem
**Then** minden más munkamenet érvénytelen lesz (`tokenVersion`)

**Given** a jövedelem mező
**When** megadok egy havi összeget (egész forint)
**Then** elmentődik, és csak én látom (INV-2)

### Story 1.6: PWA telepíthetőség és frissítés

As a felhasználó,
I want az appot a telefonom kezdőképernyőjére tenni,
So that úgy nyíljon meg, mint egy natív app.

**Acceptance Criteria:**

**Given** a production build HTTPS-en
**When** Androidon Chrome-mal megnyitom
**Then** felajánlja a telepítést; manifest, 192/512 és maskable ikon van; Lighthouse installálhatóság zöld

**Given** iPhone Safari
**When** „Főképernyőhöz adás”
**Then** teljes képernyős (standalone) módban nyílik, helyes ikonnal

**Given** új verzió érhető el
**When** az app fut
**Then** daisyUI `toast` jelzi, egy gombbal frissít (AD-9)

**Given** nincs hálózat
**When** megnyitom az appot
**Then** az app keret betölt, és jelzi, hogy nincs kapcsolat

## Epic 2: Háztartások

### Story 2.1: Háztartás létrehozása és tagság-guard

As a felhasználó,
I want háztartást létrehozni,
So that közösen rögzíthessünk kiadást.

**Acceptance Criteria:**

**Given** bejelentkezett felhasználó
**When** megadok egy nevet és létrehozom
**Then** a háztartás létrejön, én vagyok a tulajdonosa (`owner`)

**Given** egy háztartás, amelynek nem vagyok tagja
**When** bármely `/households/:id/...` végpontot hívom
**Then** `403` jön (AD-3, INV-1), és ezt e2e teszt ellenőrzi

### Story 2.2: Háztartásaim választó

As a több háztartásban élő felhasználó,
I want egy „Háztartásaim” részt, ahol kiválasztom, melyikkel dolgozom,
So that a kiadások a jó háztartásba kerüljenek.

**Acceptance Criteria:**

**Given** több háztartás tagja vagyok
**When** megnyitom a Háztartásaim részt
**Then** kártyákon látom őket (név, tagok monogramjai), és egy érintéssel váltok

**Given** választottam egy háztartást
**When** később megnyitom az appot
**Then** az utoljára választott háztartás nyílik meg (`localStorage`)

**Given** egyetlen háztartásom van
**When** az app megnyílik
**Then** egyből az nyílik meg; a választó a fejlécből így is elérhető, ott új háztartás is létrehozható

**Given** még nincs háztartásom
**When** belépek
**Then** egy üres állapot felajánlja a létrehozást, vagy jelzi, hogy meghívó linkkel lehet csatlakozni

### Story 2.3: Meghívó link

As a háztartás tulajdonosa,
I want meghívó linket küldeni,
So that a többiek csatlakozzanak.

**Acceptance Criteria:**

**Given** a háztartás beállításai
**When** „Meghívó link” gombot nyomok
**Then** egy 7 napig érvényes link jön létre, a telefon megosztó menüje (`navigator.share`) nyílik meg, vagy vágólapra másolható

**Given** egy érvényes link
**When** egy bejelentkezett felhasználó megnyitja és elfogadja
**Then** tag lesz; ha nincs bejelentkezve, belépés vagy regisztráció után folytatódik (AD-5)

**Given** lejárt vagy visszavont link
**When** megnyitják
**Then** érthető hibaüzenet jelenik meg, csatlakozás nincs (INV-4)

### Story 2.4: Tagok kezelése

As a háztartás tagja,
I want látni a tagokat, és kilépni,
So that a háztartás naprakész legyen.

**Acceptance Criteria:**

**Given** a taglista
**When** megnyitom
**Then** minden tag monogramos avatárral és névvel látszik

**Given** tulajdonos vagyok
**When** eltávolítok egy tagot
**Then** a tag nem fér hozzá többé, a korábbi tételei megmaradnak a nevével

**Given** tag vagyok
**When** kilépek
**Then** a háztartás eltűnik a Háztartásaim listámból; az utolsó tulajdonos csak akkor léphet ki, ha átadta a tulajdont vagy törli a háztartást

## Epic 3: Háztartási kiadások

### Story 3.1: Kiadás rögzítése tételekkel

As a háztartás tagja,
I want egy vásárlást tételesen rögzíteni,
So that lássuk, mire ment a pénz.

**Acceptance Criteria:**

**Given** a kiválasztott háztartás
**When** megnyomom a „+ Új kiadás” gombot (alul, a hüvelykujj zónájában)
**Then** teljes képernyős űrlap nyílik: dátum (alapból ma), bolt, tételek (név, mennyiség, ár)

**Given** tételeket adok meg
**When** elmentem
**Then** a kiadás végösszegét a szerver számolja a tételekből, egész forintban (AD-6, INV-3)

**Given** az összeg mező
**When** megérintem
**Then** numerikus billentyűzet jelenik meg

### Story 3.2: Monogramos „ki vette” jelölés és közös tétel

As a háztartás tagja,
I want minden tételnél megjelölni, ki vette, akár többeket is,
So that a kimutatás tudja, kinek mennyi jut.

**Acceptance Criteria:**

**Given** egy tétel
**When** megjelenik
**Then** a háztartás tagjai kis monogramos ikonként látszanak (pl. NM, HD), tagonként saját színnel; alapból a háztartás összes aktív tagja ki van jelölve (módosítva 2026-12-06)

**Given** több monogramot kijelölök
**When** elmentem
**Then** a tétel ára egyenlően oszlik a kijelöltek között, a maradék forint a lista elején állókhoz kerül (`splitEvenly`), a részek összege pontosan a tétel ára

**Given** egy tétel
**When** egyetlen tag sincs kijelölve
**Then** nem menthető, mezőszintű hibát kapok

**Given** „mindenkié” gyorsgomb
**When** megnyomom
**Then** minden tag kijelölődik az adott tételen

### Story 3.3: Kiadások listája

As a háztartás tagja,
I want hónapra szűrt listában látni a közös kiadásokat,
So that tudjam, mi történt.

**Acceptance Criteria:**

**Given** a Kiadások oldal
**When** megnyílik
**Then** az aktuális hónap kiadásai kártyákon (dátum, bolt, összeg, érintett monogramok), legújabb elöl; hónapváltó felül

**Given** egy kártya
**When** megérintem
**Then** a tételek és tételenként a monogramok látszanak

### Story 3.4: Kiadás szerkesztése és törlése

As a háztartás tagja,
I want javítani vagy törölni egy kiadást,
So that a hibás rögzítés ne torzítson.

**Acceptance Criteria:**

**Given** egy kiadás
**When** szerkesztem és mentem
**Then** a végösszeg és a részek újraszámolódnak

**Given** törlés
**When** megerősítem a daisyUI `modal` párbeszédben
**Then** soft delete (`deletedAt`), a listából és a kimutatásból eltűnik

## Epic 4: Személyes bevétel és kiadás

### Story 4.1: Személyes tranzakció rögzítése

As a felhasználó,
I want saját kiadást és bevételt rögzíteni, például ha eladok valamit,
So that a saját pénzügyeim is egy helyen legyenek.

**Acceptance Criteria:**

**Given** a Személyes oldal
**When** „+ Kiadás” vagy „+ Bevétel” gombot nyomok
**Then** egyszerű űrlap: összeg, dátum, megnevezés, megjegyzés

**Given** egy másik felhasználó
**When** az én személyes adataimat próbálja lekérni bármely végponton
**Then** nem kapja meg; csak `/me/...` végpontok vannak (AD-4, INV-2), e2e teszt ellenőrzi

### Story 4.2: Személyes lista, szerkesztés, törlés

As a felhasználó,
I want hónapra szűrve látni és javítani a saját tételeimet,
So that pontos legyen a kimutatás.

**Acceptance Criteria:**

**Given** a Személyes oldal
**When** megnyílik
**Then** a hónap bevételei és kiadásai egy listában, eltérő színnel és előjellel, felül a havi összesítés

**Given** egy tétel
**When** szerkesztem vagy törlöm
**Then** a lista és az összesítés frissül

## Epic 5: Blokk beolvasás

### Story 5.1: DeepSeek beolvasó végpont

As a fejlesztő,
I want egy szerveroldali végpontot, ami képből tétel-javaslatot ad,
So that a kulcs és a költség a szerveren maradjon.

**Acceptance Criteria:**

**Given** `POST /api/v1/receipt-scans` egy JPEG/PNG/WebP képpel (max 10 MB)
**When** a DeepSeek válaszol
**Then** zod-dal validált javaslat jön vissza (`store`, `date`, `items[]`, `total`); a kép nem tárolódik (AD-7)

**Given** hibás JSON, időtúllépés (20 s) vagy kiesés
**When** a hívás fut
**Then** problem+json hiba jön, a kliens kézi rögzítésre vált

**Given** a napi (30/fő) vagy a havi globális korlát elfogyott
**When** újabb beolvasást kérnek
**Then** `429` jön érthető üzenettel

**Given** a kliens válaszai és a naplók
**When** átnézem őket
**Then** a `DEEPSEEK_API_KEY` sehol nem jelenik meg (INV-6)

### Story 5.2: Fotó és ellenőrzés a kiadás űrlapon

As a háztartás tagja,
I want lefotózni a blokkot, és a felismert tételeket javítva menteni,
So that ne kelljen begépelnem.

**Acceptance Criteria:**

**Given** az Új kiadás űrlap
**When** a „Blokk fotó” gombot nyomom
**Then** a hátsó kamera nyílik (`capture="environment"`), vagy galériából választhatok; a kép feltöltés előtt 2000 px-re kicsinyül

**Given** a beolvasás kész
**When** megjelennek a tételek
**Then** szerkeszthető sorokként az űrlapba kerülnek, alapból a háztartás összes aktív tagjával; semmi nem mentődik, amíg a „Mentés” gombot meg nem nyomom (INV-5)

**Given** a tételek összege eltér a blokk végösszegétől
**When** az eltérés megjelenik
**Then** figyelmeztetés mutatja a különbséget

### Story 5.3: Beolvasás személyes kiadáshoz és pontosság mérése

As a felhasználó,
I want személyes kiadásnál is használni a blokk fotót,
So that ott is gyors legyen.

**Acceptance Criteria:**

**Given** a személyes „+ Kiadás” űrlap
**When** blokkot fotózok
**Then** a végösszeg és a bolt kerül az űrlapba

**Given** egy mentett, beolvasott kiadás
**When** elmentődik
**Then** névtelen statisztika rögzül: javasolt és elfogadott tételek száma, eltelt idő (OKR-1, OKR-2 méréséhez)

## Epic 6: Havi kimutatások

### Story 6.1: Havi kimutatás API

As a fejlesztő,
I want egy számított havi kimutatás végpontot,
So that a felület egy hívásból rajzoljon.

**Acceptance Criteria:**

**Given** `GET /api/v1/me/reports/monthly?month=2026-11`
**When** lefut
**Then** visszaadja: bevétel (jövedelem + egyszeri bevételek), személyes kiadás, háztartási részem (`splitEvenly` részek összege), háztartásonkénti bontás a háztartás teljes kiadásával, a személyes és háztartási % arányt, és az egyenleget (AD-8)

**Given** tesztadatok közös tételekkel
**When** a unit teszt lefut
**Then** a számok forintra egyeznek a kézi számolással; a hónap határa Europe/Budapest

### Story 6.2: Kimutatás oldal

As a felhasználó,
I want hónapra lapozva látni, mennyit költöttem közösen és magamra,
So that értsem, hova megy a pénzem.

**Acceptance Criteria:**

**Given** a Kimutatás oldal
**When** megnyílik
**Then** az aktuális hónap: összkiadás, ebből személyes és háztartási, a két rész %-a (daisyUI `radial-progress` vagy kördiagram), bevétel és egyenleg; hónaplapozás balra-jobbra húzással is

**Given** több háztartás
**When** a háztartási részt megérintem
**Then** háztartásonkénti bontás nyílik, a háztartás teljes kiadásával

**Given** egy hónap adat nélkül
**When** megnyílik
**Then** üres állapot jelzi, hogy nincs rögzített tétel
