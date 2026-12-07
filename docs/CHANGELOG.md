# Changelog — LeadUX Motion Avatar Engine

## [1.0.0] — 2026-12-04
### Добавлено
- Централизованный профиль цифрового аватара `config/avatar_profile.json` и загрузчик `tools/avatar_engine/avatar_profile.py`.
- Единый формат и валидатор раскадровки `tools/avatar_engine/schema.py` (непрерывность таймлайна, 5 типов сцен, 6 режимов размещения аватара, Safe Area).
- 10 настраиваемых шаблонов видео (`tools/avatar_engine/templates.py`).
- Семантический `AI Director` (`tools/avatar_engine/director.py`) с балансом Motion / Avatar+Hybrid / Sticker (по умолчанию 60/25/15).
- Модуль единой мастер-озвучки, пауз, субтитров и нарезки аудиофрагментов `tools/avatar_engine/voice_engine.py`.
- Универсальный `AvatarProvider` (`tools/avatar_engine/avatar_provider.py`): WaveSpeedAI InfiniteTalk, Kie.ai InfiniteTalk, Remote GPU Worker, Local InfiniteTalk (с preflight GPU), Local Author Video, Local Talking Cutout (WebM VP9 alpha), Disabled.
- Кэширование по SHA-256 (включая хэш аудио) и контроль бюджета `tools/avatar_engine/cache_budget.py`.
- Модуль темпорального удаления фона видео `tools/avatar_engine/matting_engine.py` (RVM ONNX, rembg+EMA, FFmpeg colorkey, portrait soft matte → WebM VP9 `yuva420p` + парная luma-маска MP4).
- Универсальный 7-слойный Remotion-композитор `LeaduxMotionAvatarComposition.tsx` и `AvatarLayer.tsx` (зарегистрирован аддитивно в `Root.tsx`).
- Локальный веб-интерфейс редактирования раскадровки `tools/avatar_engine/studio_server.py`.
- Автоматический QC `tools/avatar_engine/quality_control.py` и набор из 11 автотестов `tests/test_avatar_engine.py` (все 10 сценариев).
- Полная документация (`docs/PROJECT_AUDIT.md`, `RESEARCH.md`, `ARCHITECTURE.md`, `AVATAR_ENGINE.md`, `SCENE_FORMAT.md`, `INSTALLATION.md`, `TESTING.md`, `.env.example`, `README.md`).

### Сохранено без изменений
- Все существующие Remotion-композиции (`ScarcityClient`, `Effectuation`, `Mindstorming`, `LeaduxReels`, `Reel`, и др.), CLI `tools/leadux_editor/`, утилиты `tools/reel/` и библиотека стикеров автора.
- Создан бэкап исходного состояния `backups/leadux_pre_avatar_engine_20261204.tar.gz`.
