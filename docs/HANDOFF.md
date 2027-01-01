# HANDOFF.md — State of the project between threads

> Every thread reads this second (after `CLAUDE.md`). Every thread **overwrites "Current State"** and **appends one line to "Log"** before finishing. Keep it short and factual. This file is the memory between phases.

## Current State

**Last completed work (2026-12-31):** new tool `/water-heater-rental/` (rent or buy), **live** since 2026-12-31 (owner OK on a decision card); style 0.26.1. Keyword Map 15.
- `data/water-heater-rental.json`: five price lists from four U.S. providers (Loup, Butler, Unitil, Hubbell), each with quote, URL and check date. Re-read them yearly or when a price changes. Berkshire Gas also publishes prices, but its page did not open for us: add it only once read.
- `assets/js/formulas.js` rentVsBuy; `assets/js/rent-or-buy.js`; `content/water-heater-rental.php`; methodology `#water-heater-rental`; brief `docs/briefs/water-heater-rental.md`; tests in `tests/new-tools.test.mjs`.
- The build stops if the example verdicts in the prose stop being true.
- Linked from the installation cost page and the New York cost page (GSC: 273 of 278 rental impressions landed there).
- Verified before deploy: `npm test` 149/149, `validate-data` OK, page rendered at 360 px (first input inside 360×640, no sideways scroll) and used in Chromium.
- GSC audit #5 (project files `gsc-audit/2026-12-31/`): nothing else to change; **next check about 2027-01-12**.

**Earlier (2026-12-22, third):** Phase 2 post-fix audit fixes (owner OK), style 0.25.3. No new URLs. Report: project files `hotwatermath/audit/2026-12-22-phase2-postfix/verification.md`.
- Recall lookup: `serialFormat` per recall in `data/recalls.json`; `formulas.serialStatus` gives in / out / short / unknown. Only a readable serial can be "outside the range"; short or unreadable ones stay a possible match. New serial-limited recalls need a sourced `serialFormat` (none = never "outside").
- Maintenance schedule: install and last service are checked by month and year; formula lines use each row's `basis`.
- Tankless vs tank: the wording follows cash spent and value left; no change to the figures. Tests at 13, 14, 20, 21 years.
- One-line notes under the expansion tank maximum pressure and the tankless UEF inputs. `dateModified` corrected on 7 older pages; `validate-data` warns when content is newer than its date.
- Not done (optional): separate service dates per task (finding 7). Open question: recall 16177 A0515/A1015–A1615 serials apply to the M models only; we also match them on T models (over-warns).
- Verified before deploy: `npm test` 147/147, `validate-data` OK (2 expected date warnings: flush and anode pages, markup-only change).

**Earlier the same day (second):** fixes from the cross-checked ChatGPT audit (owner OK), style 0.25.1. No new URLs. Report: project files `hotwatermath/audit/2026-12-22-chatgpt-crosscheck/crosscheck.md`.
- California page: every price includes the code items its law requires (`presetExtra` in `data/state-pages.json`; computed `figures.codeAdd`). The 50-state tables stay like for like, with a note; the cost calculator reminds California users to tick code items (`client.required`).
- Tankless tool: hidden gas efficiency no longer breaks the electric mode comparison; warning when the setting is below the shower temperature. Family-of-4 table shows hot GPM per state.
- Tankless vs tank headline leads with cash spent, then the total after value left.
- Medians and UEF print the digits the math uses (`fmtFhr`, `formatUef`): 68.5, 0.635. Home cards regrouped, six new icons.
- Verified before deploy: `npm test` 140/140, `validate-data` OK, 6 changed pages rendered in a PHP harness, no sideways scroll at 360 px.

**Earlier the same day:** GSC audit #4 site work (owner OK), style 0.25.0. No new URLs.
- Relief valve page: leak diagnoser, gauge-reading table, "at night" and thermostat sections.
- Reset button page: reset trip checker. Element page: element ohm checker.
- Brand age pages: "age by serial number" tables on Rheem, Navien, American, Whirlpool (all 7 now have one); sibling-brand table on all 7; extra Whirlpool links.

