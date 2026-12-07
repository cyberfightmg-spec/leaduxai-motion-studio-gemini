# Kinetic techniques

Adapted from the `kinetic-cutout-reels` skill. AGENTS.md wins wherever they differ: white-outline stickers, LeadUX palette and branding, author stickers, Reading Holds, motivated cuts and the four quality gates all stay. That skill's looks, its soft-shadow cutouts, its global "everything twice as slow" setting and its no-branding rule are not adopted.

## Tools

| Need | Tool |
|---|---|
| Word timings | `aphelia/.venv/bin/python tools/reel/words.py voice.mp3 --text script.txt` |
| Storyboard | from `remotion`: `node scripts/storyboard.mjs storyboard.json --comp <Id> --out <dir>` |
| Background music, no licence | `node tools/reel/music.mjs <mood> <seconds> public/assets/music.wav` (cinematic, calm, retro, adventure, dusk, playful) |
| Final export | `node tools/reel/finish.mjs in.mp4 out.mp4` (yuv420p, -17 LUFS) |
| Technical QA | `node tools/reel/qa.mjs out.mp4 --out <dir> --cuts 160,572` |

Words marked `guess` were interpolated, usually numbers and brand names. Check them by ear.

Whisper `small` takes several minutes per minute of voice here, so run it in the background. The result is cached in `<name>.heard.json`. Without `--text` the on-screen spelling is whatever Whisper heard. On a Fish Audio voiceover the script is required for brand names and numbers.

## Words on the voice

`VoiceLine` from `src/editorial/kit.tsx`, fed by `voiceWords(timed, from, to, accents)`. Each word appears as it is spoken, and the layout does not shift as words arrive. Use it where the phrase itself is the picture. Keep `Headline` where a statement must be read in one go.

After the last word of a phrase, hold it at least 1.5 s or until the next phrase. This is the Reading Hold for this technique.

## One accent per phrase

Pick one word or short phrase, in this order: number, money or date; then a name or brand; then the evaluative word; then the core of the statement. Function words are never the accent. A turn ("not X but Y") uses a different device, such as a stamp or a strike-through, not only size.

## Nothing vanishes early

While the next phrase continues a thought (a list, an object and its result, cause and effect), the previous element stays: wrap it in `Recede` with `mode="back"`, `"left"`, `"right"` or `"up"`. Remove elements fully only when the thought changes, which is a new scene.
`mode="up"` moves an element about 230 px higher: start it low enough to clear the brand pill and the top safe area.

## Literal picture

The object names the thought: brand to logo, time to clock, money to banknotes. One-step metaphors are fine for abstractions. Evaluations and emotions go without a picture, type only.

The picture must belong to the video's world. LeadUX videos are about AI and automation, so the first choice is the real work: screen recordings and screenshots of the author's bots, agents, Claude Code, automations; then a phone or laptop showing that work (`Phone` and typeset screens in Remotion); then the author's stickers. Household metaphors for abstract verbs (puzzle for "break down", screwdriver for "tool", clock for "time") read as stock and off-topic: do not use them. If no real material exists, ask the author for screen recordings before generating objects.

## Sound

`MusicBed` sits 10-18 dB under the voice (volume about 0.10-0.20). Before a key phrase, let it fall with `drops={[[fall, return]]}` and put `<Sfx kind="thud" at={return}/>` on the return. Fade out with `fadeOutAt` about 1.5 s before the end. No sound on each word's appearance. Procedural music is simpler than a real track: tell the user when it is used. SFX provenance: `public/sfx/SOURCES.md`.

## Storyboard

`storyboard.json` holds one entry per scene with the frame where the scene is fully assembled. Review the stills and sheet yourself, then show them to the user with phrase, idea, accent and visual for each scene. Wait for agreement before full animation unless the user waived it.

## Ladder look

White hero scene, black pause scene with one short phrase, corner `Blades`, `TypeLine` above staggered `Ladder` lines, one realistic object per scene. Example: `src/ClaudeBanRuV2Composition.tsx`. Keep the accent word on screen at least 1 s after it is spoken, and check this on the 1 fps sheet: stills do not show it.
