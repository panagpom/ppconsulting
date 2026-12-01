# Light & personal — exploratory homepage mockup

Date: 2026-11-17. Status: throwaway visual study, pending user feedback. No production implementation or formal design approval is implied.

## Intent

Translate the current dark advisory site into a welcoming light experience for small and medium businesses. Prioritize ESPA/investment support, then accounting. Preserve the personal tone, editorial spacing, two principal services, method, articles, FAQ, and contact journey.

Reference: https://aegeanconsulting.gr/ and the user's two screenshots. Adapt its large service titles with photography, offset action squares, and wide separating band. Do not reuse its logo, images, copy, credentials, awards, or business statistics.

## Approaches for discussion

1. Minimal light conversion: retain the current serif headings and composition; change palette, overlays, and navigation. Closest to the existing visual identity, but retains a more formal character.
2. Light & personal (recommended and visualized): white and pale blue/green surfaces, navy text, restrained teal actions, simpler headings, two photo-led service areas, and a spacious relationship band. A stronger layout change that makes both offerings immediately understandable.

These are proposals. The user has not selected or approved a final implementation approach.

## Mockup decisions

- Fixed white header, visible navigation at 1024px and above, native modal navigation below it. Desktop threshold is provisional; final EN/EL navigation must fit actual content and text scaling.
- Prioritize ESPA first. Short labels, two main service destinations, one primary contact action. Header social links move out of the primary reading path in this concept.
- Local Lato with Greek support; navy #17384b, teal #087f87, white and pale surfaces. No decorative charts, animated counters, or dense card grids.
- Preserve the reference's wide visual band but use service/relationship statements until verified business metrics are supplied.
- Existing local imagery is illustrative. It has dark pixels baked in and needs bright, authentic team/business photography for the final result. Repeated photos are acceptable only for this visual study.
- Homepage shown in Greek. Existing English content, newsletter, accessibility preferences, contact forms and CMS remain product requirements for implementation. They are not reproduced in this layout-only prototype.
- Prototype links navigate within the mockup. The contact action explains the existing form handoff; no data is collected. Article copy is explicitly illustrative. No fabricated contact details, achievements, or programme availability claims.

## Production boundaries discovered

Current canonical owners: advisory theme JSON, project design options, Page section appearance/copy, Settings navigation. Some Page sections explicitly set dark backgrounds, so changing the global palette alone is insufficient. The current navigation script hides the fallback link row unconditionally when the modal is enhanced; responsive desktop navigation requires changes to both the shared header and controller.

Implement only after mockup feedback, an approved design, and a Superpowers implementation plan. Preserve saved IDs, EN/EL structure, rich text, native CMS contracts, public accessibility preferences, and the existing form/newsletter flows. New runtime files must enter the release inventory. This folder is nonruntime design evidence.

## Preview

Served by the Superpowers visual companion from a temporary ignored `.superpowers/brainstorm/SESSION/content` directory. Copy index.html and the concept files there, plus the existing local photo/font assets under their mockup names. Assets use `/files/` companion routes. The session URL includes an access key and is printed by the companion launcher.

No production source, canonical content, or generated output changed. The only repository housekeeping change is ignoring `.superpowers/` session state.

## Revision 02 — stronger section composition

User feedback: the first study is better but too conventional; seek distinctive, professionally composed sections closer to the reference. Revision 02 is `index-v2.html` with `direction-v2.css`, layered over the original prototype stylesheet. The first study remains available in source.

The new direction uses an oversized typographic opening, full-width pale service stage with staggered photographs and overlapping titles, a quiet grid and large background word, a photographic relationship band, numbered service rows, ascending process steps echoing the logo, asymmetric article layouts, and a large typographic contact section. Serif emphasis is limited to a few conversational words. The header remains white and fixed with desktop links and a mobile dialog.

Browser evidence: at 1280px, navigation is expanded, all images loaded, header top remains zero after scrolling, and the document has no horizontal overflow. At 390px and 320px the layout fits, mobile navigation opens, Escape closes it, and focus returns to its opener. Saved visual evidence: `v2-services.jpg`, `v2-panorama.jpg`, and `v2-mobile.jpg`. These are prototype checks, not production qualification.

The user has not yet approved this second direction. Production source remains unchanged. Authentic team/local-business photography is still needed to replace the repeated illustrative photos.

## Revision 03 — close reference layout

Completed 2026-11-18 after the user rejected revision 02 and explicitly requested the closest possible adaptation of Aegean Consulting. Files: `index-v3.html`, `direction-v3.css`, `new-business.svg`; `v3-main.html` retains the main composition fragment. This remains an exploratory mockup, not a production port.

The two aligned service photographs now form the opening screen. Their titles overlap the photos, with large cyan square plus controls, an oversized background word, a graph/grid backdrop, and a two-level white fixed header. Following sections mirror the reference's order and proportions: company introduction, 360-degree support graphic and service bars, a photographic statistics strip, six compact icon-led service columns, a contact banner, and an article list with image previews. The hero uses a light blue/cyan adaptation of the reference palette. Unverified business statistics are conspicuous empty placeholders; service bars are numbered categories, not proficiency percentages.