**2027-01-01 (latest):** year rollover and rebate recheck, style 0.26.2. IRS 25C and 25D pages still say the credits ended 2025-12-31, so the "in 2026?" questions and two meta descriptions now say 2027. NASEO's table (updated 2026-12-04) and every program page were re-read: Michigan paused, Wisconsin reserved, Georgia and Maine do not pay for water heaters, New Hampshire open, Minnesota closed pilot; Con Edison $1,300, Georgia Power up to $1,200; HEEHR pays only for replacing electric heaters (DOE Program Notice 26-2). The finder's default state is now North Carolina (was Michigan). `data/heehr-states.json`: any status but `open` needs `statusLabel` + `pageQuote`. Recheck Michigan and DC first; next rebate review 2027-04-01. Cost Index stays 2026 until its data is rebuilt.

**Next phase to run:** the GSC check about 2027-01-12, then Phase 7.

**What exists now (new or changed):**
- `data/diagnosers.json`, `data/computed/diagnosers.json`; `data/safety.json` (Bradford White reference, `element.bwTolerance`); `data/input-limits.json` (`element-ohm-checker`).
- `assets/js/diagnoser.js`, `assets/js/element-check.js`; formulas.js + diagnose, elementReading. **After any `assets/js/` change run `npm run build:js`** (theme serves `assets/jsmin/`).
- `parts/diagnoser-inputs.php`, `parts/element-check-inputs.php`, `parts/brand-age-links.php`; `parts/calculator.php` takes `id` and `anchor`.
- Methodology `#diagnosers`, `#element-ohm-checker`; `tests/diagnosers.test.mjs`.

**Verified (before deploy):** `npm test` 136/136; `validate-data` OK; 12 changed pages rendered in a PHP harness at 360 px without errors, duplicate ids or sideways scroll; all three tools used in Chromium.

**Known issues / TODOs carried forward:**
- Relief valve recovery depends on Google recrawling; owner requests indexing.
- Yearly `npm run fetch:water-map`; monthly `fetch:recalls`; failure database report at 100; NY/RI HEEHR 403; rebate review 2027-02-20; electric tankless UEF recheck; solar NREL 2012 cost; IRC P2903.4 (403).

- 2026-11-13 — Phase 8 done — cost index by state (51 rows, chart, CSV, embed code), /data/ with 12 CSV datasets + Dataset schema, /embed-calculators/, nofollow in-frame links, check-embeds script, OUTREACH.md rewritten (draft pages).

---
- 2026-11-14 — Audit fix Phase 1 done — tools: tankless sizing at the 105 °F mix, one input validator, ownership with value left/upkeep/simple payback, serial fixes, repair rules, propane, point of use, heat pump location (style 0.16.0).
- 2026-11-14 — Audit fix Phase 3 done — content and state pages: copy fixes, one rise and one "old" band, all tank sizes priced, state pages unique (Jaccard mean 0.37) with sourced code notes and utility rebates, tankless delay, lifespan sources, methodology TOC, DOE 2029 rule, solar cost page (draft).
- 2026-11-14 — Audit fix Phase 4 done — expansion tank (and tankless, gas vs electric) first input inside 360×640, no empty Advertisement landmark, 56 px header; F-15 is a CDN-edge hop, left as optional owner check (style 0.17.1).
- 2026-11-14 — Audit fix Phase 5 done — stray screenshots removed, XML-RPC pingbacks off, public pages DENY framing (embeds still frameable), HSTS includeSubDomains (style 0.17.2).
- 2026-11-14 — Layout fix done — desktop "On this page" rail (sticky TOC) in the empty right column, wider home page (style 0.18.0).
- 2026-11-14 — Home redesign done — banded home page: start-here paths, icon calculator cards, stat tiles, grouped guides (style 0.19.0).
- 2026-11-20 — New tools done — model number lookup, heat pump water heater rebate finder (HEEHR by state + utilities), water heater quote checker; all draft (style 0.20.0).
- 2026-11-20 — Live fix — 360px first-viewport rule: new tools' field grid stacks to one column under 600px (`.field-grid--stack`), two quick answers shortened (style 0.20.1).
- 2026-11-21 — Go-live — owner OK: model number lookup, heat pump water heater rebates, quote checker flipped to live (style 0.20.2).

