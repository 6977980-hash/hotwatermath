# SERP brief: /water-hardness-by-zip-code/

- **Primary keyword:** water hardness by zip code
- **Secondary (H2s / FAQ here):** water hardness map, how hard is my water, what is considered hard water, groundwater temperature by zip code, how often to flush a water heater with hard water, how hard is too hard for a tankless water heater
- **Not this page:** state-level "groundwater temperature by state" stays on `/tankless-water-heater-size-calculator/`; flushing steps stay on `/how-to-flush-a-water-heater/`; maintenance dates stay on `/water-heater-maintenance-schedule/`.
- **Checked:** 2026-12-05

## Top results (US search, 2026-12-05)

| # | Who | Type | What it has | What it gets wrong or misses |
|---|---|---|---|---|
| 1 | waterhardness.org | Dedicated lookup site | ZIP → utility match, ppm + gpg, source label (utility report / USGS / estimate), browse by state, methodology page | No download; class thresholds not shown on the page; nothing on water heaters or water temperature |
| 2 | Crystal Quest | Softener seller | ZIP lookup, state map, USGS classes, "hardest regions", 2,100-well USGS study | Product pitch ($1,531 softener); no data download; water heaters only mentioned in passing |
| 3 | TapWaterData | Data site | Utility data by ZIP, USGS scale, CSV/JSON download, honest note on the WQA heater study | Utility tap data only (no wells, no source water); no temperature; no maintenance intervals |
| 4 | AquaSure | Softener seller | ZIP → class only | Its own 5-band scale (17/60/120/172), "softener required" pitch, disclaims accuracy, no source |
| 5 | Alert Plumber | Plumber tool | ZIP lookup | Redirected to a new domain; plumber lead site |

Also in the SERP: a utility's own ZIP table (JEA), and spam/clone pages (a "museum" chart page, a `*.pages.dev` clone, a hijacked city domain).

**Content type Google ranks:** lookup tools. A tool page with full content and a data download fits.

**Organic difficulty verdict: medium–hard.** No big publishers, but several dedicated data sites and many softener sellers with ZIP lookups; waterhardness.org and TapWaterData match utility reports, which we do not.

## What they all miss (our additions)
1. **Incoming (mains) water temperature by ZIP**, county-level from NOAA 1991–2020 normals with the DOE EnergyPlus correlation. Nobody in the top 5 has it.
2. **What hardness means for a water heater**: tank flush interval (A. O. Smith hard-water rule), anode interval (GE), tankless descale (Rinnai) and the 200 mg/L maximum in Rinnai's and Rheem's manuals, plus the tankless size for two showers at the county's winter rise.
3. **Measured source water with its evidence**: number of USGS sites and samples, first and last year, groundwater vs surface water, and a stated fallback (state median) when a county has fewer than 3 sites.
4. **Free county CSV (3,143 rows) and state CSV under CC BY 4.0** with a cite box, Dataset schema and a methodology section.
5. **Feeds two existing tools**: the tankless size calculator and the maintenance schedule take a ZIP.

## How we are different from generic calculator clones
Every number shows its basis (county sites, state fallback, or "you"), the classes are quoted from USGS, the tankless limit from two maker manuals, and the method plus cross-checks are on `/methodology/#water-hardness-by-zip-code`. No softener pitch, no lead form.

## Honest weakness
We do not have utility tap-water reports. The page says so in the result, in an H2 ("Why your tap water can differ"), in Limitations, and the "Know your hardness?" box lets the reader enter their Consumer Confidence Report number.

## Quality check (2026-12-05)

| Source | Claim on our page | Confirmed |
|---|---|---|
| Water Quality Portal (waterqualitydata.us), USGS pcode 00900, Station + Result services per state | 312,636 samples, 41,451 sites since 2000; county medians | Downloaded 2026-12-05 by `npm run fetch:water-map` (51 states, all HTTP 200) |
| NOAA NCEI nClimDiv `climdiv-tmpccy-v1.0.0-20261105` + county-readme.txt | County 1991–2020 monthly air normals (3,141 counties) | Downloaded 2026-12-05 |
| Census 2020 ZCTA–county relationship file (www2.census.gov) | 33,642 ZIP areas → county by largest land share | Downloaded 2026-12-05 |
| USGS Water Science School, Hardness of Water | Classes 0–60 / 61–120 / 121–180 / >180 mg/L; scale quote | Opened with WebFetch 2026-12-05 (curl gets 403); quotes in `data/water-hardness.json` |
| NIST SP 811 Appendix B.9 | 1 gr/gal = 17.118 06 mg/L | Opened 2026-12-05, factor quoted |
| Rinnai N Series residential manual 100000467 (media.rinnai.us PDF) | Table 5 "Total Hardness Up to 200 mg/L"; "Hard water must be treated…" | PDF downloaded and read 2026-12-05 |
| Rheem Eagle tankless manual AP22009 Rev 04 (files.rheem.com PDF) | Warranty chart: Total Hardness up to 200 mg/L; outside it may damage the heater | PDF downloaded and read 2026-12-05 |
| A. O. Smith maintenance checklist (hotwater.com) | "Twice a year, if you have hard water" | Re-opened 2026-12-05 |
| GE Appliances anode article | Yearly anode check; softened water wears it faster | Re-opened 2026-12-05 (200) |
| EPA CCR consumer page | Reports sent each year by July 1 | Opened 2026-12-05 |
| Census Vintage 2024 city totals (sub-est2024.csv) | The 10 largest cities | Downloaded 2026-12-05: NY, LA, Chicago, Houston, Phoenix, Philadelphia, San Antonio, San Diego, Dallas, Jacksonville |

Dropped: a Noritz "12 gpg (200 mg/L)" quote, because its legacy manual URL answered 503 and could not be confirmed.

Sanity checks (not compared with utility reports, which we did not open): Maricopa County 218 mg/L, Harris County 139, King County 63, Cook County 270. Manhattan had only one (tidal, brackish) site, which is why canals are excluded and a county needs 3 sites. Interior Alaska boroughs gave sub-freezing water from the correlation and use the state value.
