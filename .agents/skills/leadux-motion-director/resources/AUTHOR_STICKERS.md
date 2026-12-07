# Author sticker policy — reuse, authenticity, motion

## Asset discovery
1. Search project files first: `assets/author/`, `assets/stickers/`, `public/`, existing video source folders and manifest files. Use read-only `scripts/find_author_assets.py` on the project root, plus explicit paths to other consented folders. Search `png`, `webp`, `webm`, `gif`, `mov`, `mp4` (some Telegram stickers are WebM) and recognizable file names. Look for real photo references.
2. Make a manifest with file path, dimensions, alpha presence (if verified), pose/emotion, provenance and whether it is truly the user's likeness. Filename match is NOT identity verification. Inspect actual images/footage visually; never say 'found' or 'verified' on name alone.
3. Prefer existing stickers. Keep one stylistic family (face, clothing, cutout edge and shadow). Previous familiar look may include dark navy suit, white shirt, burgundy tie and white die-cut edge, but preserve actual asset style where applicable.

## When and where to use
- The author sticker is a narrator's visual signature, not a floating watermark on every scene.
- 1–3 placements in a typical 25–35s script if useful: (a) reacting to a tension/hypothesis; (b) pointing to the pivotal insight; (c) short final presence for trust. No sticker if it would clutter proof/documents or trivialize a serious topic.
- Each appearance must have a *specific beat role*, gesture/pose, entry/hold/exit timing, safe-zone anchor and on-screen text exclusion zone. Prefer 0.7–2.5 s readable appearances; actual time depends on narration and context.
- Accent by subtle cutout white border about 4–10px at 1080 width when visually appropriate, not neon or inflated cartoon outline. Keep pose centered in transparent canvas with sufficient inset. No random wobble or gratuitous spin.
- Never overprint fact/statistic/caption with the sticker. Test in actual 9:16 mobile-safe bounds.

## New asset generation
- Only if an authentic portrait/previous sticker reference is actually accessible and the tool supports image-conditioned generation, ask built-in Nano Banana to create a new expression/gesture matching the identity. Preserve identifiable facial structure, haircut and beard from reference; don't guess from name or text description. Save original reference link/path and image edit provenance.
- Generate the person/object isolated (transparent alpha preferred) without embedded text, brand logo or extra props unless explicitly needed. Cut out/review alpha if necessary. Don't treat one photo as a 3D mesh; avoid full camera orbit of flat sticker.
- If no verified portrait or existing asset: `asset_status: reference_required`, tell user exactly what is needed; script can progress using a reserved author layer, but never fabricate likeness.
- Reuse is allowed only for the user's own assets or properly licensed assets. Do not scrape unrelated private images.
