# Формат данных сцен (Storyboard Schema)

Единый JSON-формат раскадровки (`projects/avatar_runs/<project_id>/storyboard.json`), валидируемый модулем `tools/avatar_engine/schema.py` и рендерящийся композицией `LeaduxMotionAvatar` в Remotion.

---

## 1. Корневые поля

| Поле | Тип | Описание |
|---|---|---|
| `project` | `string` | Идентификатор проекта |
| `topic` | `string` | Тема ролика |
| `template` | `string` | Один из 10 шаблонов (`educational`, `tech_explainer`, `ai_model_review`, `automation_demo`, `news`, `client_case`, `promo`, `tool_comparison`, `story`, `video_podcast`) |
| `format` | `"9:16" \| "16:9" \| "1:1"` | Соотношение сторон |
| `width`, `height`, `fps` | `int` | Целевые параметры (по умолчанию `1080`, `1920`, `30`) |
| `duration` | `float` | Общая длительность в секундах (точно совпадает с мастер-аудио) |
| `totalFrames` | `int` | Общее число кадров (`round(duration * fps)`) |
| `masterAudio` | `string` | Путь к единой мастер-дорожке озвучки |
| `backgroundMusic` | `string` | Путь к фоновой музыке |
| `avatarProfile` | `string` | ID профиля из `config/avatar_profile.json` |
| `settings` | `object` | Флаги `enableAvatar`, `enableStickers`, `autoDirector`, `avatarRatioTarget`, `avatarProvider`, `avatarResolution`, `removeBackground`, `maxBudgetUsd` |
| `subtitles` | `SubtitlePhrase[]` | Синхронные фразы с пословными таймингами `words: [{word, start, end}]` |
| `scenes` | `Scene[]` | Непрерывный массив сцен, покрывающий `0 .. duration` без разрывов и пересечений |

---

## 2. Типы сцен (`scene.type`)

- **`motion`** — кинетическая типографика, крупные метрики, пошаговые списки процессов, без аватара.
- **`sticker`** — сцена с существующим реалистичным стикером автора (`scene.sticker.mood`).
- **`avatar`** — сцена с фокусом на реалистичном аватаре (`fullscreen` / `layered`).
- **`hybrid`** — композитное совмещение аватара и моушен-графики (`cutout`, `layered`, `pip`, `split_screen`, `dynamic`).
- **`media`** — вставка скриншота, записи экрана или изображения (`scene.media`).

---

## 3. Режимы размещения аватара (`scene.avatar.placement`)

| Режим | Назначение | Требует удаления фона |
|---|---|---|
| `fullscreen` | Эмоциональный/смысловой акцент на весь кадр с мягкой виньеткой под титры | Нет |
| `pip` | Плавающее окно автора в углу экрана поверх инфографики | Нет |
| `cutout` | Вырезанный автор с альфа-каналом (WebM VP9) поверх графического фона | **Да** |
| `split_screen` | Автор в нижней части экрана, инфографика/тезисы в верхней | Нет |
| `layered` | 7-слойная глубина: крупная графика позади аватара + заголовки и CTA впереди | **Да** |
| `dynamic` | Плавное перемещение и масштабирование аватара из центра в угол по ходу сцены | **Да** |

---

## 4. Правила автоматической валидации (`validate_storyboard`)

1. Первая сцена начинается ровно в `0.0s` (допуск `±0.08s`).
2. Между соседними сценами нет разрывов и наложений (`|start_i - end_{i-1}| <= 0.08s`).
3. Конец последней сцены равен `duration` проекта.
4. Все `startFrame` / `durationInFrames` выровнены на точное целочисленное покрытие `totalFrames`.
5. Для `avatar` / `hybrid` проверяются `placement`, диапазон `audioStart < audioEnd <= duration` и `scale ∈ [0.15, 1.5]`.
6. При `avatarRatio > 70%` или длительности клипа > 15 с выдаётся предупреждение (чтобы моушен-графика оставалась основой).
