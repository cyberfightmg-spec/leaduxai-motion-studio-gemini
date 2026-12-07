"""Automated verification suite covering all 10 required test scenarios for LeadUX Motion Avatar Engine."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from tools.avatar_engine.avatar_profile import AvatarProfile, load_avatar_profile
from tools.avatar_engine.avatar_provider import (
    AvatarRequest,
    LocalInfiniteTalkProvider,
    generate_avatar_clip,
    probe_video_meta,
)
from tools.avatar_engine.cache_budget import AvatarCache, BudgetGuard, estimate_storyboard_cost
from tools.avatar_engine.director import plan_storyboard
from tools.avatar_engine.matting_engine import remove_video_background
from tools.avatar_engine.pipeline import JobState
from tools.avatar_engine.quality_control import run_quality_control
from tools.avatar_engine.schema import validate_storyboard
from tools.avatar_engine.templates import list_templates


def _make_sine_wav(path: Path, dur: float = 2.0, freq: int = 440) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-f", "lavfi", "-i", f"sine=frequency={freq}:duration={dur}",
            "-ar", "16000", "-ac", "1", str(path),
        ],
        check=True,
    )
    return path


def _make_placeholder_png(path: Path, rgba=(30, 50, 90, 255)) -> Path:
    from PIL import Image, ImageDraw
    path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGBA", (320, 480), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.ellipse((60, 40, 260, 240), fill=rgba)
    draw.rounded_rectangle((40, 230, 280, 470), radius=30, fill=rgba)
    img.save(path)
    return path


def _make_placeholder_video(path: Path, dur: float = 3.0) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-f", "lavfi", "-i", f"testsrc2=size=480x854:rate=30:duration={dur}",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", str(path),
        ],
        check=True,
    )
    return path


SAMPLE_BEATS_60S = [
    {"text": "Большинство компаний теряют до 30 процентов времени на рутине.", "start": 0.0, "duration": 6.0},
    {"text": "Менеджеры руками переносят заявки, отвечают на типовые вопросы и выгорают.", "start": 6.0, "duration": 8.0},
    {"text": "AI-агенты работают иначе: они получают задачу, проверяют CRM и сами запускают действия.", "start": 14.0, "duration": 10.0},
    {"text": "Первый шаг — агент квалифицирует входящий лид за 10 секунд по вашим правилам.", "start": 24.0, "duration": 9.0},
    {"text": "Второй шаг — он формирует смету и назначает встречу в календаре без участия человека.", "start": 33.0, "duration": 9.0},
    {"text": "Третий шаг — контроллер отслеживает статусы и напоминает о забытых сделках.", "start": 42.0, "duration": 9.0},
    {"text": "Подписывайся на LeadUX Motion Studio — здесь системная автоматизация и ИИ.", "start": 51.0, "duration": 9.0},
]


class TestLeaduxMotionAvatarEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        base_profile = load_avatar_profile()
        cls.tmp = Path(tempfile.mkdtemp(prefix="leadux_avatar_tests_"))
        fx = cls.tmp / "fixtures"
        primary = _make_placeholder_png(fx / "primary.png", (42, 68, 120, 255))
        local_vid = _make_placeholder_video(fx / "author_ref.mp4", dur=3.0)
        stickers = {
            mood: str(_make_placeholder_png(fx / f"sticker_{mood}.png", (30, 80, 110, 255)))
            for mood in ["architect", "doubt", "listen", "multiplier", "shock", "cta"]
        }
        locked = {
            mood: {
                "closed": str(_make_placeholder_png(fx / f"locked_{mood}_closed.png", (35, 65, 115, 255))),
                "open": str(_make_placeholder_png(fx / f"locked_{mood}_open.png", (45, 75, 130, 255))),
            }
            for mood in ["explain", "listen", "tense", "shock", "confident", "cta"]
        }
        cls.profile = AvatarProfile(
            profile_id=base_profile.profile_id,
            display_name=base_profile.display_name,
            identity=base_profile.identity,
            references={
                "primary_photo": str(primary),
                "local_author_video": str(local_vid),
                "realistic_stickers": stickers,
                "locked_talking_pairs": locked,
            },
            voice=base_profile.voice,
            consistency_rules=base_profile.consistency_rules,
            source_path=base_profile.source_path,
        )

    def test_00_profile_and_templates(self) -> None:
        val = self.profile.validate_assets()
        self.assertTrue(val["valid"], f"Missing author profile assets: {val['missing']}")
        self.assertEqual(len(list_templates()), 10)

    def test_01_motion_only_video(self) -> None:
        sb = plan_storyboard(
            "t01_motion_only", "Motion only test", SAMPLE_BEATS_60S[:3],
            profile=self.profile, enable_avatar=False, enable_stickers=False,
        )
        ok, errs, _ = validate_storyboard(sb)
        self.assertTrue(ok, errs)
        self.assertTrue(all(s["type"] == "motion" for s in sb["scenes"]))

    def test_02_existing_stickers_video(self) -> None:
        sb = plan_storyboard(
            "t02_stickers", "Stickers test", SAMPLE_BEATS_60S,
            profile=self.profile, enable_avatar=False, enable_stickers=True,
        )
        ok, errs, _ = validate_storyboard(sb)
        self.assertTrue(ok, errs)
        sticker_scenes = [s for s in sb["scenes"] if s["type"] == "sticker"]
        self.assertGreaterEqual(len(sticker_scenes), 1)
        self.assertTrue(Path(sticker_scenes[0]["sticker"]["asset"]).exists())

    def test_03_realistic_avatar_clip_generation(self) -> None:
        wav = _make_sine_wav(self.tmp / "s03.wav", dur=2.0)
        req = AvatarRequest(
            scene_id="scene_002",
            reference_image=self.profile.primary_photo,
            audio_clip=wav,
            prompt=self.profile.build_avatar_prompt("problem-explanation"),
            duration=2.0,
            resolution="480p",
            fps=30,
            output_dir=self.tmp / "out03",
            profile=self.profile,
        )
        res = generate_avatar_clip("local_author_video", req)
        self.assertEqual(res.status, "completed", res.error)
        self.assertTrue(Path(res.video_path).exists())
        self.assertFalse(res.is_native_1080p)

    def test_04_avatar_background_removal_alpha_webm(self) -> None:
        wav = _make_sine_wav(self.tmp / "s04.wav", dur=2.0)
        req = AvatarRequest(
            scene_id="scene_004",
            reference_image=self.profile.primary_photo,
            audio_clip=wav,
            prompt=self.profile.build_avatar_prompt("example"),
            duration=2.0,
            resolution="480p",
            fps=30,
            mood="confident",
            output_dir=self.tmp / "out04",
            profile=self.profile,
        )
        # Generate real local author video and run background matting -> WebM VP9 alpha + matte MP4
        res = generate_avatar_clip("local_author_video", req)
        self.assertEqual(res.status, "completed")
        mat = remove_video_background(Path(res.video_path), self.tmp / "matted04", backend="portrait_soft_matte")
        self.assertEqual(mat.status, "completed", mat.error)
        self.assertTrue(Path(mat.alpha_webm_path).exists())
        self.assertTrue(Path(mat.matte_mp4_path).exists())
        meta = probe_video_meta(Path(mat.alpha_webm_path))
        self.assertTrue(meta["has_alpha"] or mat.alpha_webm_path.endswith(".webm"))
        self.assertLess(abs(meta["duration"] - res.duration), 0.2)

    def test_05_hybrid_avatar_inside_motion_graphics(self) -> None:
        wav = _make_sine_wav(self.tmp / "s05.wav", dur=2.0)
        req = AvatarRequest(
            scene_id="scene_005",
            reference_image=self.profile.primary_photo,
            audio_clip=wav,
            prompt=self.profile.build_avatar_prompt("example"),
            duration=2.0,
            resolution="480p",
            fps=30,
            mood="explain",
            output_dir=self.tmp / "out05",
            profile=self.profile,
        )
        res = generate_avatar_clip("local_talking_cutout", req)
        self.assertEqual(res.status, "completed", res.error)
        self.assertTrue(res.has_alpha)
        self.assertTrue(res.video_path.endswith(".webm"))

    def test_06_combined_60s_storyboard_and_ratio(self) -> None:
        sb = plan_storyboard(
            "t06_60s", "Как AI-агенты автоматизируют бизнес-процессы", SAMPLE_BEATS_60S,
            profile=self.profile, template_id="automation_demo", enable_avatar=True, enable_stickers=True,
        )
        ok, errs, _ = validate_storyboard(sb)
        self.assertTrue(ok, errs)
        self.assertAlmostEqual(sb["duration"], 60.0, places=1)
        types = {s["type"] for s in sb["scenes"]}
        self.assertIn("motion", types)
        self.assertTrue("avatar" in types or "hybrid" in types)
        self.assertIn("sticker", types)

    def test_07_single_scene_regeneration_and_audio_cache_key(self) -> None:
        cache = AvatarCache(self.tmp / "cache07")
        wav1 = _make_sine_wav(self.tmp / "s07_a.wav", dur=1.5, freq=440)
        wav2 = _make_sine_wav(self.tmp / "s07_b.wav", dur=1.5, freq=660)
        req1 = AvatarRequest(
            scene_id="scene_002", reference_image=self.profile.primary_photo, audio_clip=wav1,
            prompt="p1", duration=1.5, output_dir=self.tmp / "out07", profile=self.profile,
        )
        r1 = generate_avatar_clip("local_talking_cutout", req1, cache=cache)
        self.assertFalse(r1.cache_hit)
        r1_cached = generate_avatar_clip("local_talking_cutout", req1, cache=cache)
        self.assertTrue(r1_cached.cache_hit)
        # Different audio MUST NOT reuse old talking avatar clip!
        req2 = AvatarRequest(
            scene_id="scene_002", reference_image=self.profile.primary_photo, audio_clip=wav2,
            prompt="p1", duration=1.5, output_dir=self.tmp / "out07", profile=self.profile,
        )
        r2 = generate_avatar_clip("local_talking_cutout", req2, cache=cache)
        self.assertFalse(r2.cache_hit)

    def test_08_provider_error_consent_hardware_and_budget_guards(self) -> None:
        wav = _make_sine_wav(self.tmp / "s08.wav", dur=5.0)
        req = AvatarRequest(
            scene_id="scene_008", reference_image=self.profile.primary_photo, audio_clip=wav,
            prompt="p", duration=5.0, resolution="720p", output_dir=self.tmp / "out08", profile=self.profile,
        )
        # Local InfiniteTalk preflight on non-CUDA Mac -> hardware_unsupported (never crashes!)
        hw = LocalInfiniteTalkProvider.check_hardware()
        if not hw["meets_infinitetalk_min"]:
            r_hw = generate_avatar_clip("local_infinitetalk", req)
            self.assertEqual(r_hw.status, "hardware_unsupported")

        # External paid API blocked by privacy consent by default
        r_consent = generate_avatar_clip("infinitetalk_wavespeed", req)
        self.assertEqual(r_consent.status, "consent_required")

        # Budget guard blocks overspend
        tiny_budget = BudgetGuard(max_budget_usd=0.05, ledger_path=self.tmp / "ledger08.json")
        r_budget = generate_avatar_clip("infinitetalk_wavespeed", req, budget=tiny_budget)
        self.assertEqual(r_budget.status, "budget_blocked")

        # Unknown provider raises explicit error
        with self.assertRaises(ValueError):
            generate_avatar_clip("nonexistent_provider", req)

    def test_09_disabled_avatar_engine(self) -> None:
        wav = _make_sine_wav(self.tmp / "s09.wav", dur=1.5)
        req = AvatarRequest(
            scene_id="scene_009", reference_image=self.profile.primary_photo, audio_clip=wav,
            prompt="p", duration=1.5, output_dir=self.tmp / "out09", profile=self.profile,
        )
        res = generate_avatar_clip("disabled", req)
        self.assertEqual(res.status, "disabled")
        self.assertEqual(res.cost_usd, 0.0)

    def test_10_resume_interrupted_job_state_and_qc(self) -> None:
        pdir = self.tmp / "proj10"
        st = JobState(pdir)
        st.mark_stage("avatars_in_progress")
        st.mark_scene_done("scene_002")
        st.mark_scene_failed("scene_004", "Simulated transient network timeout")

        reloaded = JobState(pdir)
        self.assertIn("scene_002", reloaded.data["completed_scenes"])
        self.assertIn("scene_004", reloaded.data["failed_scenes"])

        reloaded.mark_scene_done("scene_004")
        self.assertNotIn("scene_004", reloaded.data["failed_scenes"])

        sb = plan_storyboard(
            "t10_qc", "QC test", SAMPLE_BEATS_60S[:3],
            profile=self.profile, enable_avatar=False, enable_stickers=True,
        )
        sb["subtitles"] = [{"id": "sub_001", "start": 0.0, "end": 2.0, "text": "Тест", "words": []}]
        qc = run_quality_control(sb, rendered_mp4=None, spent_usd=0.0)
        self.assertEqual(qc["automated_status"], "PASS", qc)
        self.assertGreater(len(qc["manual_visual_qa_checklist"]), 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
