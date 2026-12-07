# Historical Documentary Editorial Style — Reference Playbook

Synthesized from direct visual analysis of 6 Pinterest documentary motion references (including EarnEdits *"The Zipper"* `pin/1086986060090051457`, Orbitvideos *"Cold Case: Silence in the Evidence Room"* `pin/869194796869062584`, *"Vintage Documentary Slideshow"* `pin/604326843780117939`, and chiaroscuro evidence-board pins) plus production lessons from completed Remotion Canvas films (`Zadornov1991`, `KolaBorehole`, `SovietCarpetEp1`, `SovietCarpetEp2`) and our **user-approved v3 benchmark (`pepsi_v3_dynamic_stage1_with_vo.mp4`)**.

---

## 0. LOCKED USER-APPROVED DEFAULT BENCHMARK — Hyper-Dynamic Full-Bleed 2.5D AE-Edit (`v3 Standard`)

> **User Feedback That Locked This Standard:** Reject small 300px Polaroids pinned on an empty dark coordinate grid (feels slow, static, 65% empty background). User explicitly approved `pepsi_v3_dynamic_stage1_with_vo.mp4` (`PepsiNavyV3Stage1Composition.tsx`, Export Gate `PASS`) as **«очень круто, то что надо»**. **Always default to this architecture for future documentary / historical reels unless the user requests a different look:**

1. **100% Full-Bleed Historical & Photographic Visuals (Zero Empty Grid / Zero Blank Paper Dead Space):**
   - Historical photos and studio macro hero objects fill **85–100% of the 1080×1920 vertical frame** (never tiny Polaroids floating over an empty grid).
   - Never use crude vector silhouettes for photorealistic real-world objects (e.g., use real macro photography / `image-generator` studio photography with real condensation/lighting + cylindrically wrapped authentic labels or real archival photos).
   - When switching to a light archival paper/broadsheet world for contrast, embed authentic **halftone archival photo strips** top & bottom + crisp masthead rules so **zero** empty beige void ever appears.
2. **True 2.5D Foreground/Background Separation + Sandwiched Giant Typography:**
   - Segment hero subjects via local `rembg` (`isnet-general-use` for hard-edged ships/objects; `u2net` + morphological solid-fill for B&W human groups; always visually audit & manually trim stray background cranes/flags/peering heads/border edges!).
   - Place **Layer 1 (`Z = -180..-200`)** full-bleed background (for complex crowd backgrounds, apply creamy optical DOF `blur(9px)` to the full original photo instead of raw OpenCV `inpaint` smudges; for ocean/sky backgrounds, use horizon-aware sky/water fill).
   - Place **Layer 2 (`Z = -20..-30`)** giant kinetic typography (`130–325px` condensed Cyrillic, e.g., giant crimson `1959`) rising **behind** the foreground cutout silhouette!
   - Place **Layer 3 (`Z = +95..+105`)** razor-sharp full-width foreground cutout (`drawFitWidth` for wide horizontal ships so bow-to-stern stays intact; horizontal `biasX` framing for portrait group photos).
3. **Dramatic Contrasting Worlds Every 2–3.5 Seconds + AE-Grade Transitions:**
   - Alternate visual worlds & palettes aggressively: dark warm studio macro → physical **organic jagged torn-paper deckle wipe** into bright aged archival broadsheet/contract → **crimson/amber 35mm Kodak film-burn light-leak** cut into cool slate-teal 2.5D warship + live tactical radar → **180°-shutter horizontal directional motion-blur whip-pan** (multi-pass offset smear scaled by `bellPulse`, zero hard PowerPoint line & zero black seam!) → **6-frame Hyper-Speed Archival Strobe** (`0.20s` per fresh non-spoiling photo + high-contrast dark matte bar framed by crimson rules) → **full-bleed archival broadsheet front page** → **2.5D parallax historical reveal**.
   - Overscan EVERY moving background layer (`bgZ >= 1.28x`, `zoom >= 1.06x`) and clip overlapping transition scenes strictly to their moving viewport/torn-paper path so ZERO dark/cream border seams ever flash.