### Reference assets — prototype only

Revision 03 hotlinks public sample images/icons from `https://aegeanconsulting.gr/wp-content/uploads/` to make the visual comparison direct. This does not establish production reuse rights. Replace these with owned/licensed equivalents before implementation or publication. Reference images: `2023/06/home-1.jpg`, `home-2.jpg`, `profile-stats-bg.png`, `home-cta-bg-scaled.jpeg`; five Elementor icon thumbnails for accounting, tax, payroll, funding and strategy. Their exact source URLs are in the prototype HTML/CSS. No reference logo, team identity, awards, client counts, contact details or actual article text is reused. The graph, 360-degree graphic and new-business icon are authored SVGs.

### Verification

The 1280px desktop layout renders correctly with all six service icons loaded, expanded navigation and fixed header. At 390px and 320px the page has no horizontal overflow. The mobile menu opens and closes with Escape and restores focus to its opener. Screenshots: `v3-home.jpg`, `v3-services.jpg`. The companion was restarted in session `501-1794953993` on port 4332; its state directory stores the full keyed URL. Product source and canonical content remain untouched.

## Revision 04 — small PPConsulting hero variation

The user accepted revision 03 as a base and requested slight differentiation specifically in `ae-hero-content`. Revision 04 (`index-v4.html`, `hero-v4.html`, `hero-v4.css`) keeps the aligned service photographs and graphic backdrop, replaces the large English watermark with a compact personal introduction, uses shorter service titles with numbered audience labels, and changes the plus controls to smaller directional arrows. A single visible H1 replaces the hidden H1. Sections after the hero are retained exactly, apart from the prototype revision label in the footer.

Browser checks: 1280px desktop shows expanded navigation and one H1. Visual inspection at 390px and an overflow check at 320px passed. Screenshot: `v4-hero.jpg`. Root companion URL now serves revision 04; `/files/light-personal-v3.html` retains the previous base for comparison. All changes remain prototype-only.

## Revision 05 — light growth-chart background

The user supplied a pale growth-chart image and requested a similar hero background with gentle motion. Revision 05 keeps revision 04 content/layout and replaces only the decorative background with authored inline SVG (`hero-chart-v5.html`) and scoped styles (`hero-chart-v5.css`). The old grid, multiple filled areas and watermark are removed. A single blue-to-cyan line, transparent area fill, soft node halos, faint vertical guides and white light spots echo the reference.

The line draws in 2.8 seconds, the area fades in, and soft glows finish after 4.2 seconds. All animations run once; no ongoing distraction or pause control is needed. `prefers-reduced-motion: reduce` disables all background animations and renders the completed chart immediately. No chart data or performance claim is implied; the entire SVG wrapper is decorative and hidden from assistive technology. No external image was generated or copied for this background.

Browser checks: computed animations confirm single iterations and 2.8/4.2-second durations. Desktop at 1280px and mobile at 390px visually inspected; no horizontal overflow at 1280px, 390px or 320px. Screenshot: `v5-hero.jpg`. Reduced-motion CSS is present; OS-level preference switching was not exercised in the browser. Root companion URL now serves revision 05; prior versions remain in the prototype folder. Production source remains unchanged.

## Revision 06 — hero text legibility

The user reported crowded/overlapping hero text. Inspection confirmed 1.1 line-height, tight negative tracking and a negative 8px gap between service titles and photographs. `hero-type-v6.css` increases title line-height to 1.3 (intro heading 1.35), relaxes tracking, uses slightly smaller responsive titles, and replaces negative photo margins with 20px desktop / 18px mobile clearance. Subtle white fading backgrounds keep the graph line from crossing readable text; body copy and captions have stronger colour and comfortable line-height.

Browser verification: title/photo gaps are 20px at desktop and tablet widths, 18px at 320px. At 320px, 29px title text uses 37.7px line-height and the document does not overflow. Desktop 1280px and mobile 390px visually inspected. Screenshot: `v6-hero.jpg`. The current companion serves `index-v6.html`; all changes remain isolated to the mockup.

## Revision 07 — expanded navigation and social icons

The user requested visible navbar menu items and social icons. The mockup now expands navigation at 768px instead of 1024px; widths from 768px through 1199px use a dedicated second navigation row. Wider desktops retain a single main row. A Home link is added alongside Services, People and Articles; the contact action remains in the header actions. Instagram and LinkedIn use the existing site Settings destinations with accessible labels and safe new-tab links. No additional social profiles are invented. Icons sit beside the language selection on desktop and in the utility strip on mobile.

Files: `index-v7.html`, `navbar-v7.css`, `navbar-v7.js`. The mobile dialog resize breakpoint matches the CSS at 768px. Browser verification confirms visible desktop navigation and no overflow at 1280px, 900px and 768px; mobile utility icons and no overflow at 320px; resizing an open mobile dialog to 768px closes it and restores scrolling. Screenshot: `v7-navbar.jpg`. The companion currently serves revision 07 from session `1691-1794986902`. All changes remain prototype-only.

