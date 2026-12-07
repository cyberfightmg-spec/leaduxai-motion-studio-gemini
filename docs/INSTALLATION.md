# Установка и настройка — LeadUX Motion Avatar Engine

## 1. Системные требования

### Базовый режим (работает на macOS Intel / Apple Silicon / Linux CPU)
- **Python 3.12+** (в проекте уже настроены `.venv` и `aphelia/.venv`)
- **Node.js 20+** (проверено на `v24.16.0`) и `npm`
- **FFmpeg 6+** с кодеками `libx264`, `libvpx-vp9` (VP9 alpha), `prores_ks`, `libass` (проверено на FFmpeg `8.0`)
- **RAM:** 16 GB+
- **Диск:** 10+ GB свободного места под кэш и рендеры

### Локальный запуск MeiGen-AI / InfiniteTalk (опционально, только на GPU-сервере)
- **NVIDIA CUDA GPU** с объёмом VRAM **≥ 12 GB** (FP8/offload) или **24+ GB** (RTX 4090 / L40S / A100 для нативной скорости).
- На машинах без CUDA (включая Intel Mac с Intel Iris Graphics 640 / 1.5 GB VRAM) используйте облачные API (`infinitetalk_wavespeed`, `infinitetalk_kie`), собственный `remote_worker` или бесплатные локальные режимы (`local_talking_cutout`, `local_author_video`).

---

## 2. Проверка существующего окружения

```bash
# 1. Проверка оборудования, профиля автора и ассетов
.venv/bin/python -m tools.avatar_engine.cli check-env

# 2. Проверка доступных шаблонов
.venv/bin/python -m tools.avatar_engine.cli templates

# 3. Проверка Remotion зависимостей (уже установлены в remotion)
cd remotion && npx remotion --version
```

---

## 3. Настройка переменных окружения

Скопируйте `.env.example` в `.env` (или используйте `.env` для Fish Audio):

```bash
cp .env.example .env
```

Важные флаги безопасности:
- `LEADUX_ALLOW_EXTERNAL_UPLOAD=false` — **по умолчанию заблокирована** отправка локальных фото/голоса во внешние API. Включайте `true` только после осознанного согласования приватности и бюджета.
- `WAVESPEED_API_KEY` / `KIE_API_KEY` — ключи облачных провайдеров InfiniteTalk (опционально).
- `LEADUX_RVM_ONNX_PATH` — путь к файлу `rvm_mobilenetv3_fp32.onnx` (опционально, для рекуррентного RobustVideoMatting на CPU/GPU).

---

## 4. Запуск

### CLI-пайплайн
```bash
# Шаг 1. Инициализация проекта (единая озвучка + субтитры + AI Director раскадровка)
.venv/bin/python -m tools.avatar_engine.cli init \
  --id ai_agents_demo \
  --script deliverables/ai_agents_avatar_demo_2026/script_spec.json \
  --template automation_demo \
  --provider local_talking_cutout

# Шаг 2. Предварительная оценка стоимости
.venv/bin/python -m tools.avatar_engine.cli estimate ai_agents_demo

# Шаг 3. Генерация сцен аватара + удаление фона (с кэшем и резюме)
.venv/bin/python -m tools.avatar_engine.cli generate-avatars ai_agents_demo

# Шаг 3б. Перегенерация только одной сцены
.venv/bin/python -m tools.avatar_engine.cli generate-avatars ai_agents_demo --scene scene_004 --force

# Шаг 4. Быстрое превью (0.5x) или финальный рендер (1080x1920, -17 LUFS)
.venv/bin/python -m tools.avatar_engine.cli render ai_agents_demo --preview
.venv/bin/python -m tools.avatar_engine.cli render ai_agents_demo --out dist/ai_agents_demo.mp4

# Шаг 5. Автоматический контроль качества
.venv/bin/python -m tools.avatar_engine.cli qa ai_agents_demo --mp4 dist/ai_agents_demo.mp4
```

### Локальный веб-интерфейс Studio UI
```bash
.venv/bin/python -m tools.avatar_engine.cli studio --port 8765
# Откройте в браузере: http://127.0.0.1:8765
```
