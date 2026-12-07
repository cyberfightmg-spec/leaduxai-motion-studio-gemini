# Project Audit — LeadUX Motion Studio

Дата аудита: `2026-12-04`  
Рабочая директория: `<project-root>`  
Резервная копия до изменений: `backups/leadux_pre_avatar_engine_20261204.tar.gz` (`67 KB`, содержит `AGENTS.md`, `tools/`, `remotion/src/Root.tsx`, `package.json`).

---

## 1. Аппаратные характеристики машины

| Параметр | Фактическое значение (проверено командами системы) |
|---|---|
| **ОС** | macOS 13.7.8 (Ventura, Build `22H730`), архитектура `x86_64` |
| **Процессор** | Intel Core i7-7660U @ 2.50 GHz (2 физ. ядра / 4 потока) |
| **Оперативная память (RAM)** | 16 GB (`17 179 869 184` байт) |
| **Видеокарта (GPU)** | Intel Iris Plus Graphics 640 (встроенная, Intel) |
| **VRAM** | 1536 MB (1.5 GB, динамическая) |
| **Аппаратное ускорение** | Metal 3 (macOS), **NVIDIA CUDA отсутствует**, **Apple Silicon MPS отсутствует** |
| **Свободное место на диске** | 186 GiB свободно из 466 GiB (`59%` занято) |
| **Среды выполнения** | Node.js `v24.16.0`, npm `11.13.0`, Python `3.12.13` (`.venv`), FFmpeg `8.0` (с `libx264`, `libx265`, `libvpx-vp9`, `prores_ks`, `qtrle`, `libass`, `videotoolbox`) |

**Ключевой аппаратный вывод:**  
Локальный инференс тяжёлых диффузионных видеомоделей на базе Wan2.1 14B / InfiniteTalk (требующих NVIDIA CUDA с ≥ 12–24 GB VRAM, минимум ~8–10 GB в 4-bit/offload) **невозможен на текущем оборудовании** (Intel Iris Plus 640, 1.5 GB VRAM, нет CUDA).  
При этом локально **полноценно работают**:
- Remotion 4.0.520 (Chromium + React/TypeScript),
- FFmpeg 8.0 (включая `libvpx-vp9` с `yuva420p` alpha, `prores_ks` ProRes 4444 alpha, `alphamerge`, `chromakey`, `loudnorm`),
- `faster-whisper 1.2.1` (CTranslate2) и `openai-whisper`,
- `onnxruntime 1.23.2`, `opencv-python-headless 4.9.0.80`, `rembg 2.0.59`, `torch 2.2.2` (CPU),
- Fish Audio TTS (API-ключ настроен в `.env`) и `edge-tts 7.3.1`.

---

## 2. Аудит архитектуры и технологического стека

Проект представляет собой гибридную локальную студию автоматизированного видеопроизводства из трёх основных слоёв:

1. **Движок моушен-графики и композитинга (`remotion/`)**:
   - **Стек:** TypeScript 5.9, React 19.2, Remotion `4.0.520`, Tailwind CSS v4, `@remotion/transitions`, `@remotion/captions`, `@remotion/media-utils`, `@remotion/paths`, `@remotion/layout-utils`, `@remotion/google-fonts`, `@remotion/three`.
   - **Готовые библиотеки:** `src/editorial/kit.tsx`, `src/TactileEditorialKit.tsx`, `src/layers.tsx`, `src/Captions.tsx`, `src/fonts.ts` (Inter, Montserrat, Neucha, PT Mono, PT Serif, Oswald, Caveat — полная кириллица).
   - **Готовые композиции:** `Reel` (декларативная схема `timeline-types.ts`), `LeaduxReels` (видео + стикеры + субтитры), `Effectuation`, `Mindstorming`, `ScarcityClient`, `ClaudeBanRuV2`, `VoxSlide` и др.