- 2026-12-31 — Water heater rental tool done — rent or buy calculator with break-even month and a sourced table of U.S. rental prices; draft (style 0.26.0).
- 2026-12-31 — Go-live — owner OK: water heater rental page flipped to live, linked from the installation cost and New York cost pages (style 0.26.1).

## Template (copy this into "Current State" when you finish a phase)

```
**Last completed phase:** Phase N — <name> (YYYY-MM-DD)
**Next phase to run:** Phase N+1 — <name>

**What exists now:** (paths, one line each; only add what changed or matters)
- ...

**Verified:**
- check/validate-data/build:data/check-links: pass/fail; PR merged + live site checked: yes/no
- Lighthouse mobile (page → P/A/BP/SEO): ...
- Schema validation: 0 errors on <pages>
- Hand-checked calculator cases: <inputs → expected → got> ×3 per tool

**Known issues / TODOs carried forward:**
- ...

**Notes for the next thread:**
- ...
```
- 2026-11-09 — v3: removed plumber reviewer and all referral/lead-gen; trust model = transparent methodology + manufacturer cross-check tables.
- 2026-11-13 — Domain finalised: hotwatermath.com, brand "Hot Water Math". Owner decision: follow our own strategy; do not model pages on waterheatercalc.com.
- 2026-11-12 — v4 (plan review): stack rewritten for custom WordPress theme on Hostinger; lifespan article split from age calculator; per-brand decoder pages (Phase 2b); embed link rules; AdSense compliance (ads.txt, consent, rel=sponsored); schema expectations corrected; safety pages moved to Phase 6d; Bing/IndexNow added; traffic targets lowered.
- 2026-11-13 — Owner decisions: founder LinkedIn added for E-E-A-T; Claude runs the per-page quality gate and source verification; owner handles outreach and post-launch plumber fact-check.
- 2026-11-13 — Owner instruction: one phase per new thread, PR auto-merged when the phase checklist passes, HANDOFF note for the next phase (CLAUDE.md §9, phase map in PHASES.md).
- 2026-11-12 — Phase 0 done — custom WordPress theme foundation: registry-driven pages, SEO/schema output, clean-up, utility pages, brand assets, check script.
- 2026-11-13 — Go-live — owner OK: 10 state cost pages (Phase 6c) and 4 troubleshooting pages (Phase 6b batch 2) flipped to live.
- 2026-11-13 — Phase 6d batch 1 pages live — owner OK; temperature setting, relief valve leaking, element replacement flipped live.
- 2026-11-14 — GTM added — Google Tag Manager GTM-5K9PR6XR (deferred, consent defaults first, noscript iframe, no GTM on embeds); privacy policy and CLAUDE.md §2/§10 updated.
- 2026-11-21 — GSC-driven content fixes — first GSC audit (report in project files gsc-audit/2026-11-21); max temperature H2 + FAQ (safety.temp.aosVeryHotF, A. O. Smith manual re-checked 2026-11-21), relief valve, tankless wiring and anode FAQs, FHR definition H2, links to quote checker, rebate finder and model lookup (style 0.20.3).
- 2026-11-21 — New tools done — recall lookup (24 CPSC recalls) + recall alerts, maintenance schedule + Heater Health Reminder, failure database form; own email lists over Hostinger SMTP; all draft (style 0.21.0).
- 2026-11-21 — Go-live — owner OK: recall lookup and maintenance schedule live; failure database live with the new `noindex` flag; SMTP tested (style 0.21.1).
- 2026-12-05 — GSC striking-distance push — owner OK on GSC audit #2 §8B: intent fixes from each page's GSC queries (tank electric amps/breaker table on the tankless electrical page from IRC E3702.10 + element ratings; "age by serial" tables on A. O. Smith, State, Bradford White; State Select/Premier/ProLine note; tankless repair section; FHR, GPM, 40-gallon expansion and Charlotte-type city FAQs; chart H2 wording), state cost pages now show 8 metro areas (fetch:metros PER_STATE 8) with the top cities in the H2, links from relief valve and temperature pages to the near-ranking pages, "Start here" size/tankless/age cards on home and /calculators/ (style 0.22.0). No new URLs, no title/meta changes.
- 2026-12-05 — Label photo reader — in-browser OCR (self-hosted Tesseract.js 7) on the age calculator, brand age pages and model lookup: reads brand/model/serial, confusable-character fixes checked against the date code, visitor confirms, then fills the tool; recall link prefilled (style 0.23.0). No new URL.
- 2026-12-05 — Label reader follow-up — control left out of /embed/* and reader wiring moved out of ui.js, so the age embeds stay under the 36 KB budget (style 0.23.1).
- 2026-12-05 — ZIP water map — /water-hardness-by-zip-code/ (draft): USGS hardness (312,636 samples) + NOAA county water temperature by ZIP, state map, city table, county/state CSVs; ZIP field in tankless calculator and maintenance schedule (style 0.24.0).
- 2026-12-05 — ZIP water map live fix — shorter subtitle and quick answer so the ZIP field sits inside the 360×640 first viewport; county FIPS and ZIP keep leading zeros in the CSVs (style 0.24.1).
- 2026-12-05 — Embed budget — check-embeds limit 36 → 48 KB gzip (several embeds were already over 36 KB; DECISIONS row) (style 0.24.2).
- 2026-12-06 — Embed budget fix — serve comment-free JS copies (`npm run build:js` → `assets/jsmin/`, formulas.js 19.1 → 8.7 KB gzip); every embed under 36 KB again; check-embeds limit back from 48 to 36 KB (style 0.24.3).
- 2026-12-06 — ZIP water map live — owner OK; /water-hardness-by-zip-code/ flipped to live, maintenance schedule now links to it from the ZIP result (style 0.24.4).
- 2026-12-22 — GSC audit #4 site work — relief valve leak diagnoser, reset trip checker, element ohm checker (on existing pages), age-by-serial tables and sibling links on brand age pages (style 0.25.0).
- 2026-12-22 — Audit cross-check fixes — California prices include required code items, tankless electric mode and low-setting fixes, cash-first ownership headline, exact FHR and UEF digits, home card groups (style 0.25.1).
- 2026-12-22 — Phase 2 post-fix audit fixes — recall serial status (in/out/short/unknown), month-level maintenance dates, ownership wording by cash and value left, two input notes, stale dateModified corrected (style 0.25.2).
- 2026-12-22 — Live fix — maintenance schedule rejected valid dates for a few minutes after 0.25.2: form month selects are text, so `y * 12 + m` joined them. Fixed, tests now pass months as text (style 0.25.3).
- 2026-12-29 — Year wording check for 2027 (style 0.25.4) — gas vs electric source line said "EIA, 2026 data" (fetch year); now prints the data year (2025). Tax credit sentences on the HPWH cost, rebates and solar pages no longer name 2026 as "the install year". Footer © year is already gmdate('Y'). Data/report years (2025 EIA, 2026 cost index, dated sources, "as of" age examples) stay as they are. GSC (90 days) and Google Trends: almost no year-tagged searches; "water heater cost 2026" searches started in late Dec 2025 and peaked Jan–Mar, so forward-looking "in 2026?" questions roll to 2027 on 2027-01-01 after re-checking the IRS 25C/25D pages and HEEHR status (scheduled follow-up in the same thread). The cost index stays "2026" until its data is rebuilt.
- 2027-01-01 — Year rollover — tax credit and rebate questions moved to 2027 after re-reading the IRS pages; rebate finder data rechecked and corrected (6 state statuses, 2 utility amounts, electric-only rule) (style 0.26.2).
