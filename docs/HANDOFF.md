# HANDOFF.md — State of the project between threads

> Every thread reads this second (after `CLAUDE.md`). Every thread **overwrites "Current State"** and **appends one line to "Log"** before finishing. Keep it short and factual. This file is the memory between phases.

## Current State

**Last completed work (2026-12-05):** label photo reader (owner-approved idea #1), style 0.23.1. No new URL. "Read the label from a photo" on the age calculator, the 7 brand age pages and the model number lookup: in-browser OCR (self-hosted Tesseract.js 7), finds brand, model, serial (+ size, input, watts, volts, fuel, printed manufacture date), fixes look-alike characters only when that makes the code fit the brand's date code / model rule, shows everything for the visitor to confirm, then fills the tool. Links to the recall lookup (brand/model/serial prefilled) and the sister tool.
**Next phase to run:** Phase 7 (from `docs/PHASES.md`), once Search Console has about 4 weeks of data. A parallel thread is building the ZIP water map.

**What exists now (new or changed):**
- `assets/js/label-reader.js` (parser + engine + UI); `assets/vendor/tesseract-7.0.0/` (engine, 2 cores, English model, licenses, README).
- `parts/label-photo.php`; `parts/age-inputs.php` (`photo` arg); `data/label-reader.json`.
- `age.js`, `model-lookup.js` (one-line import of label-reader.js when the control exists; old TextDetector code removed); `templates/embed.php` hides the control in embeds; `inc/helpers.php` import map (+label-reader); `assets/css/global.css` (`.label-reader`).
- Content: age calculator H2 "Can you read a water heater label from a photo?", model lookup paragraph, `/methodology/#label-photo-reader`, privacy policy paragraph; dateModified 2026-12-05 on those 4.
- `tests/label-reader.test.mjs`; DECISIONS row.

**Verified (before deploy):** `npm test` 117/117; `validate-data` 97 files OK; `php -l` clean. Playwright on a local render with the real engine: 9 synthetic plates (clean, glare, blur, tilt 9°, sideways, silver JPEG, small print, very blurred): brand + decodable serial on 8 of 9 (very blurred + skewed one gave brand only, and says so); 360 px: no sideways scroll, button 44 px, first input position unchanged. A real whole-heater photo (Wikimedia Commons) was too small to read, so the UI asks for a close-up.

**Known issues / TODOs carried forward:**
- OCR accuracy on real phone photos is untested beyond synthetic plates; ask the owner for 2–3 close-up photos of real plates to tune (`data/label-reader.json` brand names, `label-reader.js` passes).
- `npm run check-embeds` (live, 2026-12-05) already failed the 36 KB budget on embeds this work did not touch (tankless size 37.9, cost 38.0, tankless vs tank 39.8, gas vs electric 38.9, repair 36.2, rebates 37.7, quote checker 39.7, recall 44.2): the budget needs its own fix (trim formulas.js per tool, or raise the limit with an owner OK).
- Earlier items still open: failure database report at 100 submissions; monthly `npm run fetch:recalls`; NY/RI HEEHR 403; rebate data review 2027-02-20; electric tankless UEF recheck vs CCMS; solar NREL 2012 cost; IRC P2903.4 (403).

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
