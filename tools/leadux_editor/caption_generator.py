import json
from pathlib import Path
from typing import Dict, Any, List
from .config import PROJECTS_DIR, SAFE_AREA, COLORS, TARGET_WIDTH, TARGET_HEIGHT

def group_words_into_phrases(words: List[Dict[str, Any]], max_words: int = 3, max_chars: int = 22) -> List[Dict[str, Any]]:
    phrases = []
    current_phrase_words = []
    current_char_count = 0

    for w in words:
        w_text = w["word"].strip()
        if not w_text:
            continue

        would_exceed_words = len(current_phrase_words) >= max_words
        would_exceed_chars = (current_char_count + len(w_text) + 1) > max_chars
        has_punctuation_pause = current_phrase_words and any(current_phrase_words[-1]["word"].endswith(p) for p in [".", "!", "?", ",", ";", ":"])

        if (would_exceed_words or would_exceed_chars or has_punctuation_pause) and current_phrase_words:
            start_t = current_phrase_words[0]["start"]
            end_t = current_phrase_words[-1]["end"]
            full_text = " ".join(item["word"] for item in current_phrase_words)
            phrases.append({
                "id": f"phrase_{len(phrases)+1:03d}",
                "start": start_t,
                "end": end_t,
                "duration": round(end_t - start_t, 2),
                "text": full_text.upper(),
                "words": current_phrase_words
            })
            current_phrase_words = []
            current_char_count = 0

        current_phrase_words.append(w)
        current_char_count += len(w_text) + 1

    if current_phrase_words:
        start_t = current_phrase_words[0]["start"]
        end_t = current_phrase_words[-1]["end"]
        full_text = " ".join(item["word"] for item in current_phrase_words)
        phrases.append({
            "id": f"phrase_{len(phrases)+1:03d}",
            "start": start_t,
            "end": end_t,
            "duration": round(end_t - start_t, 2),
            "text": full_text.upper(),
            "words": current_phrase_words
        })

    return phrases

def generate_ass_subtitles(phrases: List[Dict[str, Any]], output_ass_path: Path):
    """
    Generates Advanced SubStation Alpha (.ass) subtitles with:
    - 1080x1920 layout
    - Bold modern grotesque typography
    - Word-level active karaoke highlight (#15935D brand green)
    - High contrast white text with dark outline for 100% legibility on any video
    - Respects Safe Area (MarginV = 320px from bottom)
    """
    def to_ass_time(sec: float) -> str:
        h = int(sec // 3600)
        m = int((sec % 3600) // 60)
        s = int(sec % 60)
        cs = int((sec % 1) * 100)
        return f"{h}:{m:02d}:{s:02d}.{cs:02d}"

    # Convert hex #15935D to ASS BGR &H005D9315&
    # Base text color White &H00FFFFFF&, Outline Black &H00170F0B&, Highlight Green &H005D9315&
    header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,66,&H00FFFFFF,&H005D9315,&H00170F0B,&H80000000,-1,0,0,0,100,100,1,0,1,6,3,2,72,72,320,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events = []
    for ph in phrases:
        p_start = to_ass_time(ph["start"])
        p_end = to_ass_time(ph["end"])

        # Create karaoke tagged text (\k<centiseconds>)
        karaoke_parts = []
        for w in ph["words"]:
            w_dur_cs = max(1, int((w["end"] - w["start"]) * 100))
            karaoke_parts.append(f"{{\\k{w_dur_cs}}}{w['word'].upper()} ")

        line_text = "".join(karaoke_parts).strip()
        events.append(f"Dialogue: 0,{p_start},{p_end},Default,,0,0,0,,{line_text}")

    content = header + "\n".join(events)
    with open(output_ass_path, "w", encoding="utf-8") as f:
        f.write(content)

def build_captions_for_project(project_id: str) -> Dict[str, Any]:
    project_dir = PROJECTS_DIR / project_id
    words_file = project_dir / "words.json"
    if not words_file.exists():
        raise FileNotFoundError(f"words.json not found for project: {project_id}")

    with open(words_file, "r", encoding="utf-8") as f:
        words = json.load(f)

    phrases = group_words_into_phrases(words, max_words=3, max_chars=22)

    # Save phrases.json
    with open(project_dir / "captions.json", "w", encoding="utf-8") as f:
        json.dump(phrases, f, indent=2, ensure_ascii=False)

    # Generate ASS subtitles for burning in
    ass_path = project_dir / "captions.ass"
    generate_ass_subtitles(phrases, ass_path)

    # Update timeline.json
    timeline_file = project_dir / "timeline.json"
    if timeline_file.exists():
        with open(timeline_file, "r", encoding="utf-8") as f:
            timeline = json.load(f)
        timeline["captions"] = phrases
        with open(timeline_file, "w", encoding="utf-8") as f:
            json.dump(timeline, f, indent=2, ensure_ascii=False)

    return {
        "status": "success",
        "phrases_count": len(phrases),
        "captions_json": str(project_dir / "captions.json"),
        "captions_ass": str(ass_path)
    }
