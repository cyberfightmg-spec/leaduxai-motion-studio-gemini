# Quality gates

## Research gate
- Factual claim traceable to a URL/document or clearly first-person; no invented numbers, dates, client outcomes or technical guarantees.
- Hook matches what the video actually delivers.
- `hooks.md` has five variants of different types and passes `tools/hook_check.py`; every number in a hook is in the evidence ledger; frame 0 is not empty.
- Script passes the check in `resources/SCRIPT_FORMULA.md`; word count fits the target length.

## Visual gate (before full animation)
- Two or more representative keyframes show coherent art direction.
- No generic dashboard cards, meaningless primitives, overcrowding or inconsistent cutout style.
- Cyrillic type pair is consistent and readable at phone scale.
- Author sticker is authentic, high-quality alpha, correctly proportioned; no invented likeness.

## Motion gate
- Camera moves with purpose, not continuous motion by mandate.
- Parallax has physically plausible relative speeds, screen-space typography remains stable.
- At least one deliberate pause/hold for comprehension where appropriate.
- Voice-timed phrases hold at least 1.5 s after the last word or until the next phrase; related elements recede instead of vanishing.
- Scene transitions express causality rather than default wipes.

## Export gate
- MP4 exists, decodes, has intended duration/resolution/FPS and correct audio state.
- `tools/reel/qa.mjs`: loudness within -16...-18 LUFS, every frame jump is a planned cut.
- Review moving video including beginning, cuts, end and any sticker entry.
- No cropped type, visual collision, spelling errors, glitches, missing assets, unsupported claims.
- First render is draft; record corrections. PASS only when actual final export checked.
