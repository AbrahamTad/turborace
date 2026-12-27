# TurboRace – examensarbete

Abraham Tadesse · Frontend Developer

## Abstract

TurboRace is a browser-based arcade racing game. The aim was to combine a short, playable race with a web interface for accounts and results. React displays the interface, Phaser runs and renders the race, Zustand shares state, and TypeScript defines the data passed between them. Supabase provides email authentication and a PostgreSQL database for profiles, settings and race times. Database policies and functions control access to player data and moderation tools.

The game supports guest play and registered players. Automated checks cover the race rules, account flows and database permissions. In three cold Lighthouse runs per device, median homepage Performance improved from 42 to 97 on mobile and from 57 to 100 on desktop. Loading Phaser at the first race and serving smaller responsive artwork reduced mobile median Largest Contentful Paint from 22.47 to 2.26 seconds. The accessibility work improved keyboard navigation, focus and status feedback. Full WCAG conformance, physical device testing and public deployment remain unverified.

## Bakgrund och mål

Målet var att bygga ett kort racingspel som går att starta direkt i webbläsaren. Spelet riktar sig till ungdomar och vuxna som vill spela ett snabbt lopp på dator, surfplatta eller mobil. Ett konto ska ge ett mervärde genom sparade tider och inställningar. Projektet omfattar en bana och ett varv mot tre motståndare. Planerade extrafunktioner som fler banor, bilfärger och nitro ligger kvar som öppna ärenden. [Förstudie](https://github.com/AbrahamTad/turborace/blob/14f89b940ba88f40068b6d3555ec4aa02304be29/docs/research-and-scope.md), [kravchecklista](requirements-checklist.md)

Arbetet började med en Figma-prototyp för meny, race, paus, resultat och kontovyer. Sedan byggdes styrningen och loppet. Konto, topplista och administration tillkom i nästa steg. Efter det förbättrades layout och tillgänglighet, och spelreglerna testades i kod och webbläsare. [Designplan](figma-design.md), [test- och prestandarapport](testing-performance.md)

## Så fungerar tekniken

React visar menyer, knappar, formulär, HUD (information under loppet), resultat och administration. React visar menyn direkt. När spelaren väljer **Start race** laddas Phaser och banans bilder parallellt, varefter spelvyn visar canvasen. Phaser kör den återkommande speluppdateringen, läser styrning och ritar väg, bilar och effekter. Vägens perspektiv skapar en 3D-känsla i en 2D-vy. Därför kallas spelet 2.5D. [Spelvyn](../src/game/GameCanvas.tsx), [Phaser-scenen](../src/game/RacingScene.ts)

TypeScript beskriver bland annat styrkommandon, tävlingsfaser, spelarinställningar och resultat. Det gör att typfel mellan delarna kan upptäckas vid bygget. Zustand lagrar gemensamt tillstånd som hastighet, tid, placering och inloggad session. När spelaren väljer **Start race** väntar gränssnittet på att banan och kontosessionen är klara innan loppet startar. Phaser uppdaterar loppet och rapporterar bland annat tid och position till Zustand. React läser värdena och uppdaterar HUD:en. [Spelregler och typer](../src/game/race.ts), [Zustand-lagret](../src/gameStore.ts)

Supabase Auth hanterar e-postbekräftelse, inloggning och sessioner. Klienten hämtar kontodata när sessionen ändras. Supabase ansluter också appen till PostgreSQL, som lagrar profiler, inställningar och resultat. När spelaren går i mål köas en giltig tid för den som var inloggad vid starten. React anropar databasfunktionen `save_race_result` via Supabase och laddar om topplistan när sparningen lyckas. Samma race-ID kan användas igen vid nätfel utan att skapa en dubblett. [Kontoflödet](../src/auth/useAccount.ts), [resultatsparning](../src/game/useRaceResultSaving.ts), [databasfunktionen](../supabase/migrations/20261215130000_save_race_results.sql)

## Konton, CRUD och dataskydd

CRUD står för skapa, läsa, uppdatera och ta bort data. Kontoregistrering skapar en profil och standardinställningar via en databastrigger. Spelaren kan läsa och uppdatera egna uppgifter. Det går att rensa visningsnamnet, vilket sparar ett tomt värde, och återställa inställningarna till standardvärden. Profil- och inställningsrader kan skapas vid sparning om de saknas. Behörig personal kan ta bort resultat eller konton via Admin Dashboard. Kontoradering tar också bort spelarens kopplade speldata. [Grundschema](../supabase/migrations/20261206000000_create_player_data.sql), [profil och inställningar](../supabase/migrations/20261215132000_complete_profile_settings.sql), [kontoroller](../supabase/migrations/20261215120000_add_account_roles.sql)

Row Level Security (RLS) är PostgreSQL:s regler för vilka rader en användare får läsa eller ändra. Spelarens ID och aktiva session kontrolleras för den privata datan. Resultat sparas genom en databasfunktion som bland annat kontrollerar att sessionen hör till rätt konto, att ett varv har rapporterats och att tiden är minst 14 sekunder. Den publika topplistan använder en egen funktion som lämnar ut placering, visningsnamn och tid för högst tio konton. Varje konto syns med sin bästa tid. [Sessionsregler](../supabase/migrations/20261215000000_add_admin_dashboard.sql), [topplistan](../supabase/migrations/20261215133000_rank_each_drivers_best_time.sql)

En **Player** hanterar sina egna uppgifter. En **Admin** kan söka efter Player-konton, begränsa dem, häva begränsningar, rensa resultat och ta bort konton. En **Owner** kan också moderera Admin-konton, befordra och degradera Admins och se en aktivitetslogg. Databasen kontrollerar aktuell roll och session vid behörighetskrävande anrop. Owner-kontot har särskilt skydd. [Admin Dashboard](admin.md), [behörighetstester](../supabase/tests/account_roles.test.sql)

## Motståndare, kollisioner och målgång

De tre AI-bilarna följer regler för fart och filval. En bil saktar ner i kurvor och bedömer avståndet till annan trafik. Den försöker byta till en ledig fil när en bil framför är långsammare. När det saknas plats anpassar den i stället farten. [Trafiklogik](../src/game/traffic.ts)

Vid varje uppdatering räknar spelet ut när bilarna först får kontakt under rörelsen. Då minskar farten och en sidokollision kan knuffa bilen åt sidan. Styrningen återhämtar sig gradvis. Gnistor, damm och kort kamerarörelse ger återkoppling, och HUD:en visar en status om spelaren kolliderar. Systemets inställning för minskad rörelse tar bort damm, kamerarörelse och skakning i bilens visuella läge. [Kollisionseffekter](../src/game/crashEffects.ts), [HUD](../src/game/RaceHud.tsx)

Klockan startar tillsammans med AI-bilarna och stannar vid paus. För ett giltigt varv måste föraren passera tre kontrollpunkter i ordning och därefter köra framåt över mållinjen. Tiden vid själva övergången sparas för en inloggad spelare, även vid fjärde plats. Loppet avslutas när alla går i mål, när spelaren varit stilla i tio sekunder i sträck efter sista AI-bilens målgång eller när klockan når 90 sekunder. Förare som är kvar på banan får **Did Not Finish (DNF)**. DNF får en placering i resultatvyn efter de förare som gått i mål och ger ingen sparad tid. [Tävlingssimulering](../src/game/raceSimulation.ts), [resultatvyn](../src/game/RaceScreen.tsx)

## Tillgänglighet och responsivitet

Granskningen utgick från WCAG 2.1 A/AA. En hopplänk tar tangentbordsanvändare till spelet. Fokus flyttas till resultatets rubrik efter loppet och tillbaka till den knapp som öppnade en dialog när knappen finns kvar. Status om kontrollpunkter och kollisioner kan läsas upp via HTML, och formulärfel kopplas till sina fält. Admin-bekräftelser börjar med fokus på **Cancel**. Meny, HUD och kontovyer anpassas till smala skärmar. [Tillgänglighetsgranskning](accessibility-audit.md), [responsiv layout](https://github.com/AbrahamTad/turborace/pull/39)

WAVE och axe rapporterade inga fel inom de dokumenterade automatiska kontrollerna av tio tillstånd. Rapporten innehåller också tangentbordskontroller, tester av 200 och 400 procents zoom i Chromium och uppmätt textkontrast ned till 4,7:1 i de provade ytorna. Tester med fysisk mobil och skärmläsare, granskning av canvasens blinkningar och spel utan syn återstår. Full WCAG-överensstämmelse är öppen. [Resultat och öppna kontroller](accessibility-audit.md)

## Tester och prestanda

Under dokumentationsarbetet installerades beroendena med `npm ci`. TypeScript och produktionsbygget gick igenom. Vitest klarade 28 enhetstester och den isolerade PostgreSQL-miljön klarade 155 pgTAP-kontroller i fyra testfiler. SQL-testerna kör riktiga migreringar och kontrollerar bland annat privata rader, moderering och resultatsparning. Alla sju ordinarie Chromium-scenarier gick igenom. De använder fiktiva Supabase-svar och kontrollerar bland annat ett helt lopp, DNF, sparning efter nätfel, mus, emulerad touch och tillgänglighetsregler för meny och HUD. [Testkommandon och tidigare verifiering](testing-performance.md#follow-up-checks), [webbläsartester](../tests/browser), [SQL-tester](../supabase/tests)

Ett separat test i Chromium använde en ny, isolerad Supabase-stack med alla sju migreringar. Ett fiktivt konto registrerades, bekräftades i Mailpit och loggade in. Sparat visningsnamn och styrval fanns kvar efter omladdning. Ett fullföljt lopp på 23,602 sekunder visades i topplistan och fanns i PostgreSQL som 23 602 ms. En Player nekades åtkomst till Admin Dashboard. Den tidigare tillgänglighetsgranskningen provade Admin-vyn med fiktiva svar. Behörigheterna kontrollerades i SQL-testerna. [Tidigare gränssnittstester för Admin](accessibility-audit.md#test-results), [databaskontroller](../supabase/tests/admin_dashboard.test.sql)

Prestandatestet i PR #41 jämförde fem par av produktionsbyggen i Chromium på en dator, med Canvas-rendering och samma simulerade nätverk. Medianen till startklar meny sjönk från 5,01 till 4,78 sekunder. Tiden till avkodad menybild sjönk från 7,70 till 6,68 sekunder. Den lata spelmodulen blev cirka 110 kB mindre före gzip. Bildfrekvens och långa bildintervall varierade mellan körningarna. Det går därför att visa kortare starttid i detta test, medan effekten på jämnheten under loppet är oklar. Vite varnar fortfarande för spelmodulens storlek. [Mätmetod och fullständiga siffror](testing-performance.md#benchmark-method), [PR #41](https://github.com/AbrahamTad/turborace/pull/41)

Den senaste Lighthouse-mätningen jämförde tre kalla sidladdningar per enhet. Medianen för Performance steg från 42 till 97 på mobil och från 57 till 100 på dator. På mobil sjönk medianen för Largest Contentful Paint från 22,47 till 2,26 sekunder och Total Blocking Time från 3 008 till 131 ms. Menyn visades innan Phaser laddades och den responsiva bilden kunde hämtas redan från HTML-dokumentet. Tillgänglighet, Best Practices och SEO fick 100 på båda enhetstyperna i den lokala mätningen. [Lighthouse-resultat och metod](testing-performance.md#lighthouse-optimization)

## Slutsats och kvarvarande arbete

Projektet visar ett körbart lopp och hur ett webbaserat spel kan koppla samman konton, sparade tider och åtkomstkontroll. Dokumentationen gör det möjligt att köra spelet lokalt och kontrollera vilka testresultat som stöder de olika delarna. Valideringen av sparade tider räcker för en topplista för nöjesspel. Eftersom tiden kommer från webbläsaren kan en ändrad klient skicka en påhittad men rimlig tid.

Vid dokumentationens kontroll var CI- och release-PR:n #42 öppen. Publicering och kontroll av ett publikt bygge återstår. Lokala länkar och rubrikankare kontrollerades. Figma-prototypens länk svarade, medan designlänken gav HTTP 403 vid kontrollen. Den fullständiga, tidtagna presentationen med ett redan behörigt lokalt testkonto återstår. [CI och publicering](https://github.com/AbrahamTad/turborace/pull/42), [presentation och demo](exam-presentation.md)
