# Avatar Engine & Video Matting — Документация модуля

Модуль `tools/avatar_engine/` реализует единый интерфейс поставщиков цифрового аватара (`AvatarProvider`), систему кэширования и контроля расходов, а также темпорально стабильный видео-маттинг.

---

## 1. Поддерживаемые провайдеры аватара

| ID провайдера | Тип | Стоимость (оценка) | Требования | Статус на текущем Intel Mac |
|---|---|---|---|---|
| `infinitetalk_wavespeed` | Внешний API (`POST https://api.wavespeed.ai/api/v3/wavespeed-ai/infinitetalk`) | \$0.015/с (480p), \$0.03/с (720p), мин. 3 с | `WAVESPEED_API_KEY` + `LEADUX_ALLOW_EXTERNAL_UPLOAD=true` | Интерфейс и клиент готовы; требует API-ключ и явное разрешение на загрузку данных |
| `infinitetalk_kie` | Внешний API (`POST https://api.kie.ai/api/v1/jobs/createTask`) | От \$0.015/с | `KIE_API_KEY` + `LEADUX_ALLOW_EXTERNAL_UPLOAD=true` + HTTPS URLs | Интерфейс готов; требует API-ключ и разрешение |
| `remote_worker` | Собственный удалённый GPU-воркер (RunPod / Vast.ai) | По тарифу аренды GPU | `LEADUX_AVATAR_WORKER_URL` + `LEADUX_ALLOW_EXTERNAL_UPLOAD=true` | Интерфейс готов; требует запущенный GPU-воркер |
| `local_infinitetalk` | Локальный запуск `MeiGen-AI/InfiniteTalk` | \$0 | NVIDIA CUDA GPU ≥ 12 GB VRAM + `LEADUX_LOCAL_INFINITETALK_SCRIPT` | Автоматический preflight возвращает `hardware_unsupported` (на Intel Iris 640 1.5 GB нет CUDA) |
| `local_author_video` | Локальный реальный видеофрагмент автора (`input/*.mov`) | \$0 | Файл видео в `config/avatar_profile.json` | **Работает локально** (протестировано) |
| `local_talking_cutout` | Локальный alpha-WebM аватар на основе pixel-locked пар `closed/open` по RMS голоса | \$0 | Файлы `realistic/locked/*.png` | **Работает локально** (протестировано, явно помечается как `local_talking_cutout`) |
| `disabled` | Отключение генерации аватара | \$0 | — | **Работает локально** (протестировано) |

---

## 2. Профиль цифрового аватара (`config/avatar_profile.json`)

Хранит единые параметры внешности (возраст ~35, ухоженная борода, короткая стрижка, тёмно-синий костюм, белая рубашка, бордовый галстук), пути к эталонному фото `author_face_reference.png`, стикерам `realistic/`, pixel-locked парам `realistic/locked/` и голосовому профилю Fish Audio (`YOUR_FISH_AUDIO_VOICE_ID`).

Проверка целостности профиля:
```bash
.venv/bin/python -m tools.avatar_engine.cli check-env
```

---

## 3. Кэширование, бюджет и приватность

- **Хэш-кэш (`cache/avatar_engine/`):** ключ вычисляется по SHA-256 от `(provider, model, sha256(reference_image), sha256(audio_slice), prompt, resolution, fps, mood, duration)`. При изменении текста/аудио кэш автоматически инвалидируется — говорящее видео с другой репликой никогда не переиспользуется.
- **Защита бюджета (`BudgetGuard`):** при ≥ 80% от `maxBudgetUsd` выдаётся предупреждение; при превышении лимита генерация блокируется со статусом `budget_blocked`. Все расходы записываются в `cost_ledger.json`.
- **Защита персональных данных:** без явного `LEADUX_ALLOW_EXTERNAL_UPLOAD=true` локальные фото и голос автора **никогда** не отправляются во внешние сервисы (возвращается статус `consent_required`).

---

## 4. Удаление фона видео (`tools/avatar_engine/matting_engine.py`)

Обычный H.264 MP4 не поддерживает альфа-канал. Модуль выдаёт:
- **WebM VP9 с альфа-каналом** (`-c:v libvpx-vp9 -pix_fmt yuva420p -auto-alt-ref 0`) — нативно читается Remotion `<OffthreadVideo>` в Chromium;
- **Парную luma-маску** (`*_matte.mp4`, grayscale `yuv420p`, извлекается декодером `-c:v libvpx-vp9`) для совместимости с внешними редакторами.

Доступные бэкенды (`--matting`):
1. `rvm_onnx` — рекуррентный `RobustVideoMatting` (`r1..r4` состояние между кадрами, нулевое мерцание волос/бороды) при наличии `models/rvm_mobilenetv3_fp32.onnx` или `LEADUX_RVM_ONNX_PATH`.
2. `rembg_temporal` — установленный в `aphelia/.venv` `rembg 2.0.59` (`u2net_human_seg`) + адаптивное темпоральное EMA-сглаживание по движению.
3. `ffmpeg_colorkey` — быстрый студийный `colorkey` + `despill`.
4. `portrait_soft_matte` — быстрый офлайн-фолбэк с мягкой овальной маской через `alphamerge`.
5. `passthrough_alpha` — сквозная проверка, если входное видео уже содержит `yuva420p` альфа-канал.
