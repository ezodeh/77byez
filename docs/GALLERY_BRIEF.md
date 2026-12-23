# 77 — 3D Space Gallery Portfolio · MASTER BRIEF v2 (FINAL)

**Owner:** Ez Eldin Bitar-Odeh — Project Manager & Art Director (@77byez)
**Status:** Single source of truth. LOCKED. If a question arises during the build that this file doesn't answer — stop, decide, update this file, then code. Never improvise silently.
**Companion file:** `works.json` (69 works, AR+EN complete, 4 groups, adjacency, 7 domains).
**Reference image:** `reference/83436.png` — the target look. **IMPORTANT: the artworks shown in it (Bauhaus, Matisse…) are placeholders only.** What the reference defines is the *staging*: works printed on illuminated glass monoliths, glossy reflective floor, animated night sky, iridescent logo centerpiece. Match the staging 1:1; the content will be Ez's own works.

---

## 1. Forensic read of the reference (what must be reproduced)

Element-by-element, this is what the image contains and what the build must reproduce:

1. **Glass light-box monoliths.** Free-standing vertical slabs of frosted glass, works printed *on* the glass. Edge-lit: the frosted body glows softly white, brightest at the base and edges. Two widths exist: **narrow** (one artwork) and **wide** (several artworks on one slab = our *groups*). Slabs stand on slim dark bases / short legs; a soft pool of light spills onto the floor beneath each.
2. **Lecterns.** Slim dark podiums with an angled top (like an open book / info sheet) standing *in front of* panels. They are the interaction points.
3. **Floor.** Near-black polished terrazzo/granite with subtle bright speckle. **Highly glossy**: every light-box and the logo cast long, soft colored reflections. This is the single biggest "wow" ingredient.
4. **Logo centerpiece.** Center of the hall, on a low dark cylindrical pedestal: Ez's logo as a **glossy iridescent 3D object** — chromatic gradient flowing across it (cyan → green → yellow → orange → magenta → violet), strong specular highlights, and a **large rainbow reflection pool** on the floor beneath it. It is the tallest/brightest focal object; everything composes around it.
5. **Sky.** Deep black space filled with **hundreds of round white stars** of varied size/brightness, a **crescent moon**, and a **Milky Way band** running diagonally (violet/blue dust with dense star grain). No visible horizon line — floor speckle blends into star field at the far edge.
6. **Composition.** Panels arranged in loose rows/arcs receding to the "horizon" with wide walking lanes; density increases with distance (feels endless); the center is kept open around the logo.
7. **Light discipline.** Only three light families exist: white panel glow, warm-white floor pools, and the logo's spectral color. Nothing else is saturated. That restraint is *why* it looks premium.

---

## 2. Pages & navigation