## Revision 08 — business-centred 360-degree support

The user supplied three circular diagram references to replace the existing support bars. Revision 08 combines four service nodes around a central business hub with a segmented navy/teal ring. Authored inline SVG icons represent investment funding, accounting, payroll and advice. Pale dashed connections stay outside the text columns. A light radial background and a short contact link complete the section without introducing extra categories or numerical performance claims.

Files: `index-v8.html`, `support-v8.html`, `support-v8.css`. Other homepage sections retain revision 07. Below 761px the hub precedes four readable icon/text rows; decorative connectors are hidden. Browser inspection covered 1280px and 900px desktop/tablet layouts and 390px and 320px mobile layouts. No document horizontal overflow was observed; service nodes fit their columns at 900px, 390px and 320px. Mobile text spacing was corrected after visual inspection. Screenshot: `v8-support.jpg`. The companion now serves revision 08. Production source and canonical content remain unchanged.

## Revision 09 — remove the duplicate service catalogue

The user approved the 360-degree section and removing the subsequent six-service grid. `index-v9.html` removes that grid, redirects desktop/mobile Services navigation and hero overview links to `#support-360`, and links the four node headings to existing Greek offering routes. `support-v9.css` adds understated underlines, arrows and keyboard focus outlines. Payroll uses accounting-support because the existing accounting offering explicitly includes payroll. Funding uses funding-support and advice uses business-consulting. Local detail links point to the app on port 4330 and require that separate app server; production implementation must use the shared route helpers.

Browser checks confirmed the grid is absent, both navigation links target the hub, four detail links are present, the statistics strip is followed directly by the contact banner, and no horizontal overflow occurs at desktop or 320px. Source checks confirmed all fragment targets exist and all offering slugs match canonical records. `pnpm site:inspect` and `git diff --check` passed. Live detail-page navigation was not confirmed; shell HTTP probes could not reach port 4330. Screenshot: `v9-support.jpg`. The companion serves revision 09; production source remains unchanged.

## Revision 10 — a distinct introduction to the people

The user approved keeping the introduction before the 360-degree section with a clear About role. `index-v10.html`, `about-v10.html` and `about-v10.css` replace the generic service-focused introduction with a full-width pale-blue band, a photograph beside the copy, a Who we are eyebrow, a people-focused heading and one prominent Meet us link. The existing `people` anchor is preserved. The link now targets the canonical Greek About page on local port 4330, instead of the contact section. This remains a prototype route requiring the app server.

The existing local `consultation.webp` is an illustrative placeholder, explicitly labelled in its caption and alternative text; it does not depict the actual PPConsulting team. Replace it with an authentic team/office photograph before production. The text describes the previously agreed personal approach without adding biographies, credentials, locations or numerical claims.

Browser checks: the image loaded, the desktop two-column composition rendered at 1280px, the layout stacked at 390px, and the text/button were visually checked at 320px. No horizontal overflow was observed at any of these widths. Screenshot: `v10-about.jpg`. The companion was restarted on port 4332 in session `959-1795026497` and serves revision 10. The approved 360-degree composition and other homepage sections remain unchanged.

## Revision 11 — clearer homepage sequence

The user requested separating the hero photography from the About photograph and consolidating the closing call to action. `index-v11.html` reorders the existing sections to hero, 360-degree support, About, statistics, articles and contact. The contact banner replaces `ae-final`, which is removed. Retained section markup is byte-identical to revision 10; IDs, anchor destinations and the mockup-only contact notice remain intact.

Source checks confirmed the exact order, one contact section and no duplicate closing. Browser checks at desktop and 390px confirmed the same order without horizontal overflow; the header contact link reaches the closing banner and its button reveals the existing mockup notice. Screenshot: `v11-closing.jpg`. The companion serves revision 11. Production source remains unchanged.

## Standalone HTML for sharing

`share/PPConsulting-mockup.html` packages revision 11 as a single offline file (1,227,612 bytes). `export-standalone.mjs` embeds the stylesheets, menu script, six unique images and two font files. It reads local assets from companion session `959-1795026497`; downloaded reference images are cached under `.superpowers/export-assets`. Run the exporter with Node from this repository to reproduce the file while those assets are available.

The five links to local About/offering pages now open a clearly labelled preview-information dialog. Contact remains a non-submitting mockup action. Anchor navigation and the mobile menu are retained; social destinations remain ordinary external links requiring internet access when followed. The file's CSP blocks network resource loading and form submission. Reference photographs remain illustrative design-review material, subject to the production replacement requirement documented above.

Verification decoded all embedded images, checked WOFF2 signatures, compiled the inline JavaScript for syntax, checked unique IDs and fragment targets, and confirmed no local-server, external image, script or stylesheet dependencies remain. Direct `file:` browser verification was unavailable because the browser tool only permits HTTP(S); the underlying revision 11 layout was previously visually verified. Send the HTML file itself and open the downloaded file in a standard browser rather than relying on an email attachment preview.
