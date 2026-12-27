# TurboRace – detaljerade projektbevis

Skolans formella G/VG-checklista finns direkt i [README](../README.md#betygskriterier). Den här sidan kompletterar checklistan med projektbevis från V1–V3-planen och GitHub-ärenden. En bock här betyder att den enskilda projektaktiviteten har dokumenterat bevis, inte att hela betygskriteriet är uppfyllt. Öppna delar har egna rader. [Förstudie och avgränsning](https://github.com/AbrahamTad/turborace/blob/14f89b940ba88f40068b6d3555ec4aa02304be29/docs/research-and-scope.md), [Issue #17](https://github.com/AbrahamTad/turborace/issues/17)

## Grundspel och webbfunktioner

- [x] Förstudie med målgrupp, två referensspel och avgränsning. [Issue #1](https://github.com/AbrahamTad/turborace/issues/1), [förstudie](https://github.com/AbrahamTad/turborace/blob/14f89b940ba88f40068b6d3555ec4aa02304be29/docs/research-and-scope.md)
- [x] Figma-plan för meny, lopp, resultat och kontovyer. [Designplan och prototyp](figma-design.md), [PR #21](https://github.com/AbrahamTad/turborace/pull/21)
- [x] React, TypeScript och Phaser med en körbar bana och tangentbord. [PR #22](https://github.com/AbrahamTad/turborace/pull/22), [PR #23](https://github.com/AbrahamTad/turborace/pull/23), [Phaser-scenen](../src/game/RacingScene.ts)
- [x] Tre AI-förare, HUD, paus, omstart, målgång och resultat. [AI](https://github.com/AbrahamTad/turborace/pull/27), [HUD](https://github.com/AbrahamTad/turborace/pull/28), [spelvyer](https://github.com/AbrahamTad/turborace/pull/29), [målgång och DNF](testing-performance.md#race-completion-follow-up)
- [x] Mus, touch och responsiv layout. Kontrollerat med emulerad touch och mindre vyer i Chromium. [Styrning](https://github.com/AbrahamTad/turborace/pull/34), [layout](https://github.com/AbrahamTad/turborace/pull/39), [webbläsartester](../tests/browser/race.spec.ts)
- [x] Supabase Auth och PostgreSQL med e-postbekräftelse, profil och inställningar. CRUD visas genom registrering, läsning och uppdatering av egna uppgifter samt behörig radering av konton och resultat. [Auth och databas](https://github.com/AbrahamTad/turborace/pull/25), [profil och inställningar](https://github.com/AbrahamTad/turborace/pull/38), [Admin-behörigheter](admin.md#permissions)
- [x] Sparade lopp, personbästa och publik topplista. [PR #37](https://github.com/AbrahamTad/turborace/pull/37), [SQL-test för resultat](../supabase/tests/race_results.test.sql)
- [x] README med lokal installation och verifieringskommandon samt rapportutkast med engelsk sammanfattning. [README](../README.md), [examensrapport](exam-report.md)
- [ ] Testa ett publicerat bygge och lägg till den verifierade länken. Publicering återstår. [Issue #16](https://github.com/AbrahamTad/turborace/issues/16), [Issue #17](https://github.com/AbrahamTad/turborace/issues/17)

## Fördjupning och verifiering

- [x] Delat tillstånd i Zustand mellan kontoflöden, React-vyer och Phaser. [PR #26](https://github.com/AbrahamTad/turborace/pull/26), [tillståndslagret](../src/gameStore.ts)
- [x] AI med filbyten och inbromsning, kontakt med återhämtning samt regler för DNF och giltig fjärdeplats. [Trafiktester](../tests/unit/traffic.test.ts), [simuleringstester](../tests/unit/race-simulation.test.ts), [Chromium-scenarier](../tests/browser/race-completion.spec.ts)
- [x] RLS och rollbaserad Admin Dashboard med Owner-skydd och aktivitetslogg. [Admin](https://github.com/AbrahamTad/turborace/pull/30), [roller](https://github.com/AbrahamTad/turborace/pull/36), [rolltester](../supabase/tests/account_roles.test.sql)
- [x] Dokumenterade WCAG 2.1 A/AA-förbättringar och kontroller för tangentbord, fokus, kontrast, statusmeddelanden och zoom. [PR #40](https://github.com/AbrahamTad/turborace/pull/40), [granskningsresultat](accessibility-audit.md#test-results)
- [ ] Kontrollera fysisk iOS och Android, skärmläsare och visuella effekter i canvas. Full WCAG-överensstämmelse är ej verifierad. [Öppna tillgänglighetskontroller](accessibility-audit.md#checks-still-open)
- [x] Automatiserade enhets-, webbläsar- och databastester samt dokumenterad före- och eftermätning av uppstarten. [PR #41](https://github.com/AbrahamTad/turborace/pull/41), [mätning och begränsningar](testing-performance.md#before-and-after)
- [x] Dokumentera tre kalla Lighthouse-körningar per enhet före och efter optimering av den publika startsidan. [Lighthouse-resultat](testing-performance.md#lighthouse-optimization)
- [ ] Mät spelprestanda på fysisk mobil och med hårdvaruacceleration. [Prestandabegränsningar](testing-performance.md#known-limitations)
- [ ] CI och villkorad publicering på huvudgrenen. PR #42 dokumenterar sin CI-körning och ett avsiktligt fel som spärrade publicering. PR:n var öppen vid kontroll och livekontrollen återstår. [PR #42](https://github.com/AbrahamTad/turborace/pull/42), [avsiktligt fel](https://github.com/AbrahamTad/turborace/actions/runs/51980877700)
- [x] Kort lärarpresentation och körschema för spel, profil, topplista, databas och Admin Dashboard. [Presentation och demo](exam-presentation.md)
- [ ] Tidtag hela presentationen med den som håller den och ett redan behörigt lokalt testkonto för Admin-vyn. [Förberedelser](exam-presentation.md#förbered-lokalt)

## V3 – valfria extrafunktioner

- [ ] Andra banan. [Issue #18](https://github.com/AbrahamTad/turborace/issues/18)
- [ ] Bilfärger. [Issue #19](https://github.com/AbrahamTad/turborace/issues/19)
- [ ] Nitro. [Issue #20](https://github.com/AbrahamTad/turborace/issues/20)