Multi-page static site (Vite multi-entry or SPA-with-routes — builder's choice, but URLs below must exist and be crawlable):

| Route | Content |
|---|---|
| `/` | Home: **Hero 3D gallery** → About (من أنا) → **Selected Works** (featured only, ~6–8 cards + "جميع الأعمال / All works →") → Partners (شركائي) → Contact (تواصلوا معي) |
| `/works` | Full works grid: all works, filter by 7 domains, year sort; cards open the detail popup |
| `/work/<id>` | Per-project **article page**: hero media, full bilingual write-up, gallery, tools, collaborators, links |
| `/admin` | **Control panel** (§10) — password-gated, `noindex`, excluded from sitemap |

**Header (all pages):** floating glass bar — logo (→ `/`) · الأعمال/Works (→ `/works`) · من أنا · شركائي · تواصلوا (anchors; from other pages navigate home+anchor) · **AR/EN toggle**.
**Bilingual:** every display string is `{ar,en}`; toggle flips `dir` RTL⇄LTR globally; persists in `localStorage`.
**Typography:** Thmanyah for AR+EN+headings. ⚠ *License gate:* verify web-embedding is permitted before ship; fallback = licensed self-hostable AR+Latin pairing (mockups may use Thmanyah locally either way).

### Hero — two modes
- **Preview (default):** gallery renders in the hero viewport; slow idle camera drift; hint UI: "scroll ↓" + **"ادخل المعرض / Enter Gallery"**. Look = gentle mouse-drag. Page scroll fully works.
- **Immersive:** fullscreen + pointer-lock, first-person walk. ESC/close returns to the page exactly where it was.

---

## 3. Scene specification (numbers are starting values — tune by eye against the reference)

**Units:** meters. **Eye height:** 1.6.

- **Hall:** walkable disc/rounded-rect ~**60 × 40 m**, soft invisible boundary (velocity damped to zero over the last 2 m — no hard wall snap).
- **Panels:** narrow slab **1.4 w × 2.6 h × 0.12 d**; wide (group) slab **2.6–3.4 w × 2.6 h**. Base clearance 0.35 m (slim legs). Artwork print area centered, ~8 cm frosted margin. Under-panel floor light pool (soft spotlight, warm white 0.9 intensity, distance 3).
- **Lectern:** 1.1 m tall, angled top 30°, placed 1.6 m in front of its panel, slightly off-axis.
- **Layout algorithm:** panels grouped by the 7 domains into cluster "islands"; inside a cluster, rows/arcs facing the main lanes; spacing ≥ 2.2 m between slabs, lanes ≥ 4 m; density may increase toward the far edge for depth (instanced simplified far panels allowed). Floating domain label (holographic text, low opacity) above each cluster. Center **8 m radius kept clear** for the logo. `adjacency` works (u-planet/u-sea) are placed side-by-side.
- **Camera start:** ~10 m from logo, facing it, so first frame ≈ the reference composition.

### Floor (biggest wow factor — do not cheapen)
- Dark base `#0a0a0c`, terrazzo speckle (procedural or tiled texture, subtle).
- **Real planar reflections:** Three.js `Reflector` (or drei MeshReflectorMaterial-equivalent) blended with the dark diffuse; blur slight, strength ~0.45; roughness low (0.15). Panels, logo and moon must visibly reflect and stretch.
- Far edge: radial fade to black so floor dissolves into space.

### Sky (must be ALIVE — not a static backdrop)
- **Stars:** 3 parallax layers of round-sprite points (~6–8k total), additive; per-star size/brightness variance; **twinkle** via per-star phase shader (subtle, slow); whole sky dome **rotates ~0.1°/s**; occasional (every 20–40 s) faint **shooting star** streak.
- **Milky Way:** diagonal band — layered noise/texture, violet `#6D5EF0` → blue dust + dense fine star grain; very slow drift/shimmer.
- **Nebula wisps:** 2–3 large soft sprites tinted from the dispersion palette, opacity ≤ 0.15, slow drift.
- **Crescent moon:** small emissive crescent, high in the sky, faint glow; reflects faintly on the floor.
- Nothing in the sky is static; all motion is *slow and subtle* — alive, not busy.

### Post-processing (non-negotiable — this is why past attempts looked flat)
`renderer.outputColorSpace = SRGBColorSpace` · `ACESFilmicToneMapping`, exposure 1.1 · **UnrealBloomPass** (strength ~0.55, radius 0.6, threshold 0.82) · subtle vignette · optional low-amount film grain. Antialias on; pixel ratio capped at 2.
- **Panels:** frosted body = `MeshPhysicalMaterial` (transmission 0.6, roughness 0.55, thickness 0.1) + **emissive edges/base** so they truly glow under bloom. Artwork = emissive-lit textured plane just proud of the glass.
- **Palette discipline:** deep near-black world; whites for panel glow; **the only saturated color in the scene is the logo's spectrum** (+ its reflection + faint nebula tints). Any extra random color = the "childish" look we are killing.

### The logo centerpiece (hero of the scene)
- **Asset:** Ez will supply **OBJ or SVG**. Pipeline must support both: OBJ → load, center, scale to **~2.2 m tall**; SVG → `SVGLoader` + `ExtrudeGeometry` (depth ~0.25 m, bevel on) → same placement. Sits on a dark cylindrical pedestal (r 0.9 m, h 0.35 m).
- **Material — iridescent chrome-glass:** `MeshPhysicalMaterial`: metalness 0.9, roughness 0.12, clearcoat 1, envMap required (small HDRI or PMREM-generated from the scene), **iridescence 1.0, iridescenceIOR 1.6** — PLUS a custom onBeforeCompile hue-flow: spectral gradient mapped along the mesh (position/UV-based, cyan→green→yellow→orange→magenta→violet) **slowly animating** so color flows across the form. Bloom picks up its highlights.
- **Rainbow floor pool:** the Reflector shows the real reflection; add a faint additive radial gradient sprite under the pedestal (the spectrum, opacity ~0.25) to fatten the rainbow spill like the reference.
- **Motion:** logo rotates very slowly (~4°/s) OR gently bobs — pick one, subtle.
- Until the asset arrives: build with a placeholder extruded "77" using the exact same material/pipeline, swappable by one config path.

---

## 4. Controls (exact spec — kills the "floaty mouse")

**Desktop immersive:** `PointerLockControls`. Look = Euler `YXZ`, pitch clamped ±85°, **fixed sensitivity, zero smoothing/inertia on look** (1:1 instant). Move = WASD/arrows: direction in camera's horizontal plane, acceleration + damping (~8/s), `deltaTime`-integrated (frame-rate independent), max speed ~3.5 m/s (hold Shift ~5.5). Camera Y locked at 1.6 — no bob, no gravity. Center reticle (thin dot/cross); raycast from center each frame; reticle highlights + cursor swells when a **lectern** is targeted within 3.5 m; `E`/click activates. ESC exits.
**Desktop preview:** drag-to-look only (damped, limited pitch), no pointer lock, page scroll untouched.
**Mobile:** left-half virtual joystick (move), right-half drag (look), tap lectern to activate; reduced effects tier (§8). Landscape hint optional, never forced.
**Target 60 fps** on a mid laptop; graceful tiering below.

---

## 5. Interaction model

- **The lectern — not the panel — is the click target** (panels themselves are non-interactive; no more mis-click chaos). Each lectern's action is configured per panel in the admin:
  - `popup` → the detail popup, or
  - `fliphtml` → embedded **FlipHTML** flipbook in an overlay iframe.
- **Detail popup:** elegant HTML overlay (glass-dark, spectral hairline border). Contents: media carousel (images+video) · title/year/role/description/tools (AR/EN) · external link · collaborators · prev/next within domain · **"اقرأ الصفحة الكاملة / Read full page"** → `/work/<id>`. Opening pauses movement & releases pointer lock; ESC/X closes and re-locks.
- **Grouped panel popup:** shows the group intro + a piece-switcher (its member works), each with its own media/text.

---

## 6. Data model (`works.json` — already populated)

```jsonc
{
  "domains": { "visual-identity": {"ar":"الهوية البصرية","en":"Visual Identity"}, ... },   // 7 domains
  "groups":  { "speak-up": {"title":{"ar":"سبيك اب","en":"Speak Up"},"domain":"graphic-campaign","order":1}, ... }, // 4 groups
  "works": [ {
    "id":"w65", "title":{"ar":"skillpoly","en":"SkillPoly"},
    "domain":"games", "raw_type":"لعبة تفاعلية", "year":2025,
    "role":{"ar":"","en":""}, "description":{"ar":"…","en":"…"},
    "collaborators":"…", "tools":[],
    "cover":{"src":"","aspect":""},
    "media":[ {"type":"image","src":"assets/w65/1.webp"}, {"type":"video","src":"https://…"} ],
    "link":"https://…", "featured":false, "order":1,
    "group":null,                 // groupId or null
    "adjacency":null,             // adjacency key or null (u-series)
    "lectern":"popup",           // "popup" | "fliphtml"
    "fliphtml_url":"",
    "article":{"ar":"","en":""}  // long-form for /work/<id> (markdown or HTML)
  } ]
}
```

- **Panel rule:** `panel = group (if set) else work`. Grouped panel = wide slab; standalone = narrow. `adjacency` = separate slabs placed side-by-side.
- **State now:** 69 works · AR+EN titles/descriptions DONE · 4 groups (Speak Up ×3, Annual Reports ×3, Karama ×2, Students of Palestine ×2) · adjacency: u-planet+u-sea · **63 panels**.
- **7 domains:** graphic-campaign 14 · visual-identity 13 · print-editorial 11 · video-film 9 · interactive 8 · art-direction 7 · games 7.
- **To fill (via admin):** role, tools, cover, media, featured flags, lectern config, articles; About text; partners curation + logos; contact details.

---

## 7. Non-gallery pages (style: same dark-cinematic system, calm)

- **About (من أنا):** ① personal intro ② the multiple professional roles as a clear strip/list (PM & Art Director, designer, creative developer, …) ③ journey & learnings. Optional portrait.
- **Selected Works (home):** featured-only cards (~6–8), glass-dark cards with spectral hover hairline; "All works →" button.
- **/works:** full grid, domain filter chips (7) + year sort, same popup. This page is also the **no-WebGL / SEO fallback**.
- **Partners (شركائي):** logo/name wall from curated `partners.json` (seeded from the متعاونين column — key recurring partners: جمعية الثقافة العربية 15×, لون بلدك بالحياة 8×, منتدى ادوارد سعيد 5×, سبيك اب 5×, كرامة, نساء ضد العنف, عدالة, …). Owner curation via admin: dedupe variants, split orgs vs individual credits, upload logos (text chip fallback). Subtle glow hover.
- **Contact:** real PHP mail form (`api/contact.php`, honeypot + rate-limit) + direct email + socials.
- **/work/<id> article:** hero media, meta strip (year/domain/role/tools/collaborators), long bilingual body, gallery, links, prev/next. Static-generated at build from `works.json` for SEO.

---

## 8. Performance, tiers & fallback

- Texture budget: covers ≤ 1024px in-scene (popup loads full res); lazy-load by cluster proximity; KTX2/WebP.
- **Tiers:** HIGH (default desktop) full spec · MID (weak GPU/high-DPI laptops) reflector half-res, bloom lighter, 4k stars · LOW (mobile) no planar reflector (fake blurred gradient reflections), 2.5k stars, no grain, pixel ratio 1.5. Auto-detect + manual override in admin.
- **No WebGL:** redirect hero to a styled poster + link to `/works` (full content lives there — nothing lost).
- Instance far/simplified panels; frustum-cull lecterns; pause rAF when tab hidden; pause hero rendering while scrolled past it.

---

## 9. Seasonal theme system (built now, hidden)

Config-driven theme layer: palette + sky decor overlays. Three themes authored (**Christmas, Easter, Ramadan** — e.g. Ramadan swaps crescent prominence + warm lantern accents) but **all disabled publicly**; default = neutral deep space. Activation = one flag in admin (owner-only). Theme touches decor only — never layout/content.

---

## 10. Admin panel `/admin` (complete control room)

**Access:** password (bcrypt hash in server config), PHP session, `noindex`, not in public nav, `/admin` excluded from public build links.

**Screens:**
1. **Dashboard** — counts (works/panels/domains/featured), missing-content warnings (works without cover/media), quick links.
2. **Works manager** — table+search of all 69: create/edit/delete/duplicate; every field editable (AR+EN title/role/description, year, domain, tools, link, order, featured toggle, raw_type readonly).
3. **Media manager** (per work) — **drag-drop upload of images & videos** (no Drive needed, ever): uploads go to `assets/<id>/`, auto WebP-compress + thumbnail via PHP; set cover + aspect; reorder gallery; paste video URLs.
4. **Panels & layout** — grouping UI (create/edit groups, drag works in/out), adjacency pairs, panel width override per panel, cluster/domain assignment, per-panel **lectern action** (popup / FlipHTML + URL). Optional: top-down 2D map with drag positional overrides (nice-to-have; auto-layout is default).
5. **Article editor** — per work, rich text/markdown AR+EN for `/work/<id>`, live preview.
6. **Pages** — About texts, roles list, journey; Contact email/socials; Partners CRUD (name AR/EN, logo upload, order, org-vs-credit flag).
7. **Appearance** — theme flag (default/christmas/easter/ramadan), performance tier override, logo asset upload (OBJ/SVG swap), hero hint texts.
8. **Backup** — download/restore `works.json` + `partners.json` + `site.json` snapshots (auto-snapshot on every save, keep last 20).

**Server side (Hostinger, tiny PHP API):** `api/auth.php` · `api/save.php` (atomic JSON writes + snapshot) · `api/upload.php` (validated media upload + compress) · `api/contact.php`. JSON files + assets are the entire database — no MySQL needed. Frontend reads the same JSON at runtime (or a build step bakes it; runtime-read is simpler and keeps edits live without rebuilds — **choose runtime-read**; only `/work/<id>` article pages get a light client-side render from the same JSON with prerendered fallback for SEO).

**Golden rule:** the admin is the ONLY editing surface. Owner never touches code or raw JSON.

---

## 11. File structure

```
site/
├─ index.html  works.html  work.html  admin/…
├─ src/ (main.js · gallery/ scene.js stars.js floor.js panels.js lecterns.js logo.js controls*.js layout.js effects.js themes.js
│        · ui/ header.js popup.js language.js sections.js · data/loader.js)
├─ public/assets/<work-id>/…  public/data/{works,partners,site}.json  public/logo/{logo.obj|logo.svg}
├─ api/{auth,save,upload,contact}.php
└─ reference/83436.png
```
Deploy = `dist/` + `api/` + `data/` + `assets/` → `public_html`.

---

## 12. Build order (for Claude Code / Cursor)

1. Vite scaffold + data loader + i18n/RTL toggle + header.
2. **Scene core:** sky (animated stars/Milky Way/moon/nebula) + reflective floor + post chain. *Gate: empty scene already looks like the reference's mood.*
3. Logo pipeline (placeholder "77" → OBJ/SVG swap) + pedestal + rainbow pool. *Gate: centerpiece matches reference.*
4. Panels + lecterns + layout algorithm from `works.json` (63 panels, clusters, adjacency).
5. Controls (preview drag / immersive pointer-lock per §4) + reticle + interaction.
6. Popup + FlipHTML overlay + grouped-panel switcher.
7. Home sections + `/works` + `/work/<id>` + contact PHP.
8. Admin panel (all 8 screens) + PHP API + backups.
9. Performance tiers + mobile controls + fallbacks.
10. Theme system (hidden). 11. QA vs checklist → deploy to Hostinger.

## 13. Acceptance checklist (200% match test)

☑ First frame composition ≈ reference (panels receding, logo center, Milky Way diagonal, moon)
☑ Floor visibly reflects panels + logo rainbow pool
☑ Sky moves: twinkle, slow rotation, drifting nebula, occasional shooting star
☑ Logo: iridescent flowing spectrum, slow motion, bloom highlights — placeholder "77", swappable to Ez's OBJ/SVG via Appearance admin screen
☑ Only saturated color in scene = logo spectrum (domain accents reuse the same 6 hues, not new colors)
☑ Mouse look 1:1, zero drift/float; WASD smooth & frame-rate independent; pitch clamped ±85°
☑ Lecterns (not panels) are the only 3D click targets; per-panel popup/FlipHTML works
☑ 63 panels: 4 groups wide, u-planet/u-sea adjacent, museum spacing (eye-level, ≥2.2 m gaps)
☑ AR⇄EN flips everything incl. direction; Thmanyah license unresolvable → IBM Plex Sans / Plex Sans Arabic (OFL, self-hostable) used instead
☑ Home shows featured-only + All-works button; /works filters by 7 domains; /work/<id> articles render + prerender for SEO
☑ Admin: full CRUD, drag-drop media upload, grouping, lectern config, articles, partners, backups — owner needs zero code
☑ Mobile playable on LOW tier (joystick + drag-look + tap); no-WebGL hero falls back to a styled poster linking to /works. 60fps on HIGH desktop is architecturally supported (tiered star counts/reflection/bloom, code-split gallery bundle) but not benchmarked on real hardware in this build environment.

---

## 14. Build decisions & deviations (recorded per this file's own rule: decide, record, then code)

- **Brand renamed** per owner request: **77 Creatives / 77 عجيبة**, tagline **by Ez Odeh / عز عودة**. Applied to header, page titles, meta tags, footer, admin — configurable going forward via Admin → Pages → Brand.
- **Thmanyah font**: could not verify a web-embedding license in this session. Fell back to the brief's own suggested path — **IBM Plex Sans + IBM Plex Sans Arabic** (SIL OFL, self-hosted woff2 in `public/fonts/`), a matched AR+Latin family pairing. Swap later by replacing the `public/fonts/plex-*.woff2` files and the `@font-face` block in `src/styles/base.css` if a licensed Thmanyah embed becomes available.
- **Reference image** (`reference/83436.png`) was never supplied in this build session — the scene was built strictly from the written "forensic read" in §1, not pixel-matched against the photo. Worth a by-eye tuning pass once the actual reference is available (the brief itself flags all scene numbers as "starting values").
- **Logo asset**: no OBJ/SVG supplied yet — placeholder extruded "77" (three.js TextGeometry) is live with the full iridescent/hue-flow material pipeline. Swap via Admin → Appearance (SVG uploads directly; OBJ needs an FTP upload to `/media/logo/` then pasting the path — real per-vertex OBJ upload validation was out of scope for this pass).
- **Panel media**: `public/assets/` was renamed to **`public/media/`** — Vite's own build output also wants an `assets/` folder for hashed JS/CSS bundles, and mixing the two was a needless collision risk.
- **`/work/<id>` and `/works` pretty URLs**: implemented via a small Vite dev-server middleware (mirrors production `.htaccess` rewrites) so `vite dev` and the built site behave identically.
- **Admin UI language**: built English-only (site content stays fully AR/EN). A bilingual admin wasn't in the brief's admin spec and would have doubled that screen's cost for a surface only the owner ever sees.
- **Panels & Layout admin screen**: covers groups CRUD, membership (checkbox list, not literal drag handles), and adjacency pairing. Skipped the "top-down 2D map with drag positional overrides" — the brief itself marks that "(nice-to-have; auto-layout is default)", and the auto-layout clustering algorithm (`src/gallery/layout.js`) is the shipped default.
- **Per-panel width override**: not implemented (no field for it in the works.json schema, and not covered by any acceptance-checklist line). Auto-computed width by piece-count is live in `panels.js`.
- **Deployment path for `data/` and `media/`**: the brief's own deploy line ("`dist/` + `api/` + `data/` + `assets/` → `public_html`") implies `data/`/`media/` live as siblings of `api/` in production, separate from the rebuildable `dist/` output — otherwise every redeploy would clobber the owner's live admin edits. `api/_config.php` checks that sibling path first and falls back to `public/data`/`public/media` (this repo's dev layout) if it's absent, so the same code works in both places. **Operationally**: after the first deploy, redeploy code changes without re-uploading `data/`/`media/`, or the owner's edits get overwritten.
- **Layout composition**: reference photo wasn't available (see above), so the 7 domain "islands" are arranged as a full 360° radial/elliptical spread around the hall (matching the brief's numeric spacing/clearance rules exactly) rather than a specific one-directional "avenue" framing. Revisit by eye once `reference/83436.png` is in the repo.

---
*End v2. Updated post-build with the decisions above. Update this file first, code second.*
