# Verification record

Implementation dates: September 19–21, 2026. Deployed September 21, 2026.

## Selected Works: figure labels and the films — November 28

- 02's 25k/sec figure is labelled "peak token issuance in production", and its coverage figure "unit test coverage, up from about 60%". The foundations paragraph now names the enhanced functional test suite in Pytest with robust coverage.
- 06 seanmh.com adds three figures (10 worlds at one address, 5 short films made in code, 1 Cloudflare Worker routing them) and a paragraph on Films, the newest world, with the five released films. Counts come from the version map in `AGENTS.md` and the Films wiki page on `main`. A second link, "Watch the films", goes to `https://www.seanmh.com/films/`, matching the room film previews. Links are now listed per exhibit instead of special-cased by position.
- Astro check reports zero errors and warnings. All 20 unit tests pass. Production build passes. Chromium and WebKit at 320, 375, 768, and 1440px with every disclosure open: no automated WCAG A/AA violations in `#works`, no page-width overflow, no page errors. With JavaScript disabled all six exhibits render. Screenshots were visually reviewed.

## Selected Works: reframed pieces and new order — November 28

- 01 API Gateway Platform now describes maintaining the gateway itself, from authentication to rate limiting to client management. Its figures (40B+ requests a day, 100k+ clients, 99.99% uptime) and the 200TB+ and 200k requests-a-second figures in its detail come from a-scroll's `src/content/about.ts`. The edge deployment is kept as one sentence.
- 02 Authorization Server is retitled "The keystone, strengthening its foundations." Its figures (2B+ tokens a day, 25k/sec peak) come from the same a-scroll content, alongside 90%+ coverage. The detail now separates foundation work from feature work adding new OAuth specifications; no specific specification is named.
- 03 Consent UI adds "4 experiences in one" (what a customer sees depends on what they share, such as credit card transactions or rewards) and a sentence on accepting innersource contributions from teams across the enterprise.
- Hack Days moved from 05 to 04 and Partner Conversion ETL from 04 to 05.
- Piece titles now use balanced wrapping, and below 760px their size is `min(58px, 15vw)`, so the longer 02 title breaks over two lines at 320px instead of three.
- Astro check reports zero errors and warnings. All 20 unit tests pass. Production build passes. Chromium and WebKit at 320, 375, 768, and 1440px with every disclosure open: no automated WCAG A/AA violations in `#works`, no page-width overflow, no page errors. With JavaScript disabled all six exhibits render. Screenshots were visually reviewed.

## Selected Works: Hack Days — November 28

- Added a sixth exhibit, API Gateway Platform Hack Days 2026 (05 / Community), placed before seanmh.com so the portfolio still closes the room. Its original drawing is twelve catenary arches facing one courtyard, four filled for the prize-winning teams. Details come from Sean's 2026 performance notes; internal event and tool names were left out. The intro now reads "Six pieces of a continuing practice."
- Confirmed `tmp-eagle-scout-ramp.jpeg` is no longer in the worktree and was never committed. Its `.gitignore` entry was removed by Sean.
- Astro check reports zero errors and warnings. All 20 unit tests pass. Production build passes. Chromium and WebKit at 320, 375, 768, and 1440px with every disclosure open: no automated WCAG A/AA violations in `#works`, no page-width overflow, no page errors. With JavaScript disabled all six exhibits and fourteen figures render. Screenshots were visually reviewed.

## Selected Works: Authorization Server and measured outcomes — November 28

- Added a fifth exhibit, the Authorization Server (02 / Identity), with an original keystone-arch drawing built from the existing catenary helper. Renumbered the following exhibits and changed the intro to "Five pieces of a continuing practice."
- Added two or three figures above the disclosure on four exhibits and extended the disclosure text for the API Gateway Platform and Consent UI. Gateway, Authorization Server, and Consent UI details come from Sean's 2026 performance notes; Partner Conversion ETL figures come from the shared résumé content. Internal system names, vulnerability counts, and colleague details were left out, matching the level of detail already public in `src/content/experience.ts`.
- The new exhibit links to Capital One through the existing `api-gateway-platform` project entry; the shared `projects.ts` was not changed.
- Astro check reports zero errors and warnings (one existing hint). All 20 unit tests pass. Production build passes.
- Chromium and WebKit at 320, 375, 768, and 1440px with every disclosure open: no automated WCAG A/AA violations in `#works`, no page-width overflow, no page errors. With JavaScript disabled all five exhibits, eleven figures, and the keystone drawing render. Screenshots at 320, 375, 768, 1000, and 1440px were visually reviewed.
- Lighthouse was not remeasured. No commit or deployment was performed.