2. **CLI-редактор и постобработка (`tools/leadux_editor/` и `tools/reel/`)**:
   - `tools/leadux_editor/`: `cli.py`, `importer.py`, `whisper_transcriber.py`, `auto_cutter.py` (Auto-Editor), `disfluency_detector.py`, `caption_generator.py` (ASS + JSON), `stickers.py`, `timeline_manager.py`, `preview_generator.py`, `renderer.py` (FFmpeg).
   - `tools/reel/`: `finish.mjs` (`yuv420p`, `-17 LUFS`), `qa.mjs` (проверка длительности, скачков кадров, LUFS, 1fps контакт-лист, спектрограмма), `music.mjs` (процедурная музыка), `words.py` (пословные тайминги Whisper + `silencedetect`).
3. **Пайплайн Aphelia (`aphelia/`)**:
   - Имеет собственный `.git`, виртуальное окружение `aphelia/.venv` (`torch 2.2.2`, `rembg 2.0.59`, `opencv-python-headless`, `onnxruntime`), скрипты озвучки (`voice.py`), вырезки (`cutout.py`), таймлайнов (`timeline.py`), каталог 186 SFX и 6 BGM.
4. **Существующие медиа-активы автора**:
   - Портретный референс автора: `remotion/public/assets/author_face_reference.png` (2.0 MB).
   - Реалистичные стикеры с белой обводкой: `remotion/public/assets/realistic/` (10 PNG) и 6 pixel-locked пар `закрытый/открытый рот` в `realistic/locked/` (`explain`, `listen`, `tense`, `shock`, `confident`, `cta`).
   - Семантические и 3D-стикеры: `assets/leadux-stickers/`.
   - Исходное видео автора: `input/author_reference.mov` (`720×1280`, 30 fps, `74.17s`).
   - Голосовой профиль: Fish Audio API (`YOUR_FISH_AUDIO_VOICE_ID`, ключ в `.env`) + `edge-tts` как локальный бесплатный резерв.
   - Контрольный базовый ролик для сравнения: `dist/scarcity_client_silence_leadux.mp4` (`1080×1920`, 30 fps, `65.9s`, `-17.3 LUFS`, статус `PASS`).

---

## 3. Сводная матрица аудита компонентов

| Компонент | Уже существует | Работает | Требует доработки | Необходимо создать |
|---|---|---|---|---|
| **Motion Graphics Engine (Remotion 4)** | Да (`remotion/`) | Да (`ScarcityClient`, `Effectuation`, `editorial/kit.tsx`) | Добавить поддержку `AVATAR` и `HYBRID` слоёв с альфа-каналом | Композитор `AvatarMotionComposition.tsx` и `AvatarLayer.tsx` (6 режимов размещения) |
| **Sticker Engine** | Да (`realistic/`, `realistic/locked/`, `assets/leadux-stickers/`) | Да (проверено в `ScarcityClient`) | Унифицировать адресацию через единый профиль автора | — |
| **Voice Engine (единая дорожка)** | Да (`generate_fish_dud.py`, `aphelia/scripts/voice.py`, `edge-tts`) | Да (Fish Audio ключ активен; `edge-tts` работает) | Объединить в модульный сервис: синтез → паузы → тайминги → нарезка аудио-клипов для сцен аватара | Модуль `tools/avatar_engine/voice_engine.py` |
| **Subtitle & Timing Engine** | Да (`tools/reel/words.py`, `caption_generator.py`, `Captions.tsx`) | Да (`faster-whisper`, `silencedetect`, ASS/JSON) | Синхронизация субтитров поверх `MOTION` / `AVATAR` / `HYBRID` с защитой Safe Area | Единый генератор субтитров и таймлайн-валидатор |
| **Render & Post-Process Engine** | Да (Remotion CLI + `tools/reel/finish.mjs` + FFmpeg 8.0) | Да (`yuv420p`, `-17 LUFS`, VP9/ProRes кодеки доступны) | Поддержка частичной перегенерации сцен и возобновления рендера | Менеджер рендера с кэшем сцен и контролем бюджета |
| **Quality Control (QA)** | Частично (`tools/reel/qa.mjs` — LUFS, скачки кадров, контакт-лист) | Да | Расширить проверками: битые файлы, чёрные кадры, разрывы/пересечения сцен, альфа-канал, бюджет, Safe Area | Модуль `tools/avatar_engine/quality_control.py` |
| **AI Director (режиссура)** | Нет (ручной сценарий + `SCRIPT_FORMULA.md`) | — | — | Модуль `tools/avatar_engine/director.py` (анализ сценария, 60/25/15 баланс, 10 шаблонов, JSON-раскадровка) |
| **Avatar Profile (профиль автора)** | Частично (разрозненные файлы PNG и voice ID) | — | — | Централизованный `config/avatar_profile.json` + валидатор идентичности |
| **Avatar Engine (провайдеры InfiniteTalk / API / Worker / Local)** | Нет | — | — | Модуль `tools/avatar_engine/avatar_provider.py` (WaveSpeed, Kie.ai, Remote GPU Worker, Local GPU preflight, Disabled, Local Talking-Sticker fallback + хэш-кэш и лимит бюджета) |
| **Video Matting Engine (удаление фона видео)** | Частично (`rembg` только для статичных PNG) | Для PNG да; для видео нет | — | Модуль `tools/avatar_engine/matting_engine.py` (темпорально сглаженный ONNX/RVM/rembg/FFmpeg pipeline → WebM VP9 alpha + luma-matte MP4) |
| **UI / Interactive Studio** | Частично (только CLI `tools/leadux_editor/cli.py` + Remotion Studio) | CLI работает | — | Локальный веб-интерфейс управления раскадровкой, долей аватара, ценой, перегенерацией отдельной сцены (`tools/avatar_engine/studio_server.py`) |
| **Scene Schema & Validation** | Частично (`timeline-types.ts`, `projects/*/timeline.json`) | Да | Расширить типами `motion`/`sticker`/`avatar`/`hybrid`/`media` + строгий валидатор непрерывности | `tools/avatar_engine/schema.py` + `docs/SCENE_FORMAT.md` |

