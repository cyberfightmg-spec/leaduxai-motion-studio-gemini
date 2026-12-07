# Архитектура системы — LeadUX Motion Avatar Engine

## 1. Принципы архитектуры

1. **Эволюционное расширение без разрушения ядра:** существующие композиции Remotion (`ScarcityClient`, `Effectuation`, `Mindstorming`, `LeaduxReels`, `Reel`), утилиты `tools/reel/` и CLI `tools/leadux_editor/` остаются полностью рабочими.
2. **Моушен-графика — основа, аватар — модуль-поставщик:** Remotion остаётся единым движком композитинга, типографики, инфографики, переходов и рендеринга. `AvatarEngine` и `MattingEngine` поставляют готовые синхронизированные видеоассеты (с прозрачностью или полноэкранные) строго для выбранных режиссёром сцен.
3. **Единая мастер-аудиодорожка:** голос синтезируется целиком до генерации видео. Для каждой `AVATAR` / `HYBRID` сцены из мастер-дорожки вырезается точный аудио-сегмент (`audioStart..audioEnd`), подаётся в `AvatarEngine`, а при финальном рендере все клипы аватара приглушаются (`muted`) — звучит только оригинальный мастер-трек.
4. **Безопасность данных и бюджета:** отправка локальных фото/голоса во внешние API (`WaveSpeedAI`, `Kie.ai`) **заблокирована по умолчанию** до явного разрешения (`LEADUX_ALLOW_EXTERNAL_UPLOAD=true`) и проходит через проверку лимита бюджета (`max_budget_usd`).

---

## 2. Схема потока данных

```mermaid
flowchart TD
    A["Тема / Сценарий + Шаблон (10 форматов)"] --> B["Script & Voice Engine (master.mp3 + pauses + word timings)"]
    B --> C["AI Director (смысловой анализ, баланс 60/25/15)"]
    C --> D["Scene Storyboard JSON (валидация schema.py)"]
    D --> E{"Редактор / Studio UI (ручная правка до генерации)"}
    E --> F["Avatar Engine (кэш + лимит бюджета)"]
    F -->|"WaveSpeed / Kie.ai / Remote GPU / Local"| G["Video Matting Engine (RVM ONNX / rembg+EMA / chromakey -> WebM VP9 alpha)"]
    E --> H["Sticker Engine (Avatar Profile + realistic/locked)"]
    E --> I["Motion Graphics & Subtitle Engine (Remotion 4)"]
    G --> J["Remotion LeaduxMotionAvatar Composition (7 слоёв, 6 режимов размещения)"]
    H --> J
    I --> J
    B --> J
    J --> K["Render Engine (Remotion + finish.mjs yuv420p -17 LUFS)"]
    K --> L["Quality Control (quality_control.py + qa.mjs + manual checklist)"]
```

---

## 3. Модули пакета `tools/avatar_engine/`

| Модуль | Входные данные | Выходные данные | Ответственность |
|---|---|---|---|
| `avatar_profile.py` + `config/avatar_profile.json` | Локальные фото, стикеры, voice ID | Валидированный `AvatarProfile` | Единый источник внешности (борода, костюм, причёска, свет), ссылок на стикеры и голоса |
| `schema.py` | JSON/dict раскадровки | Типизированная модель + отчёт валидации | Проверка непрерывного покрытия `0..duration`, отсутствие разрывов/наложений, проверка Safe Area и типов сцен (`motion`/`sticker`/`avatar`/`hybrid`/`media`) |
| `templates.py` | Имя шаблона (1 из 10) | `TemplateConfig` | Правила визуального стиля, палитры, темпа, пропорций Motion/Avatar/Sticker и предпочтительных размещений |
| `director.py` | Сценарий + тайминги речи + шаблон + настройки присутствия | `StoryboardProject` JSON | Семантическое распределение сцен (хук, проблема, данные, пример, вывод, CTA), соблюдение баланса и запрет на перегрузку |
| `voice_engine.py` | Текст сценария + профиль голоса | `master.mp3`, паузы, пословные тайминги (`words.json`), `subtitles.json`, `speech_envelope.json`, нарезанные WAV/MP3 фрагменты для сцен аватара | Единая дорожка через Fish Audio / `edge-tts` / существующий мастер-файл |
| `cache.py` & `budget.py` | Параметры запроса (хэш фото + аудио + модель + промпт + параметры), лимит \$ | Путь к кэшированному клипу, смета расходов, статус бюджета | Исключение повторных трат, запрет переиспользования говорящего видео под другой текст, предупреждение при ≥ 80% бюджета и блокировка при превышении |
| `avatar_provider.py` | `AvatarRequest` | `AvatarResult` (`video_path`, метаданные, статус, ошибка, `cost_usd`) | Универсальный интерфейс: `infinitetalk_wavespeed`, `infinitetalk_kie`, `remote_worker`, `local_infinitetalk` (preflight GPU), `local_author_video`, `local_talking_cutout`, `disabled` |
| `matting_engine.py` | Исходный видеоклип + настройки маттинга | `alpha.webm` (VP9 `yuva420p`) + опц. `matte.mp4` + отчёт `ffprobe` | Темпорально стабильное удаление фона (`rvm_onnx`, `rembg_temporal`, `ffmpeg_colorkey`, `passthrough_alpha`) с сохранением FPS и длительности |
| `pipeline.py` | Конфиг проекта / путь к `storyboard.json` | Обновлённый проект, `job_state.json`, финальный MP4 | Оркестрация, частичная перегенерация 1 сцены (`regenerate-scene`), ограничение параллелизма и ретраев, возобновление прерванной генерации (`resume`) |
| `quality_control.py` | `storyboard.json` + итоговый MP4 + бюджет | `qa_report.json` + `qa_report.md` | Автоматические проверки (файлы, кодеки, FPS, разрешение, длительность, LUFS, чёрные кадры, альфа-канал, субтитры, разрывы, Safe Area, бюджет) + отдельный чеклист визуального QA |
| `studio_server.py` | HTTP запросы локального браузера | REST JSON + встроенный UI | Просмотр и редактирование раскадровки до генерации, переключение типов сцен и позиций аватара, оценка стоимости, перегенерация 1 сцены |
| `cli.py` | Аргументы командной строки | Код выхода и JSON/текст-отчёт | Единая точка входа `python -m tools.avatar_engine.cli` |

---

## 4. Слои композитинга в Remotion (`LeaduxMotionAvatarComposition.tsx`)

Каждая сцена рендерится в строгом 7-слойном порядке:
1. **Background:** фактура стола / графит / бумага / светлый editorial-фон.
2. **Background Motion Graphics:** параллакс-сетка, акцентные полосы, крупные фоновые цифры/заголовки позади аватара.
3. **Avatar Layer (`AvatarLayer.tsx`):** 6 режимов размещения — `fullscreen`, `pip`, `cutout`, `split_screen`, `layered`, `dynamic` — с плавным появлением/исчезновением, масштабированием, тенью, цветокоррекцией и корректным апскейлом (с явным флагом `upscaledFrom`, если источник 480p/720p).
4. **Foreground Motion Graphics & Stickers:** инфографика, штампы, графики, маркерные обводки, стикеры автора, проходящие перед аватаром или рядом с ним без перекрытия лица.
5. **Typography:** кинетические заголовки и акценты в Safe Area (`72px` слева/справа, `150px` сверху, `220px` снизу).
6. **Subtitles:** синхронные русские субтитры по словам/фразам с подсветкой активного слова.
7. **Branding:** аккуратный рубрикатор и фирменный знак **LeaduxAI**.