## Art close-ups and larger frames — November 28

- Hung the seven supplied close-ups (`incoming/paint-1.jpeg` to `paint-7.jpeg`) in the seven courtyard frames, in filename order, with descriptive alt text. No titles were supplied, so filled frames are captioned `CLOSE-UP 01` to `07`. The intro line "Artwork is on its way." became "Each frame holds a close-up of one canvas."
- `scripts/prepare-artwork.mjs` writes `src/assets/images/artwork/01.webp` to `07.webp`: 1600px maximum long edge, WebP quality 88, no EXIF/GPS/XMP/IPTC metadata. All originals are 3:4 portraits. Frames 1 and 3 show the whole photograph; frames 2, 6, and 7 hold a 1.6:1 band and frames 4 and 5 a square, cropped in the script. Frame 5's square is centred on the line between the dark and grey halves of the canvas. Source size went from 199.20MB to 2.06MB. Originals stay in the ignored `incoming/` folder.
- Enlarged the five smaller frames. Measured at 1440px: frame 2 from 338×190 to 387×248, frames 4 and 5 from 162 to 190 square, frames 6 and 7 from 297×168 to 330×213. The landscape frames changed proportion from 1.85:1 to 1.6:1 at Sean's request, to be taller. Frames 1 and 3 are unchanged at 297×390. Wall rows grew to make room. On phones the frames already fill their columns; only frame 4 grew, from 111 to 149 square at 375px.
- Astro check reports zero errors and warnings (one existing hint in `scripts/films-review.mjs`). All 20 unit tests pass, including seven new artwork format/dimension/metadata checks. Production build passes.
- `scripts/photos-review.mjs` now also requires seven loaded art images and no placeholders. Chromium and WebKit pass at 360, 768, and 1440px: all 11 photographs load undistorted, no frames overlap, no page-width overflow, no page errors, and no automated WCAG A/AA violations in the two sections. Its aspect check now compares the sub-pixel box with the source dimensions, because the integer comparison misreported small landscape frames by up to 0.03 with no real distortion. Screenshots at 375, 768, 1000, and 1440px were visually reviewed.
- Lighthouse was not remeasured. No commit or deployment was performed.

## Production release — September 21

- Verified `https://seanmh-gaudi.pages.dev` returns 200 before updating the edge route.
- Deployed Worker version `035922bc-9196-4180-ae65-3c9e0c9ec1db` with Wrangler. `https://seanmh.com/?v=h-gaudi&seed=42` returns 200, reports `X-Portfolio-Version: h-gaudi`, and sets the `pv=h-gaudi` preference cookie.
- Verified an anonymous request to `https://seanmh.com/` still reports `X-Portfolio-Version: a-scroll`.
- Casa Higgins remains absent from the shared switcher and is discovered through the Nexus.

## Nexus return and discovery posture — September 21

- Replaced the ambiguous upper-right edition mark with an explicit “Nexus” return control. It remains visible on phone layouts, sharing the first masthead row with the wordmark while collection navigation occupies the second.
- Removed Casa Higgins from every shared version-switcher copy. H remains directly routable for Nexus entry, permalinks, and local testing, but its public discovery point is the Nexus portal.
- The final checkpoint verification and publication record is below.

## Ramp alignment and platform openings — September 21

- Applied Sean's geometry clarification: the ramp and square landing share their right edge when facing uphill, with the additional platform width extending left. Shifted the landing's deck, seams, edge face, wheels, and shadow together.
- Removed the left platform railing and its extra entrance-corner post. Only the far and right platform edges have railings; the entrance remains open. The right-hand rail uses the existing shared ramp post.
- All thirteen unit tests pass, including new checks for the shared right edge, square proportions, and the two exact platform railing locations. Astro check reports zero errors, warnings, or hints; production build passes with the existing optional Three.js chunk-size advisory.
- Chromium and WebKit checks pass at 360, 540, 768, and 1440px with no page errors or automated WCAG A/AA violations. Desktop and phone screenshots were visually reviewed. Browser launch required the approved outside-sandbox retry. Report: `artifacts/service-verification.json`.
- The supplied photo is unchanged. No commit or deployment was performed.