---

## 4. План внедрения (без поломки существующего стека)

1. Сохранить без изменений все существующие композиции Remotion, CLI `tools/leadux_editor/` и `tools/reel/`.
2. Создать модульный пакет **`tools/avatar_engine/`** (Python 3.12), объединяющий:
   - `avatar_profile.py` + `config/avatar_profile.json`
   - `schema.py` (единый формат раскадровки с валидацией покрытия 0..duration без разрывов)
   - `templates.py` (10 форматов роликов с правилами темпа и присутствия автора)
   - `director.py` (AI Director — распределение сцен по смыслу: Motion / Avatar / Hybrid / Sticker / Media)
   - `voice_engine.py` (единая мастер-дорожка, паузы, пословные тайминги, нарезка аудио-сегментов для аватара)
   - `avatar_provider.py` (универсальный интерфейс `AvatarProvider`: `infinitetalk_wavespeed`, `infinitetalk_kie`, `remote_worker`, `local_infinitetalk`, `local_talking_cutout`, `disabled` + кэширование по хэшу, бюджетные лимиты, ретраи, резюме)
   - `matting_engine.py` (темпорально сглаженный видео-маттинг: RVM ONNX / rembg+EMA temporal smoothing / FFmpeg colorkey → WebM VP9 `yuva420p` + парный luma-matte MP4 для 100% совместимости)
   - `quality_control.py` (автоматические проверки + чеклист ручного/визуального QA)
   - `pipeline.py` & `cli.py` (оркестрация, перегенерация 1 сцены, возобновление прерванного рендера)
   - `studio_server.py` (локальный веб-UI на стандартном `http.server` без лишних зависимостей для редактирования раскадровки, настроек аватара и оценки стоимости)
3. Добавить в Remotion **единую data-driven композицию `LeaduxMotionAvatar`** (`remotion/src/LeaduxMotionAvatarComposition.tsx` + `AvatarLayer.tsx`), поддерживающую все 5 типов сцен и 6 режимов композитинга аватара (`fullscreen`, `pip`, `cutout`, `split_screen`, `layered`, `dynamic`) с поддержкой реального видео с прозрачностью (WebM VP9 alpha / dual-video luma matte), стикеров, моушен-графики и синхронных субтитров.
4. Прогнать все 10 тестовых сценариев + собрать контрольный 60-секундный вертикальный ролик **«Как AI-агенты автоматизируют бизнес-процессы»** (`1080×1920`, 30 fps, единая озвучка, субтитры, моушен-графика, стикеры, реальный видео-аватар/маттинг и гибридная сцена).
