// Native-shell selectors target the utility classes used by our pinned TinaCMS admin.
export const cmsStyles = String.raw`
html[data-pp-cms] {
  --cms-font: system-ui, -apple-system, "Segoe UI", sans-serif;
  --cms-radius: .55rem;
  --cms-radius-card: .9rem;
  --cms-space-1: .35rem;
  --cms-space-2: .65rem;
  --cms-space-3: 1rem;
  --cms-space-4: 1.5rem;
  --cms-shadow: 0 2px 6px color-mix(in srgb, var(--cms-ink) 9%, transparent);
  color-scheme: light;
}
[data-pp-cms] body.tina-tailwind {
  background: var(--cms-canvas);
  font-family: var(--cms-font);
  color: var(--cms-ink);
}
[data-pp-cms] .tina-tailwind :is(.font-sans,button,input,textarea,select) { font-family: var(--cms-font); }
[data-pp-cms] .tina-tailwind :is(button,a,input,textarea,select,summary,[contenteditable=true]):focus-visible {
  outline: 2px solid var(--cms-focus); outline-offset: 3px;
}
[data-pp-cms] .tina-tailwind :is(.bg-tina-orange-dark,.bg-tina-orange) {
  background-color: var(--cms-action); color: var(--cms-on-action);
}
[data-pp-cms] .tina-tailwind :is(.bg-tina-orange-dark,.bg-tina-orange):enabled:hover {
  background-color: var(--cms-action-hover);
}
[data-pp-cms] .tina-tailwind :is(.text-tina-orange,.text-orange-500,.text-blue-600) { color: var(--cms-accent); }
[data-pp-cms] .tina-tailwind [href^="#/collections/"],
[data-pp-cms] .tina-tailwind [href^="#/screens/"] {
  text-underline-offset: .18em;
}
[data-pp-cms] .tina-tailwind a[aria-current=page]:is([href^="#/collections/"],[href^="#/screens/"]) {
  border-radius: var(--cms-radius); background: var(--cms-selection); color: var(--cms-accent); font-weight: 650;
  opacity: 1;
}
[data-pp-cms] #root [data-test^="form:"] { background: var(--cms-canvas); }
[data-pp-cms] #root [data-test^="form:"] :where(input:not([type]),input[type=text],input[type=email],input[type=number],textarea,select) {
  border-color: var(--cms-control); border-radius: var(--cms-radius); color: var(--cms-ink);
}
[data-pp-cms] #root [data-test^="form:"] :where([contenteditable=true]) {
  caret-color: var(--cms-accent);
}
[data-pp-cms] .tina-tailwind [role=dialog] {
  accent-color: var(--cms-accent);
}
[data-pp-cms] .tina-tailwind input:is([type=checkbox],[type=radio],[type=range]) { accent-color: var(--cms-accent); }
[data-pp-cms-view=collection] #root table {
  background: var(--cms-surface); border: 1px solid var(--cms-line);
  border-radius: var(--cms-radius-card); border-collapse: separate; border-spacing: 0; overflow: hidden;
}
[data-pp-cms-view=collection] #root table thead :is(th,td) {
  background: var(--cms-selection); color: var(--cms-ink);
}
[data-pp-cms-view=collection] #root table tbody td { border-bottom: 1px solid var(--cms-line); }
[data-pp-cms-view=collection] #root table tbody tr:last-child td { border-bottom: 0; }
[data-pp-cms-view=collection] #root table tbody tr:is(:hover,:focus-within) { background: var(--cms-canvas); }

.cms-palette { max-width:52rem; }
.cms-palette > h2 { font-size:1.13rem; font-weight:680; color:var(--cms-ink); margin:0 0 var(--cms-space-3); }
.cms-palette-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,10rem),1fr)); gap:0 var(--cms-space-3); }
.cms-palette-advanced {
  border:1px solid var(--cms-line); background:var(--cms-surface); border-radius:var(--cms-radius);
  padding:var(--cms-space-2) var(--cms-space-3);
}
.cms-palette-advanced summary { cursor:pointer; font-weight:650; color:var(--cms-ink); }
.cms-palette-advanced[open] > summary { margin-bottom:var(--cms-space-3); }

.cms-workspace { margin-inline:auto; width:min(100%,72rem); padding:clamp(1rem,4vw,3rem); color:var(--cms-ink); }
.cms-workspace-hero {
  background:linear-gradient(112deg,var(--cms-ink),var(--cms-action-hover) 62%,var(--cms-action));
  color:var(--cms-on-action); border-radius:var(--cms-radius-card);
  padding:clamp(1.45rem,4vw,3rem); display:grid; grid-template-columns:minmax(0,1.3fr) minmax(0,.7fr);
  align-items:center; gap:var(--cms-space-4);
}
.cms-workspace-hero h1 {
  font-size:clamp(1.75rem,4.2vw,3.35rem); line-height:1.04; letter-spacing:-.043em;
  font-weight:710; max-width:18ch; margin:0;
}
.cms-workspace-hero p { margin:var(--cms-space-3) 0 var(--cms-space-4); max-width:42ch; line-height:1.6; }
.cms-workspace-brand { justify-self:end; display:grid; place-items:center; flex:none; width:clamp(7rem,15vw,12rem); aspect-ratio:1;
  border-radius:var(--cms-radius-card); background:var(--cms-surface); padding:var(--cms-space-4); }
.cms-workspace-brand img { width:100%; height:100%; object-fit:contain; }
.cms-workspace-primary {
  display:inline-flex; align-items:center; gap:var(--cms-space-3); min-height:2.8rem; padding:.65rem 1rem;
  border-radius:var(--cms-radius); background:var(--cms-surface); color:var(--cms-ink); font-weight:680; text-decoration:none;
}
.cms-workspace-primary:hover { background:var(--cms-selection); }
.cms-workspace h2 { font-size:1.13rem; font-weight:680; margin:var(--cms-space-4) 0 var(--cms-space-2); }
.cms-workspace-links { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--cms-space-2); padding:0; list-style:none; margin:0; }
.cms-workspace-links li { min-width:0; }
.cms-workspace-card {
  height:100%; display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:var(--cms-space-3);
  padding:var(--cms-space-3); background:var(--cms-surface); border:1px solid var(--cms-line);
  border-radius:var(--cms-radius-card); color:var(--cms-ink); text-decoration:none;
}
.cms-workspace-card:hover { border-color:var(--cms-accent); background:var(--cms-selection); }
.cms-workspace h3 { margin:0; font-size:1.02rem; line-height:1.35; font-weight:675; }
.cms-workspace-card p { margin:.25rem 0 0; color:var(--cms-muted); line-height:1.45; font-size:.875rem; }
.cms-workspace-icon {
  display:grid; place-items:center; width:2.65rem; height:2.65rem; border-radius:var(--cms-radius);
  background:var(--cms-selection); color:var(--cms-accent);
}
.cms-workspace svg { width:1.2rem; height:1.2rem; }
.cms-workspace-hero .cms-workspace-primary:focus-visible { outline-color:var(--cms-on-action); }

.article-editor-dock { display:grid; grid-template-columns:minmax(0,5fr) minmax(0,7fr); }
.article-editor-preview {
  display:flex; flex-direction:column; min-width:0; min-height:0;
  background:var(--cms-canvas); border-inline-start:1px solid var(--cms-line);
}
.article-editor-tools {
  display:flex; align-items:center; flex-wrap:wrap; gap:var(--cms-space-1);
  padding:.65rem .85rem; background:var(--cms-surface); border-block-end:1px solid var(--cms-line);
}
.article-editor-tools strong { margin-inline-end:auto; font-size:.88rem; font-weight:680; color:var(--cms-ink); }
.article-editor-preview button,.article-editor-open {
  cursor:pointer; padding:.45rem .7rem; border:1px solid var(--cms-line); min-height:2.25rem;
  border-radius:var(--cms-radius); color:var(--cms-ink); background:var(--cms-surface); font-size:.85rem; font-weight:600;
}
.article-editor-preview button:hover { border-color:var(--cms-accent); color:var(--cms-accent); }
.article-editor-preview button[aria-pressed=true] {
  background:var(--cms-selection); border-color:var(--cms-accent); color:var(--cms-accent);
}
.article-editor-open { background:var(--cms-action); border-color:var(--cms-action); color:var(--cms-on-action); }
.article-editor-open:hover { background:var(--cms-action-hover); }
.article-editor-preview iframe {
  display:block; flex:1; min-height:0; width:100%; margin-inline:auto; border:0; background:var(--cms-surface);
}
.article-editor-preview iframe[data-mobile] { width:min(100%,390px); }
@media(max-width:820px) {
  .article-editor-dock { grid-template-columns:minmax(0,1fr); grid-template-rows:minmax(0,4fr) minmax(0,6fr); }
  .article-editor-preview { grid-row:1; border-inline-start:0; border-block-end:1px solid var(--cms-line); }
}
@media(max-width:620px) {
  .cms-workspace-links { grid-template-columns:1fr; }
  .cms-workspace-hero { grid-template-columns:minmax(0,1fr) 4rem; gap:.75rem; }
  .cms-workspace-brand { width:4rem; padding:.5rem; align-self:start; }
  .cms-workspace-card { gap:.7rem; padding:.8rem; }
}
@media(prefers-reduced-motion:no-preference) {
  .cms-workspace :is(a,button) { transition:background-color .15s, border-color .15s, color .15s; }
}
`;
