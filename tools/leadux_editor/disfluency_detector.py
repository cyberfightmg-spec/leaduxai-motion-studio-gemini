import json
import re
import subprocess
import time
from pathlib import Path
from typing import Dict, Any, List, Optional
from .config import PROJECTS_DIR
from .whisper_transcriber import transcribe_project

COMMON_RUSSIAN_FILLERS = {
    "ээ", "эээ", "мм", "ммм", "ну", "короче", "в общем", "типа", "как бы", "собственно", "вот", "значит"
}

def clean_token(token: str) -> str:
    return re.sub(r"[^\w\s-]", "", token).lower().strip()

def detect_disfluencies(project_id: str) -> Dict[str, Any]:
    project_dir = PROJECTS_DIR / project_id
    words_file = project_dir / "words.json"
    transcript_file = project_dir / "transcript.json"

    if not words_file.exists():
        raise FileNotFoundError(f"Transcript words not found for project: {project_id}. Run transcribe first.")

    with open(words_file, "r", encoding="utf-8") as f:
        words = json.load(f)

    with open(transcript_file, "r", encoding="utf-8") as f:
        transcript = json.load(f)

    candidates = []
    cand_id = 1

    # 1. Detect immediate repetitions (e.g. "мы мы", "это это")
    for i in range(len(words) - 1):
        w1 = words[i]
        w2 = words[i + 1]
        t1 = clean_token(w1["word"])
        t2 = clean_token(w2["word"])

        # Check repetition if not empty and length > 1
        if t1 and t1 == t2 and len(t1) >= 2:
            gap = w2["start"] - w1["end"]
            if gap < 0.6:  # Immediate stutter/repetition
                # Extract surrounding context
                start_ctx = max(0, i - 3)
                end_ctx = min(len(words), i + 5)
                context_str = " ".join(w["word"] for w in words[start_ctx:end_ctx])
                
                candidates.append({
                    "id": f"DISF_{cand_id:02d}",
                    "type": "repetition",
                    "text": f"{w1['word']} {w2['word']}",
                    "cut_start": w1["start"],
                    "cut_end": w1["end"],  # By default propose cutting the first repeated word
                    "duration": round(w1["end"] - w1["start"], 2),
                    "confidence": 0.85,
                    "context": f"...{context_str}...",
                    "status": "suggested",
                    "reason": f"Повтор слова '{t1}' с интервалом {gap:.2f}с"
                })
                cand_id += 1

    # 2. Detect filler words and pauses
    for i, w in enumerate(words):
        t = clean_token(w["word"])
        if t in COMMON_RUSSIAN_FILLERS:
            # Check if isolated by small pause
            prev_gap = (w["start"] - words[i - 1]["end"]) if i > 0 else 0.5
            next_gap = (words[i + 1]["start"] - w["end"]) if i < len(words) - 1 else 0.5

            if prev_gap > 0.15 or next_gap > 0.15:
                start_ctx = max(0, i - 2)
                end_ctx = min(len(words), i + 3)
                context_str = " ".join(item["word"] for item in words[start_ctx:end_ctx])

                candidates.append({
                    "id": f"DISF_{cand_id:02d}",
                    "type": "filler_word",
                    "text": w["word"],
                    "cut_start": max(0.0, w["start"] - 0.05),
                    "cut_end": w["end"] + 0.05,
                    "duration": round(w["end"] - w["start"] + 0.1, 2),
                    "confidence": 0.70,
                    "context": f"...{context_str}...",
                    "status": "suggested",
                    "reason": f"Слово-паразит/заминка '{t}' в паузе"
                })
                cand_id += 1

    report = {
        "project_id": project_id,
        "analyzed_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "total_words_analyzed": len(words),
        "candidates_count": len(candidates),
        "notice": "Распознавание оговорок является вероятностным. Требуется подтверждение перед удалением.",
        "candidates": candidates
    }

    # Save JSON report
    with open(project_dir / "disfluency_candidates.json", "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    # Save human-readable Markdown report
    md_lines = [
        f"# Отчёт по оговоркам и повторам: {project_id}",
        f"**Дата анализа:** {report['analyzed_at']}",
        f"**Всего слов в транскрипте:** {len(words)}",
        f"**Найдено кандидатов:** {len(candidates)}",
        "",
        "> [!IMPORTANT]",
        "> Алгоритмический поиск оговорок носит рекомендательный характер. Никакие слова не вырезаются автоматически без явного подтверждения оператором или агентом.",
        "",
        "| ID | Тип | Текст | Таймкод | Длительность | Контекст | Уверенность |",
        "|---|---|---|---|---|---|---|"
    ]

    for c in candidates:
        md_lines.append(
            f"| `{c['id']}` | {c['type']} | **{c['text']}** | {c['cut_start']:.2f}s – {c['cut_end']:.2f}s | {c['duration']}s | *{c['context']}* | {int(c['confidence']*100)}% |"
        )

    with open(project_dir / "disfluency_report.md", "w", encoding="utf-8") as f:
        f.write("\n".join(md_lines))

    return report

def apply_disfluency_cuts(project_id: str, approved_ids: List[str]) -> Dict[str, Any]:
    """Cuts only the explicitly approved disfluencies."""
    project_dir = PROJECTS_DIR / project_id
    cand_file = project_dir / "disfluency_candidates.json"
    if not cand_file.exists():
        raise FileNotFoundError(f"No disfluency candidates found: {cand_file}")

    with open(cand_file, "r", encoding="utf-8") as f:
        report = json.load(f)

    with open(project_dir / "project.json", "r", encoding="utf-8") as f:
        meta = json.load(f)

    approved = [c for c in report["candidates"] if c["id"] in approved_ids]
    if not approved:
        return {"status": "no_edits", "message": "No matching approved candidates to cut."}

    # Sort cut segments by start time
    approved.sort(key=lambda x: x["cut_start"])

    current_video = Path(meta["current_video"])
    total_duration = meta["current_duration"]

    # Calculate keep intervals
    keep_intervals = []
    cursor = 0.0
    for cut in approved:
        c_start = cut["cut_start"]
        c_end = cut["cut_end"]
        if c_start > cursor:
            keep_intervals.append((cursor, c_start))
        cursor = max(cursor, c_end)

    if cursor < total_duration:
        keep_intervals.append((cursor, total_duration))

    # Cut and concatenate with ffmpeg
    filter_complex = []
    concat_inputs = []
    for idx, (s, e) in enumerate(keep_intervals):
        filter_complex.append(f"[0:v]trim=start={s:.3f}:end={e:.3f},setpts=PTS-STARTPTS[v{idx}];")
        filter_complex.append(f"[0:a]atrim=start={s:.3f}:end={e:.3f},asetpts=PTS-STARTPTS[a{idx}];")
        concat_inputs.append(f"[v{idx}][a{idx}]")

    n = len(keep_intervals)
    filter_complex.append(f"{''.join(concat_inputs)}concat=n={n}:v=1:a=1[outv][outa]")

    output_video = project_dir / f"video_disfluency_cut_{int(time.time())}.mp4"
    cmd = [
        "ffmpeg", "-v", "error", "-y",
        "-i", str(current_video),
        "-filter_complex", "".join(filter_complex),
        "-map", "[outv]", "-map", "[outa]",
        "-c:v", "libx264", "-crf", "19", "-preset", "fast",
        "-c:a", "aac", "-b:a", "192k",
        str(output_video)
    ]

    subprocess.run(cmd, check=True)

    # Update metadata
    meta["current_video"] = str(output_video)
    from .importer import probe_file
    probe_new = probe_file(output_video)
    meta["current_duration"] = probe_new["duration"]
    meta["status"] = "disfluencies_applied"

    with open(project_dir / "project.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)

    # Re-transcribe for 100% accurate alignment
    transcribe_project(project_id, language="ru")

    return {
        "status": "success",
        "cuts_applied": len(approved),
        "cut_ids": approved_ids,
        "new_duration": probe_new["duration"],
        "output_video": str(output_video)
    }