## Collection navigation and reference-informed ramp — September 21

- Changed Growth's progression captions to “The freshman piece,” “The sophomore piece,” “The junior piece,” and “The senior piece.”
- Header navigation now links Work, Craft, Art, and Service to their respective sections. Phone layouts place all four links in a second row beneath the wordmark.
- Inspected the supplied `tmp-eagle-scout-ramp.jpeg` and replaced the generic ramp illustration with an original axonometric SVG: long metal deck, traction strips, timber posts, dark handrails, a wheeled base, and a large square upper platform. The illustration is labelled not to scale; no dimensions or compliance claims were inferred. The photograph remains an untouched, unpublished reference.
- Astro check and production build pass. All eleven unit tests pass, including semantic ramp parts, deterministic output, and projected drawing bounds. The existing optional Three.js chunk-size advisory remains.
- Chromium and WebKit pass caption, navigation target, masthead fit, drawing content, and page-width checks at 360, 540, 768, and 1440px. Whole-page automated WCAG A/AA checks report no violations, and neither browser reports page errors. Desktop and phone drawings and phone navigation were visually reviewed. Report: `artifacts/service-verification.json`.
- No commit or deployment was performed. Earlier Lighthouse scores below were not remeasured for this update.

## Canvas frames and woodworking photographs — September 21

- Replaced the seven ornamental picture frames and wide mats with simple rectangular canvas floater borders. Sunny and the room's arrangement remain intact.
- Added the four supplied woodworking photographs in filename order: Side table, Shoe rack, Desk, Coffee table. Full image proportions are retained, including landscape compositions; descriptive alt text accompanies each photograph.
- Preserved camera originals in `incoming/` and added `/incoming/` to `.gitignore`. Verified all four originals are ignored. Processed WebP sources live in `src/assets/images/woodworking/`: 1600px maximum long edge, oriented pixels, no EXIF/GPS/XMP/IPTC metadata. Total source size reduced from 13.23MB to 1.89MB (86%).
- Astro produces responsive AVIF (quality 55) and WebP (quality 80) versions at 240, 400, 640, and 960px. Images are lazy-loaded with intrinsic dimensions. The originals are not copied into the build.
- Typecheck and production build pass; ten unit tests pass, including four photo format/dimension/privacy checks. The existing optional Three.js chunk-size advisory remains.
- Chromium and WebKit both pass photo loading, ordering, alt text, full-aspect display, seven-frame spacing, and page-width overflow checks at 360, 768, and 1440px. The two changed sections have no automated WCAG A/AA violations or page errors. Screenshots were visually reviewed. Report: `artifacts/photos-verification.json`.
- The preview had stopped during the pause; it was restarted before the final browser run. No production deployment or commit was performed. Earlier Lighthouse scores below predate these photographs and were not remeasured for this update.

## Collection revision — September 20

- Refocused H on software, four ordered woodworking projects, seven art frames around Sunny, and a dedicated Eagle Scout wheelchair-ramp project. Removed the rendered career/education timeline and repeated biography. Photo placeholders remain clearly labelled; titles, materials, dates, and project photographs have not been invented.
- Added five native-scroll carousel studies, each with a working range input: catenary, branching, ruled surface, graded lightwell, and trencadís. Individual drawings and phone/tablet/desktop compositions were visually reviewed.
- Expanded the ceramic generator to six patterns, six glaze palettes, and three shapes. Six unit tests pass, including all 108 deterministic combinations, legacy seed-only URLs, validated options, and both control limits of all five studies.
- Final Astro check: 27 files, zero errors/warnings/hints. Production build passes; the existing optional Three.js chunk-size advisory remains.
- Chromium and WebKit both pass all five keyboard-controlled studies, carousel Home/Arrow navigation without vertical displacement, collection counts, mosaic choice/seed reload, PNG export with choice-specific filenames, no-JS, reduced-motion, unavailable-WebGL, and touch GPU-deferral checks. Clipboard sharing verified in Chromium. No page errors or WCAG A/AA automated violations in either engine.
- No page-width overflow at 360, 720, 768, or 1920px. A separate geometry check confirms the seven frames do not overlap at 360, 768, or 1440px; native horizontal carousel scrolling works with JavaScript disabled.
- The first automated study checks sampled before animation-frame updates on this host. Replaced fixed 50ms sleeps with assertions polling actual drawing changes. Standalone event diagnostics confirmed each control updated correctly. Whole-section screenshot capture could disturb the horizontal scroll position; individual-study screenshots now capture the intended study directly.
- Lighthouse caught a best-practice ARIA role mismatch (`article` overridden to `group`) beyond the WCAG-tagged scan. Changed slide wrappers to correctly named `div` groups and reran the audit.
- Final Lighthouse 12.8.2, production preview, simulated mobile: **Performance 97 / Accessibility 100 / Best practices 100 / SEO 100**. FCP 2.1s; LCP 2.1s; total blocking time 0ms; CLS 0.025; speed index 2.1s. Local lab result, not field data. Raw report: `artifacts/lighthouse-revision.json`.
- Updated the social image, seven-room walkthrough, design notes, photograph-entry guide, and local wiki. New photo content lives in `src/content/making.ts`. No deployment or commit was performed.

