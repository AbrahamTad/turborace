# TurboRace – lärarpresentation och live-demo

Planera **2 minuter presentation och 5 minuter demo**. Ha [rapporten](exam-report.md), [kravchecklistan](requirements-checklist.md) och [testresultaten](testing-performance.md) öppna.

## Presentation · 2 minuter

| Tid | Visa | Säg |
| --- | --- | --- |
| 0:00–0:25 | Startmenyn | Jag byggde TurboRace för att visa hur ett snabbt webbläsarspel och ett kontosystem kan fungera tillsammans. Man kan spela som gäst direkt. Ett konto gör att man kan spara sina tider. |
| 0:25–1:00 | [Spelvyn](../src/game/GameCanvas.tsx) och [Zustand-lagret](../src/gameStore.ts) | React visar menyer och HUD. Phaser ritar banan och driver loppet. TypeScript beskriver datan, och Zustand delar tillstånd mellan spel och gränssnitt. Supabase hanterar inloggningen och sparar uppgifter i PostgreSQL. |
| 1:00–1:30 | Resultat- och behörighetsflödet | AI-bilarna försöker köra om och bromsar för trafik. Ett giltigt varv kräver tre kontrollpunkter. Databasen begränsar åtkomsten till privata uppgifter och kontrollerar Admin- och Owner-anrop. |
| 1:30–2:00 | [Tester och prestanda](exam-report.md#tester-och-prestanda) | 28 enhetstester, sju Chromium-scenarier och 155 databaskontroller passerade. I den tidigare mätningen blev menybilden klar ungefär en sekund tidigare. Bildtiderna varierade. Publik driftsättning och tester med fysisk mobil och skärmläsare återstår. |

## Förbered lokalt

1. Följ [README](../README.md#local-accounts-and-leaderboard) för Vite och Supabase. Använd en lokal testmiljö med fiktiva uppgifter. Kontrollera att meny och topplista laddar.
2. Ha ett e-postbekräftat Player-testkonto. Ge det visningsnamnet `Demo Driver` före visningen. Kör och spara ett giltigt lopp som reserv. Öppna spelet utloggat i den profil som ska visas för läraren.
3. Öppna en separat webbläsarprofil med ett redan behörigt lokalt Admin- eller Owner-testkonto. Kontrollera att **Admin Dashboard** går att öppna och att sökning hittar det fiktiva Player-kontot. Förbered dig på att visa sökning och att avbryta en bekräftelse.
4. Öppna terminalen för den lokala testdatabasen. Supabase körs normalt i en container som heter `supabase_db_turborace`. Använd namnet för den faktiska teststacken om det skiljer sig. Förbered frågan nedan och kontrollera att den visar en testtid.

## Live-demo · 5 minuter

1. **0:00–0:50 · Logga in och visa profilen.** Välj **Account → Log In** och använd Player-testkontot. Öppna **My Profile**, skriv `Demo Driver` och välj **Save changes**. Visa bekräftelsen och namnet i kontomenyn. Visa vid tid över **Settings → Preferred controls**.
2. **0:50–2:20 · Kör ett lopp.** Använd **Tab** för att visa fokus och **Enter** på **Start race**. Håll **↑** för att köra och korrigera med **←** och **→** vid behov. Visa hastighet, placering och kontrollpunkter. Tryck **Esc**, visa att klockan står stilla och välj **Resume**. Kör förbi alla tre kontrollpunkter och mållinjen. Visa att fokus hamnar på resultatrubriken och att en fjärdeplats också kan sparas. Förklara att DNF visas om spelaren blir stående efter sista AI-föraren eller fortfarande är på banan när tidsgränsen nås.
3. **2:20–3:10 · Visa topplistan.** Visa **Race results saved**, **Personal best** och **Recent results**. Peka på `Demo Driver` i den publika topplistan om tiden platsar bland de tio bästa i testdatabasen. Förklara att den visar spelarens snabbaste sparade tid, medan resultatvyn visar ordningen i det senaste loppet.
4. **3:10–3:55 · Visa databasen.** Kör den förberedda frågan. Peka på den senaste tiden i millisekunder och jämför med **Recent results**. Visa [RLS-regeln för resultat](../supabase/migrations/20261206000000_create_player_data.sql) i repot. Förklara att databasoperatören i terminalen och spelaren i webbläsaren har olika behörighet.
5. **3:55–5:00 · Visa Admin Dashboard.** Öppna `/admin` som Player och visa meddelandet om saknad behörighet. Byt till profilen med ett behörigt testkonto och öppna **Admin Dashboard** från kontomenyn. Sök på `Demo Driver` och fäll ut kontokortet. Öppna en bekräftelse för **Clear results** och tryck **Cancel**. Visa **Role Management** och **Admin activity** om den behöriga profilen är Owner.

### Databasfråga för steg 4

```sh
docker exec -i supabase_db_turborace psql -X -U postgres -d postgres <<'SQL'
begin read only;
select p.display_name, r.time_ms, r.created_at
from public.race_results as r
join public.profiles as p on p.user_id = r.user_id
where p.display_name = 'Demo Driver'
order by r.created_at desc, r.id desc
limit 5;
commit;
SQL
```

## Reserv om ett steg strular

- Om loppet slutar i DNF, visa statusen och använd testkontots tidigare sparade tid för topplista och databas. Om sparningen misslyckas, visa **Retry saving**.
- Om kontotjänsten saknas, visa gästloppet och beskriv skillnaden mellan de fiktiva Supabase-svaren i [Chromium-testet](../tests/browser/race.spec.ts) och de riktiga SQL-reglerna som testas med `npm run test:db`.
- Om ett lokalt Admin- eller Owner-konto saknas, visa Player-vyn på `/admin`, [rolltabellen](admin.md#permissions) och [rolltesterna](../supabase/tests/account_roles.test.sql). Beskriv det som en visning av åtkomstkontrollen och testbeviset. Kör den behöriga delen när en förberedd testprofil finns.
