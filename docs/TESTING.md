# Тестирование — LeadUX Motion Avatar Engine

Дата прогона: `2026-12-04`  
Команда запуска автотестов:
```bash
.venv/bin/python -m unittest tests/test_avatar_engine.py -v
```

---

## 1. Результаты 10 тестовых сценариев (`tests/test_avatar_engine.py`)

Все **11 автотестов (00 + 01..10)** пройдены успешно (`OK`, `117.8 с`):

| № | Сценарий | Тест-метод | Статус | Что проверялось |
|---|---|---|---|---|
| 0 | Профиль автора и 10 шаблонов | `test_00_profile_and_templates` | **PASS** | Все 20 файлов профиля `config/avatar_profile.json` существуют, загружены все 10 шаблонов |
| 1 | Видео только с моушен-графикой | `test_01_motion_only_video` | **PASS** | `enable_avatar=False, enable_stickers=False` → 100% `motion`, валидный таймлайн без разрывов |
| 2 | Видео с существующими стикерами | `test_02_existing_stickers_video` | **PASS** | Назначены сцены `sticker`, проверено наличие PNG-ассетов автора |
| 3 | Видео с реалистичным аватаром | `test_03_realistic_avatar_clip_generation` | **PASS** | Нарезка и нормализация локального видео автора (`local_author_video`, 30 fps, `is_native_1080p=False`) |
| 4 | Аватар без фона (alpha WebM + matte) | `test_04_avatar_background_removal_alpha_webm` | **PASS** | `MattingEngine` сгенерировал `*_alpha.webm` (VP9 `yuva420p`) и `*_matte.mp4` (`-c:v libvpx-vp9`), длительность и FPS сохранены |
| 5 | Аватар внутри моушен-графики (Hybrid) | `test_05_hybrid_avatar_inside_motion_graphics` | **PASS** | `local_talking_cutout` выдал прозрачный `.webm` с альфа-каналом по RMS-огибающей речи |
| 6 | Комбинированное 60-секундное видео | `test_06_combined_60s_storyboard_and_ratio` | **PASS** | 60-секундная раскадровка содержит `motion`, `avatar`/`hybrid` и `sticker`, валидация `PASS` |
| 7 | Перегенерация отдельной сцены и кэш | `test_07_single_scene_regeneration_and_audio_cache_key` | **PASS** | Повторный запрос с тем же аудио → `cache_hit=True`; изменение аудио → автоматический промах кэша (`cache_hit=False`) |
| 8 | Обработка ошибок, бюджета и приватности | `test_08_provider_error_consent_hardware_and_budget_guards` | **PASS** | `local_infinitetalk` на Intel Mac → `hardware_unsupported`; WaveSpeed без согласия → `consent_required`; превышение лимита → `budget_blocked`; неизвестный провайдер → `ValueError` |
| 9 | Работа при отключённом Avatar Engine | `test_09_disabled_avatar_engine` | **PASS** | `disabled` возвращает `status="disabled"`, `cost_usd=0.0` |
| 10 | Возобновление рендера и авто-QA | `test_10_resume_interrupted_job_state_and_qc` | **PASS** | `JobState` сохраняет/восстанавливает завершённые и упавшие сцены; `run_quality_control` разделяет авто-проверки и ручной чеклист |

---

## 2. Проверка обратной совместимости и UI

- **Существующий CLI (`tools/leadux_editor/cli.py`):** `.venv/bin/python -m tools.leadux_editor.cli --help` — **PASS** (не затронут).
- **TypeScript-проверка новых Remotion-файлов (`AvatarLayer.tsx`, `LeaduxMotionAvatarComposition.tsx`, `Root.tsx`):** `npx tsc --noEmit` — **0 ошибок** в новых файлах.
- **Studio Web UI (`studio_server.py`):** проверены HTML-шаблон, 10 шаблонов и чтение валидной раскадровки `ai_agents_avatar_demo` — **PASS**.
- **Резюме кэша в реальном проекте:** повторный вызов `cli generate-avatars ai_agents_avatar_demo` мгновенно вернул `resumed_cached` для всех 4 сцен за < 0.3 с.

---

## 3. Полноценный 60-секундный тестовый ролик

- **Тема:** «Как AI-агенты автоматизируют бизнес-процессы»
- **Файл:** `dist/ai_agents_avatar_demo_60s.mp4` (`11.2 MB`)
- **Контакт-лист 7 сцен:** `dist/ai_agents_avatar_demo_contact_sheet.jpg`
- **Отчёт авто-QA:** `projects/avatar_runs/ai_agents_avatar_demo/qa/qa_report.md`
- **Фактические параметры (подтверждены `ffprobe` и `quality_control.py`):**
  - Разрешение: `1080×1920` (9:16), `30.0 fps`, `yuv420p`
  - Длительность: `56.8 с` (мастер-дорожка Fish Audio: `56.738 с`)
  - Громкость: `-17.0 LUFS`, `peak -3.3 dBFS`
  - Субтитры: `32` синхронизированные русские фразы с подсветкой слов
  - Чёрные кадры: `0`
  - Разрывы между сценами: `0`
  - Фактическая стоимость генерации аватара: **`$0.00`** (использован локальный режим `local_talking_cutout`; для облачного InfiniteTalk на WaveSpeedAI смета составила бы ~`\$0.48` за 480p / `\$0.96` за 720p — внешний вызов не выполнялся без согласования расходов и загрузки данных).
- **Примечание о масштабировании:** клипы аватара сгенерированы в `480p` (`540×720`) и корректно отмасштабированы при композитинге в `1080×1920` (в метаданных явно указано `isNative1080p: false`).
