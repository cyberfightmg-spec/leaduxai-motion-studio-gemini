import json
import subprocess
from pathlib import Path
from typing import Dict, Any, List
import numpy as np
from faster_whisper import WhisperModel
from .config import PROJECTS_DIR

def extract_pcm_audio(video_path: Path) -> np.ndarray:
    """Extract 16kHz mono float32 audio via FFmpeg pipe (fast & zero pyav bugs)."""
    cmd = [
        "ffmpeg",
        "-v", "error",
        "-i", str(video_path),
        "-f", "s16le",
        "-acodec", "pcm_s16le",
        "-ar", "16000",
        "-ac", "1",
        "-"
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
    raw_pcm = np.frombuffer(proc.stdout, dtype=np.int16)
    float_audio = raw_pcm.astype(np.float32) / 32768.0
    return float_audio

def format_timestamp_srt(seconds: float) -> str:
    millis = int((seconds % 1) * 1000)
    seconds = int(seconds)
    minutes = seconds // 60
    hours = minutes // 60
    minutes = minutes % 60
    seconds = seconds % 60
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{millis:03d}"

def transcribe_project(
    project_id: str,
    language: str = "ru",
    model_size: str = "base"
) -> Dict[str, Any]:
    project_dir = PROJECTS_DIR / project_id
    if not project_dir.exists():
        raise FileNotFoundError(f"Project directory not found: {project_dir}")

    with open(project_dir / "project.json", "r", encoding="utf-8") as f:
        meta = json.load(f)

    video_file = Path(meta["current_video"])
    if not video_file.exists():
        raise FileNotFoundError(f"Video file not found: {video_file}")

    audio_array = extract_pcm_audio(video_file)

    # Load local cached Whisper model (zero internet required)
    model = WhisperModel(
        model_size,
        device="cpu",
        compute_type="int8",
        local_files_only=True
    )

    segments_gen, info = model.transcribe(
        audio_array,
        language=language,
        word_timestamps=True,
        beam_size=5,
        vad_filter=True,
        vad_parameters=dict(min_silence_duration_ms=500)
    )

    segments_list = []
    flat_words = []
    srt_lines = []
    srt_index = 1

    for seg in segments_gen:
        words_data = []
        if seg.words:
            for w in seg.words:
                cleaned_word = w.word.strip()
                word_entry = {
                    "word": cleaned_word,
                    "start": round(w.start, 2),
                    "end": round(w.end, 2),
                    "probability": round(w.probability, 2)
                }
                words_data.append(word_entry)
                flat_words.append(word_entry)

        seg_entry = {
            "id": seg.id,
            "start": round(seg.start, 2),
            "end": round(seg.end, 2),
            "text": seg.text.strip(),
            "words": words_data
        }
        segments_list.append(seg_entry)

        # Generate SRT block
        start_srt = format_timestamp_srt(seg.start)
        end_srt = format_timestamp_srt(seg.end)
        srt_lines.append(f"{srt_index}\n{start_srt} --> {end_srt}\n{seg.text.strip()}\n")
        srt_index += 1

    transcript_data = {
        "project_id": project_id,
        "language": info.language,
        "language_probability": round(info.language_probability, 2),
        "duration": round(info.duration, 2),
        "total_words": len(flat_words),
        "segments": segments_list
    }

    # Save transcript.json
    with open(project_dir / "transcript.json", "w", encoding="utf-8") as f:
        json.dump(transcript_data, f, indent=2, ensure_ascii=False)

    # Save words.json
    with open(project_dir / "words.json", "w", encoding="utf-8") as f:
        json.dump(flat_words, f, indent=2, ensure_ascii=False)

    # Save transcript.srt
    with open(project_dir / "subtitles.srt", "w", encoding="utf-8") as f:
        f.write("\n".join(srt_lines))

    # Update project.json
    meta["status"] = "transcribed"
    meta["transcript_summary"] = {
        "words_count": len(flat_words),
        "segments_count": len(segments_list),
        "language": info.language
    }
    with open(project_dir / "project.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)

    return transcript_data