4. **Rock-Solid Fixed Screen-Space HUD + Strict Safe Areas & Reading Holds:**
   - Anchor ALL primary HUD headlines (`ПРЕДСТАВЬТЕ...`, scene titles, punchlines) in **fixed screen-space coordinates** (never inside zooming world transforms — zero vertical layout-shift jump!).
   - Enforce generous Safe Area cushions: top `y_top >= 190px` (inside `150px`), bottom `y_bottom <= 1650px` (above `220px` Reels UI), sides `>= 88px` (inside `72px`), clean line leading so Cyrillic `Й`/`Ё` never kiss the line above, and zero headline-to-object collisions.
   - Every headline gets a crisp **≥ 1.5–2.3s Reading Hold** with zero duplicate copy across consecutive beats.
5. **Driving Rhythmic Documentary Audio (`-16.5..-17.0 LUFS`, `with_vo` + `no_vo`):**
   - Replace sleepy ambient beds with a **driving 112 BPM muffled sub-pulse + tight low kick + dark minor string pad** (`build_v3_stage1_audio.py` pattern).
   - Sync dense physical SFX to every beat & cut (bottle pop + fizz, paper whip, heavy archival stamp, sub bass impact, sonar ping, rapid camera shutter ticks).
   - Apply **OBSION Broadcast Voice EQ + 2.4:1 compression + fast sidechain music ducking**, trim VO cleanly after the final word (zero stray next-sentence syllable bleed!), normalize to **`-16.6..-17.0 LUFS`** (`-16..-18 LUFS` Export Gate), and always export both `with_vo` and `no_vo` masters.
6. **Stage-1-First Proof Discipline:**
   - Always build and Export-Gate-verify a fast **20-second Stage 1 prototype** (10+ probe stills → MP4 → `qa.mjs` → independent `motion-reviewer` `PASS`) before committing to full 100s+ renders.
   - Reference implementation files: `remotion/src/PepsiNavyV3Stage1Composition.tsx`, `ObsionCameraEngine.ts`, and `deliverables/pepsi-navy/build_v3_stage1_audio.py`.

---

## 1. Core Architecture: Hybrid POV Intro → Continuous 2.5D World

When the brief calls for maximum realism + continuous board/table motion:
1. **0–3s Hook (Live or AI POV Intro — optional when footage/video gen is provided):**
   - First-person POV (real smartphone shoot or Veo/Kling clip): hand approaches the themed table/board under warm directional lamp light and pins/places or interacts with the first physical hero artifact (e.g., pulling a zipper, writing a year on a numbered ticket, pinning a dossier).
   - **Strict anti-uncanny rule:** Never fake a photorealistic live human hand in 2D canvas code. Either use a real/AI 2–3s intro clip with a **frame-exact Match-Cut** on the final settled frame, OR open directly at frame `0` on the hero artifact already pinned/placed on the illuminated surface.
2. **3s → End (One Continuous Camera Over One Giant World — ZERO hard cuts):**
   - Smooth PCHIP-spline camera (`evalCamera`) glides, pushes into details, holds firmly for reading (**Reading Hold ≥ 1.5–2.0 s** with subtle living handheld micro-drift scaled inversely by zoom), sweeps across physical thread/scrap bridges (ZERO empty voids!), and finishes with a wide Z-pullback revealing the entire interconnected world.
   - **7-sample temporal optical motion blur** activates automatically during fast sweeps and wide Z-pullbacks.

---

## 2. Themed World Surfaces (Different Surface Per Script — Never Flat Solid Fill)

Choose the base physical surface strictly by era and emotional tone:

