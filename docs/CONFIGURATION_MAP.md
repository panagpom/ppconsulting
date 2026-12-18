# Prompt-to-configuration map

Run pnpm site:inspect from this app to discover its validated current profile/modules, active theme file, Page/section IDs, enabled states, surfaces, variants and scripts. This command is read-only and does not need generated output. It refuses invalid canonical content instead of guessing or rewriting it. Use current schemas and consumers as the authority; the map below explains ownership, not an additional configuration API.

| Request | Canonical owner | Follow-up |
| --- | --- | --- |
| Business name, contact phone/email, social links | content/settings/site.json: brand/contact/social | Shared public renderers derive links; inspect explicit prose/tel duplicates for everywhere claims. Shared destinations are not translated. |
| Page heading, body, section copy | content/pages/FILE.json: copy.sections and locale translations | Persisted copy is a typed list keyed by stable IDs; preserve original rich ASTs in native forms. |
| Hide, reorder, recolour one section | That Page's shared sections reference by ID: enabled/appearance.surface; reorder the sections array while preserving IDs | Choices are default/muted/accent; inspect actual theme values before interpreting brightness. Do not delete editorial records to hide a section. |
| Global colours and reusable presentation | packages/design-system/themes/THEME.json and semantic consumers | Use active theme source, not generated CSS. A scoped surface choice should precede a broad palette change. |
| Navigation destination/order/label | Settings navigation and localized labels | Select saved Page IDs, not arbitrary URLs. Keep translations, existing labels and shared membership consistent. |
| Service/team/article text | content/offerings, content/people, content/articles | Descriptions use safe inline Markdown; bodies permit supported H2/H3/list/quote rich text. Preserve slugs/relationships/publication. |
| Background/gallery/media | Registered shared section media and localized alt/caption | Original local PNG/JPEG/WebP in apps/site/public/uploads, using existing validators and responsive optimization. Unsupported backgrounds need a typed shared extension. |
| Newsletter modal/footer copy and policy | Settings newsletterPrompt and translations | Inspect project prerequisites first; keep existing modal policy unless requested otherwise. |
| Feature/profile/languages/motion | project.json | Developer-owned structural change; stop owned launcher, configure, verify, restart. |
| Hosted accounts/resources/roles/protection | Strict non-secret production target and separately configured secret bindings | Use `publicNewsletterEnabled` for newsletter signup independent of the contact form. Follow deployment/release/readiness guides; never put tokens in project.json or CMS. |

## Newsletter prerequisites

Signup requires newsletter/nurture profile, modules.newsletterPrompt, a valid project.interests entry selected by newsletterPrompt.interestId, enabled policy and published Privacy routes. Footer modes are off, open-modal and inline. Inline needs localized footerPrompt plus email/submit/consent/privacy/success copy. Modal requirements are separate; adding inline signup does not remove an existing modal. Delay/dismiss/accepted settings remain shared policy. Optional browser preferences use modules.visitorPreferences. Protection mode, capture vs real delivery and operator readiness are distinct from these presentation controls. Keep sending/marketing disabled until separately qualified and authorized.

## Extending safely

If no existing setting expresses the outcome, trace packages/config/project.mjs, packages/content/section-registry.mjs, schemas/document codecs, Tina fields/collections and apps/site/src/templates before changing their shared contract. Expose a deliberate registered variant/typed field and update all consumers together. Do not infer support from arbitrary legacy JSON keys. Current surfaces do not accept raw classes/hex colours. Stable section IDs do not become generated field names. Preserve required capabilities and independently published EN/EL content; no fallback silently publishes missing translations.

## Checks and lifecycle

Use package.json for available commands. Routine content/presentation work needs relevant validation, rendering and browser checks; structural/CMS/runtime changes need focused regression plus check/test/build and worker:check as applicable. Read-only inspection does not regenerate output. Full suites and configuration changes require stopping the exact owned launcher; no process-name killing. Run installs/heavy isolated builds and full suites sequentially when resources are constrained. Native CMS saves use the installed schema/serializer boundary and exact ownership; preserve unknown bytes after conflicts. Independent client updates are reviewed patches, never an automatic source overwrite.

## Runtime input inventories

scripts/deployment/release-files.json is a hand-maintained source list, not a generated manifest. New components, scripts, fonts and other runtime files outside automatically collected content, uploads and theme directories must be listed there so frozen release builds include them. Independent clients own only that list. When changing the source starter, also maintain scripts/initialize/export-manifest.json for future clients; that source-only inventory is deliberately absent from generated apps. site:inspect reports both actual inventory paths, with initializer null in clients. Keep the source lists synchronized where both exist. Do not confuse them with generated .generated/manifest.json or native CMS outputs.

Use normal prompts to describe the intended outcome; the maintenance skill should find the owner, verify its actual settings, make the smallest shared change and report evidence. Instructions improve consistency, but schema validation and tests remain necessary. Creation guidance is source-only; every generated app carries this map and its own maintenance skill/AGENTS.md.

## PPConsulting presentation extension