## First-edition baseline

- Initial H typecheck and production build passed with zero type errors or warnings.
- Three geometry/seed/URL unit tests passed.
- Main Worker suite: 30 tests passed, including H selection, seed preservation, cookie-based assets, and switching back.
- Shared-file checker passed across six presentation branches.
- Initial Chromium review: no page errors or WCAG A/AA axe violations; no horizontal overflow at 360, 768, or 1920px; chain keyboard input changed the curve; a generated seed reproduced after reload; PNG download completed; no-JS and WebGL-unavailable content remained usable; reduced motion hid the light canvas.

## Visual revision log

- Corrected the grain filter so noise is clipped to stone instead of forming a visible rectangle around the portal.
- Reduced page grain strength, added bench grain and architectural linework, and gave Sunny a restrained tail movement.
- Turned the straight margin inlay into a continuous path with arch-shaped joints at chapter thresholds.
- Added the actual italic font face rather than relying on synthetic italics.
- Updated compatible inherited dependencies and pinned a supported Node 22 maintenance release for H.

## First-edition build and performance

- All nine affected presentation worktrees passed their typechecks and production builds. Nexus retains three pre-existing informational hints. Several Three.js builds, including H's optional desktop lightwell, report the standard large-chunk warning.
- Final H check: zero errors, warnings, or hints. Production dependency audit: zero vulnerabilities (`npm audit --omit=dev`, September 20).
- Lighthouse 12.8.2, local production preview, default simulated mobile throttling, Chrome headless on macOS: **Performance 96 / Accessibility 100 / Best practices 100 / SEO 100**. FCP 2.0s; LCP 2.0s; total blocking time 0ms; CLS 0.025; speed index 3.8s. These are lab measurements, not production field data.
- The initial mobile audit measured 10.2s blocking time during optional GPU startup. Limiting WebGL to desktop hover/fine-pointer capability and retaining a CSS light drift on touch/small screens removed the measured blocking. No audit or user-agent detection is used.
- Mosaic geometry coordinates were rounded to subpixel precision, reducing static HTML from roughly 439KB to 337KB before compression without changing the visible composition.
- Artifact URLs now explicitly select H, so recipients without a preference cookie receive the correct edition.

## Browser evidence and limitations

Chromium and WebKit passed automated accessibility, keyboard chain input, seed reload, PNG export, no-JS, reduced-motion, and unavailable-WebGL checks. Final output includes phone, tablet, desktop, and 720px reflow screenshots; 720px represents the layout space of a 1440px viewport at 200% browser zoom, not a claim of physical-device zoom testing. The follow-up suite also verifies touch input never downloads the optional GPU bundle.

Firefox 155 / Playwright build 1543 could not launch on this host: it exits with “Could not find profile folder” before any page loads. Three launch strategies were tried: default temporary profile, `/private/tmp`, and an explicitly created workspace profile. Firefox compatibility is **unverified**, not failed or passed. The harness supports rerunning it on a working host and records engine launch failures separately.

Real iOS/Android hardware, production edge delivery, field Core Web Vitals, and an assistive-technology user review have not been performed. Automated accessibility checks do not substitute for that review.

## Deliverables and visual decisions