| Era / Genre | Primary Base Surface (`Z = 0`) | Background Breakup Layer (`Z = 0.5`) | Lighting Mood |
|---|---|---|---|
| **Inventions / Crafts / XIX–XX c.** *(Ref: EarnEdits)* | Weathered horizontal wooden workbench planks (visible wood grain & knots) | Torn-edge sepia parchment sheets, patent blueprints, numbered tickets | Warm overhead desk lamp + soft top/bottom vignette |
| **Investigations / Mysteries / True Crime** *(Ref: Orbitvideos)* | Matte dark charcoal/slate evidence table with subtle chalk dust & scratches | Manila folders, X-ray film strips, faint red connecting lines/dots | High-contrast cold/neutral center spotlight + deep corner chiaroscuro |
| **Archive / War / History Scrapbook** *(Ref: Vintage Slideshow)* | Matte dark charcoal desk with micro-grain | Diagonal perforated **35mm film strip** + aged parchment edge | Even warm sepia studio tabletop light + subtle dust/grain |
| **Soviet Nostalgia / Everyday History** *(Ref: Soviet Carpet Series)* | Seamless photographic woven wool wall carpet (burgundy-gold) | Recessed archival bridge scraps + antique gold/crimson braided yarn | Cozy tungsten bedside-lamp pool + espresso perimeter vignette |
| **Political / Archival Chronicle** *(Ref: Zadornov 1991)* | Natural cork detective board + dark walnut desk transition | Vintage maps, folded official decrees, braided red yarn | Dramatic warm tungsten desk lamp chiaroscuro |

---

## 3. Five-Layer Physical Depth Stack (2.5D / Z-Stratification)

Never arrange items like flat PowerPoint/Notion cards. Every scene uses 5 distinct physical strata:
- **`Z = 0` World Base:** High-resolution photographic surface (wood planks, slate table, wool carpet, cork) with subtle micro-texture.
- **`Z = 0.5` Contextual Sub-Layer (low contrast, subtle recess):** Diagonal 35mm film strips, faded blueprints/patents, recessed bridge notes (`1836 · ЛИТЕРАТУРА`, `ЭПОХА ДЕФИЦИТА`) drawn **above yarn** (or cleanly offset) so sweep transitions never cross empty voids.
- **`Z = 1` Flat-Lay Paper Artifacts:** Authentic scanned documents with **horizontal envelope fold creases**, real muted Cyrillic body text (never gray placeholder bars!), yellowed perimeter patina, wet round ink seals, cursive fountain-pen signatures, open vintage books, perforated numbered tickets, and matte silver-gelatin Polaroids.
- **`Z = 2` Heavy Physical Props & Fasteners (elevated cast shadows!):**
  - Real cutout objects matching the story (boot, thread spool, buttons, cassette Walkman, glossy `EVIDENCE` zip-bag, brass bullet casing, VHS tape, modern smartphone) with **double shadow** (tight contact shadow + soft displaced directional shadow).
  - Real fasteners: **translucent masking tape strips (`малярный скотч`)** across photo tops, **glossy red / antique brass pushpins**, **brass folder fasteners**, and **3D braided yarn** (crimson or antique gold) casting a physically displaced shadow onto the surface below.
- **`Z = 3` Editorial Markup & Optical Finish:**
  - Translucent **amber highlighter sweeps**, **red marker redaction/censor bars**, hand-drawn red circles/cross-outs, heavy **rubber ink stamps** (with subtle damped camera recoil), and optional ink-sketch illustrations behind kinetic serif/condensed Cyrillic headlines.
  - Post-pass: directional lamp highlight gradient + perimeter chiaroscuro vignette + subtle edge DOF softness on sweeps + animated **35mm film grain at 15 fps cadence**.

---

## 4. Camera, Readability & Layout Safety Rules (Hard-Won QA Gates)

1. **One Hero Idea Per Narration Beat:** Never duplicate the same headline inside a document and on the torn banner above it.
2. **Strict Safe Area (9:16 `1080×1920`):** `72px` left/right, `150px` top, `220px` bottom — verified against actual camera zoom (`z > 1.0` shrinks world Safe Area proportionally!). Split long Russian headlines into 2 balanced lines (`lh = sz * 1.18` so `Й`/`Ё` never touch the line above).
3. **Zero Polaroid / Document Collisions:** Always perch secondary Polaroids cleanly **above** document mastheads (`≥45px` clear gap), never overlapping headers or tables. Never draw double pushpins on yarn endpoints.
4. **Strict Quote Hygiene:** Inside `«...»` guillemets on book pages or transcripts, place **only** verified verbatim source text from `evidence-ledger.md`. Put source citations cleanly outside the quotes.
5. **Finale Overview Seam Rule:** Expand tiled background bounds generously (`maxY ≥ 9200`, `minX ≤ -2600`, `maxX ≥ 6000`) and center the final wide Z-pullback in the **upper 66%** of the frame so screen-space finale CTA banners rest on pure unobstructed background texture with zero sliced board elements and zero exposed void edges.