The approved homepage reference is [revision 11](prototypes/light-theme/share/PPConsulting-mockup.html). In Tina under **Pages → Home → Ενότητες αρχικής**, the hero's **Εμφάνιση** panel holds the first and second service photos. The **Περιεχόμενο** panel for the `people` section holds its photo and localized description. Both panels use the same live draft as the preview. The metrics band displays unfinished slots only in the local environment. Replace a dash with a verified figure in each published language to show that entry on the public site.

The homepage digest lists up to five published articles per language, newest creation date first. In Tina, **Articles → Created on** is shared across languages and defaults to the time of the first save for new articles. Existing articles without that field use their publication date until a creation date is supplied. Article images are managed in Articles.

This app uses the advisory theme and editorial section variants. The source financial example is a read-only reference, never a runtime dependency. All public identity is PPConsulting.

- Shared palette: CMS **Χρώματα θέματος → advisory → Παλέτα**, persisted in `packages/design-system/themes/advisory.json`. The seven core colours appear first, with the remaining primitive colours under **Προχωρημένα**. Semantic roles, fonts and layout remain developer-owned. The native save validates colour contrast. The **PPConsulting CMS** workspace and editor theme reuse the selected semantic palette, with separate interface spacing and typography. Their source is in `tina/design`.
- Shared radius, heading scales, emphasis size/opacity, eyebrow treatment, divider visibility and footer spacing: `project.json` → `design`, validated by `packages/design-system/design-options.mjs`. Both languages share scales; English headings use Merriweather, Greek Georgia, body Lato.
- Per-section surface, colour scheme, custom colour, image, position and opacity: CMS **Pages → Page sections → Background colour and image**. These are shared structural settings in each Page's section `appearance`. Optional sections have visibility toggles; required Hero and Privacy remain protected. Default and editorial variants consume appearance through shared bands.
- Section headings, rich eyebrows and body, hero actions, method/article index links, FAQ follow-up: CMS **Pages → Section content**, with localized copies. References determine structure, localized copy determines wording.
- Service group and display number: CMS **Offerings → Audience / Number**; editorial lists sort by number within audience. Stable content IDs and URLs remain protected.
- Article preview photo/crop/position and localized category/alt: CMS **Articles**. Decorative photographs may have empty alt; meaningful images need appropriate descriptions. Dates are explicit per locale.
- Offering/article contact action: shared `EnquiryAction.astro`, preserving `contextId` URLs understood by the native Contact form. People use the generic enquiry action.
- Header/menu/footer read the same Settings navigation, languages, contact and social values. Only configured social channels appear. Social links open in a separate tab; telephone and email use native schemes.
- Newsletter remains the v2 shared modal/footer experience. Enable inline footer in Settings without implicitly disabling the modal. Its rich body is editable; timing and browser preference lifecycle stay in the existing controller. Real sending and marketing remain disabled.

`pnpm configure` generates external `apps/site/public/presentation.css` from these validated owners. Never edit it directly or add inline CSS to bypass public CSP. New components/scripts/fonts belong in `scripts/deployment/release-files.json`. The archive and one-way importer under `docs/migration` and `scripts/import-financial-reference.mjs` are nonruntime migration evidence; do not rerun them over subsequent CMS edits.

Light section bands expose `data-section-color-scheme="light"` in every renderer. That boundary resolves inherited foreground colour and colour-dependent component aliases locally; changing tokens alone does not recompute the body foreground inherited by descendants. The light card accent uses one accent hue fading to transparency, shared by the straight line and curved cap. Keep this section boundary when adding renderers. Browser regression: set `SITE_TEST_URL` to the local site and run `pnpm exec vitest run tests/light-section.browser.test.ts` with installed Playwright browsers.

The PPConsulting Contact form handles enquiries only. It does not render marketing consent or an interest selector. Newsletter signup remains in the shared modal/footer experience; keep its configuration separate from enquiry fields.

## Accessibility preferences

CMS Settings → Accessibility controls owns enabled and desktop position, in `content/settings/site.json → accessibility`. Narrow screens always use right-bottom. The interface lives in `components/accessibility`, finite browser preferences in `packages/accessibility/preferences.mjs`, localized interface strings in `scripts/accessibility/messages.ts` and presentation in `styles/accessibility.css`. No external provider or account is needed. `accessibility:PROJECT:v1` stores appearance choices only. Reset removes that record; storage failure keeps the current page usable and announces session-only behavior. These requested functional preferences are separate from optional newsletter prompting consent.

Controls preserve the default design until selected. They cover text size, contrast, link emphasis, text/line spacing, motion, decorative photos, a simple font, pointer size, text alignment, image saturation and panel size. Simple font is not described as dyslexia treatment. Meaningful images remain in the accessibility tree. Motion is coordinated with existing menu/scroll controllers; device reduced motion always wins. Do not add Ctrl+U interception or rewrite page semantics. Configuration disabling controls must remove the public launcher/panel; CMS/admin surfaces never include the public widget. Read `docs/ACCESSIBILITY.md` for validation evidence and remaining manual qualification.