- `artifacts/studies/`: nine screenshots comparing daylight, axial, and nocturne treatments for the entrance, work gallery, and courtyard. Daylight selected for silhouette, readable hierarchy, and stronger room-to-room contrast.
- `artifacts/`: per-engine screenshots, exported mosaic PNGs, raw JSON verification reports, the mobile Lighthouse report, and `walkthrough.webm`.
- `public/gaudi-social.png`: generated from the actual architectural entrance, 1200×630.
- Existing Scroll presentation code was removed only from H; it remains recoverable in the parent branch. Existing unrelated files, including `.inspiration` and the US atlas plan on main, were preserved.

No commit, push, Pages provisioning, Worker deployment, or production publication has been performed. Wiki edits are in the local wiki checkout. Release order is documented in the wiki; the current default remains Scroll.

## Film previews — November 16, 2026

- Added grain, gesso, and ramp MP4 loops and posters from the films worktree, with full-film links in Growth, Courtyard, and Eagle.
- Node 22.23.2; Astro check, all unit tests, and build pass.
- `scripts/films-review.mjs`: Chromium passes playback and links at 375, 768, and 1440px, manual pause, reduced motion, no-JS controls/links, and overflow checks. No page errors or automated WCAG A/AA violations. Browser launch required sandbox escalation; the initial axe harness context was corrected before the passing run.
- Preview screenshots saved under `artifacts/film-*.png`; representative phone, tablet, and desktop compositions visually reviewed. Production film destinations and real mobile hardware were not tested. No commit or deployment performed.

## November 16, 2026 — compact films and loading

- Node 22.23.2; Astro check: no errors/warnings (one existing browser-script typing hint); all 13 tests pass; production build passes. Optional Three.js chunk still triggers the size advisory.
- Film media reduced from approximately 4.6 MB to 460 KB across three loops and posters. Photos retain responsive formats and lazy loading; videos retain preload none and viewport playback. Data saver suppresses autoplay; optional lightwell starts at idle.
- Chrome film review: 375/768/1440 widths, playback, manual pause, reduced motion, no-JS, links, overflow, axe, and page errors pass. Screenshots inspected at all three sizes.
- Full Chrome visual QA: all five studies, keyboard carousel, reproducible mosaic and export, no-JS, reduced motion, touch fallback, responsive overflow pass; zero page errors and axe violations.
- Local mobile Lighthouse: performance 95, LCP 2.6s, CLS 0.024. Lab measurement, not deployed field data; no before/after timing claim.

## November 16, 2026 — larger film previews

- Increased desktop/tablet video width from 240px to 360px (203px tall). At 600px and below, videos fill the available width with captions underneath; measured 323×182px at a 375px viewport, previously 160×90px. Native controls and playback behavior remain available.
- Node 22.23.2; Astro check passes with the existing film-review typing hint; all 13 tests and production build pass. Existing optional Three.js chunk-size advisory remains.
- Chrome film review passes at 375/768/1440px: all three loops play, full-film links work, manual pause, reduced motion, no-JS controls, and overflow checks pass; zero page errors or automated WCAG A/AA violations. Phone, tablet, and desktop screenshots visually reviewed.
- WebKit sizing and hover screenshots pass for all three films at 375×812, 768×1024, and 1440×900, with no horizontal overflow or page errors. Representative WebKit screenshot visually reviewed. This is engine testing, not a direct Safari UI test.
- Browser launches initially failed inside the sandbox; Chrome and WebKit passed after escalation. Firefox still cannot launch outside the sandbox: “Could not find profile folder.” Firefox overlays remain unverified. Screenshots: `artifacts/film-*.png` and `artifacts/film-enlarged-webkit-*.png`. No commit or deployment performed.

## November 16, 2026 — square film frames

- Confirmed all three MP4 loops are 480×480 with ffprobe. Replaced the 16:9 player frame with a square frame and explicit intrinsic dimensions, removing the empty side bands without cropping. The visible film now fills 360×360px on desktop/tablet and 323×323px at the checked phone width.
- Node 22.23.2; Astro check, all 13 tests, and production build pass. Existing browser-review typing hint and optional Three.js chunk advisory remain.
- Chrome film review passes playback, links, manual pause, reduced motion, no-JS, overflow, axe, and page-error checks at 375/768/1440px. Inspected phone, tablet, and desktop screenshots: square films fill the frames, captions fit, and no side bands remain. Safari and Firefox UI were not rechecked in this pass. No commit or deployment performed.