---

## 5. Multi-Layered Sound Design (Orbitvideos / Documentary Standard)

Every visual motion has a physical acoustic twin (mixed to **−17 LUFS** broadcast target, voice crystal-clear on top):
- **Voiceover:** Calm, deep, adult Russian documentary narrator (Fish Audio adult male reference), zero inter-paragraph hallucinations (format TTS input as continuous single-paragraph prose and verify by ear before rendering). Apply **OBSION Broadcast Voice EQ** (`highpass=f=95`, `equalizer=f=280:width_type=o:width=1.2:g=-2`, `equalizer=f=3400:width_type=o:width=1.4:g=2.8`, `equalizer=f=9500:width_type=o:width=1.5:g=1.6`) + gentle `acompressor` (`2.4:1`) + fast `sidechaincompress` ducking on the music bed so the score breathes dynamically around every syllable.
- **Ambient Score:** Subtle era-appropriate harmonic bed (`−22` to `−26 dB` under voice) that breathes with the narrative.
- **Frame-Exact Micro-SFX:**
  - Soft air-whoosh / paper breeze on camera sweeps (dosed selectively, never spammed)
  - Crisp metallic pin tap / dry physical cardboard/tape snap when artifacts anchor (strictly NO cartoonish notification chimes!)
  - Marker / highlighter dry felt swish synced to highlight progress
  - Heavy rubber stamp thud synced to `IMPACT_FRAMES` camera recoil
  - Story-specific foley (vintage camera shutter click, bottle cap pop + sub-hum, sonar ping, hull metal clang)

---

## 6. OBSION v2 3D Engine & Optical Compositing Upgrades (`ObsionCameraEngine.ts`)

Installed from `obsion-motion-skill-v2` (`.agents/skills/ae-motion-edit-standards/`, `motion-doctrine/`, `cut-the-curve/`, `seam-craft/`):
1. **True 35mm 3D Z-Parallax (`FOCAL = 920`):** `zFactor(z) = FOCAL / Math.max(180, FOCAL - z)` separates desk base (`z = -240`), 35mm film strips & bridge tags (`z = -90`), flat-lay documents (`z = 0`), heavy foreground hero props & stamps (`z = +55..+85`), and out-of-focus atmospheric 3D dust/bokeh (`z = +180..+320`).
2. **Logarithmic Zoom + AE Bell Speed Graph (`aeBell`):** All zoom interpolations happen in `Math.log(z)` space (`Math.exp(lerp(Math.log(a), Math.log(b), u))`), and camera transitions use zero-start/zero-end derivative cubic-bezier bell curves (`bezier(0.70, 0, 0.30, 1)`) + `sin(pi*u)^2` banking roll on fast sweeps so there are zero velocity jumps.
3. **Controlled Two-Stage Deep Glow + Whip-Pan Chromatic Aberration + 35mm Analog Flicker:** Pre-cached 1/4-res highlight bloom buffer (`bloom ≤ 0.22` on papers, `≤ 0.38` on dark scenes so highlights never clip), subtle RGB horizontal split (`2–4px`) ONLY at peak whip-pan velocity (`speed > 55`), smooth continuous analog exposure flicker (`±1.4%` sine sum, zero discrete frame pops), and strict `clearShadow(ctx)` reset of all 4 Canvas shadow properties.
4. **Motion Doctrine & Probe-First Workflow:** No idle aimless sine wobble (directed gentle push/drift only); schedule `0.3–0.5s` stillness-before-climax before major reveals; always test a short 8–12s preview clip + probe sheet before running a full 100s+ render.

