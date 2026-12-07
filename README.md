# LeadUX Motion Studio

**Agentic 2.5D Editorial Motion & Vertical Documentary Video Engine** built on **Remotion 4**, **HTML5 Canvas 2D/2.5D**, **Python Procedural Audio Mastering**, and **Multi-Gate Automated QA**.

Создаёт кинематографичные вертикальные ролики (`1080×1920`, `9:16`, `30 FPS`) в стандарте **v3 Hyper-Dynamic Full-Bleed 2.5D AE-Edit** — без шаблонных карточек PowerPoint/Notion, скучных дашбордов и кислотного неона.

---

## Что внутри

### 1. Remotion 2.5D Editorial Engine (`remotion/src/`)
- **`ObsionCameraEngine.ts`** — 2.5D параллакс-камера по глубине (`zFactor`), колоколообразные кривые скорости (`aeBellSoft`, `aeBellFast`), 3D-частицы глубины (`draw3DDepthParticles`) и кинематографичный оптический пост-проход (35mm grain, directional studio bloom, chiaroscuro vignette).
- **`SavitskayaKit.ts` & `PepsiNavyKit.ts`** — оффскрин-кэширование фильтров (`getFilteredImage`), рваные бумажные шторки (`traceTornPaperSheet`), 180°-смаз при whip-pan (`applyWhipPanBlur`), световые вспышки Kodak 35mm (`drawLightLeakFlash`), кинетическая типографика (`drawWaterfallWord`), сургучные печати, резиновые штампы и маркеры цензуры.
- **`PinterestKit.ts` & `MusicOnBonesKit.ts`** — журнальные газетные развороты (`drawEditorialSpread`), гигантская сэндвич-типографика за объектами (`drawGiantSandwichedType`), хайлайты, живое вращение 2.5D рентген-пластинок со студийным бликом (`drawSpinningXrayDisc`) и виниловые волноформы.
- **`LeaduxMotionAvatarComposition.tsx` + `AvatarLayer.tsx`** — универсальный 7-слойный data-driven композитор, совмещающий моушен-графику, стикеры и видео-аватара с прозрачным альфа-каналом (WebM VP9 `yuva420p` / dual-video luma matte).
- **Эталонные композиции v3 + генераторы обложек 9:16:**
  - `MusicOnBonesV3` + `MusicOnBonesCover` (исторический мини-фильм «Музыка на костях»)
  - `PinterestBusinessV3` + `PinterestCover` (бизнес-эдиториал и автоматизация)
  - `SavitskayaEp1V3`, `SavitskayaEp2V3` + `SavitskayaCovers` (двухсерийная документальная история)

### 2. Agentic Production OS (`.agents/` & `AGENTS.md`)
Готовая система инструкций, правил и скиллов для AI-агентов (Google Antigravity, Claude Code, Codex, Cursor):
- **`AGENTS.md`** — главный студийный контракт (визуальный язык, Safe Area, Reading Holds `≥ 1.50 s`, Hard Blockers).
- **`.agents/rules/`** — `motion-safety.md`, `remotion-tsx.md`.
- **`.agents/skills/`** — `leadux-motion-director` (включая `HISTORICAL_DOCUMENTARY_STYLE.md`, `QUALITY_GATE.md`, `HOOK_STACK.md`, `RESEARCH_PROTOCOL.md`), `ae-motion-edit-standards`, `motion-doctrine`, `seam-craft`, `cut-the-curve`, `oversized-cursor`, `leadux-video-editor`.
- **`.agents/agents/motion-reviewer.md`** — независимый субагент-ревьюер для финального **Export Gate** (проверка декодированных кадров MP4, контакт-листа, спектрограммы, синхронизации речи и громкости).

### 3. Production & Mastering Toolchain (`tools/` & `examples/`)
- **`tools/avatar_engine/`** — модульный CLI-движок (профиль автора, AI Director, 10 форматов видео, озвучка Fish Audio / `edge-tts`, `faster-whisper` тайминги, SHA-256 кэш, `BudgetGuard`, видео-маттинг, локальный Studio Web UI и авто-QA).
- **`tools/reel/`** — `qa.mjs` (автоматический контакт-лист, спектрограмма, детекция непредвиденных скачков сцен и замер громкости EBU R128 LUFS), `words.py`, `music.mjs`.
- **`tools/leadux_editor/`** — авто-нарезка видео, детектор слов-паразитов, Whisper-субтитры.
- **`examples/`** — полные воспроизводимые чертежи пайплайнов (`build_audio.py` с процедурным саундтреком, sidechain-дакингом и вещательным мастерингом `−17.0 LUFS` для версий `with_vo` и `no_vo`, `generate_vo.py`, `fetch_archival.py`, `evidence-ledger.md`).

---

## Архитектура 4 гейтов качества (Quality Gates)

```mermaid
flowchart LR
    A["1. Research Gate\nФакты · Evidence Ledger\nСценарий · Хуки"] --> B["2. Visual Gate\nАссеты · Обложка 9:16\n15 контрольных кадров"]
    B --> C["3. Motion Gate\nRemotion 2.5D · Параллакс\nReading Holds ≥ 1.5s · Audio −17 LUFS"]
    C --> D["4. Export Gate\nДекодирование MP4 · QA\nНезависимый motion-reviewer PASS"]
```

---

## Быстрый старт

### Требования
- **Node.js 20+** и **npm**
- **Python 3.11+**
- **FFmpeg / FFprobe** (`brew install ffmpeg` на macOS)

### 1. Установка зависимостей

```bash
# Python-окружение
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Remotion 4 + TypeScript
cd remotion && npm install && cd ..
```

### 2. Конфигурация (секреты и профиль)

```bash
cp .env.example .env
cp config/avatar_profile.example.json config/avatar_profile.json
```

Заполните `.env` своими ключами (например, `FISH_AUDIO_API_KEY` и ID голоса — реальный `.env` и `config/avatar_profile.json` уже добавлены в `.gitignore`).

### 3. Проверка установки и автотесты

```bash
# 11 автотестов движка (работают локально на синтетических фикстурах)
.venv/bin/python -m unittest discover -s tests -v

# Проверка типов Remotion TypeScript
cd remotion && npx tsc --noEmit
```

### 4. Превью и рендер

```bash
# Интерактивное превью Remotion Studio
cd remotion && npm run dev

# Сборка бандла и рендер контрольных кадров / обложки / финального MP4
cd remotion
node scripts/bundle_bones.mjs
node scripts/render_bones.mjs cover
node scripts/render_bones.mjs video

# Автоматический технический QA готового MP4 (LUFS, контакт-лист, спектрограмма)
node tools/reel/qa.mjs deliverables/music-on-bones/music_on_bones_final.mp4
```

### 5. Работа с Avatar Engine CLI & Studio UI

```bash
.venv/bin/python -m tools.avatar_engine.cli check-env
.venv/bin/python -m tools.avatar_engine.cli studio --port 8765
```

---

## Структура репозитория

```text
leadux-motion-studio/
├── AGENTS.md                   # Главный студийный контракт для AI-агентов
├── .agents/                    # Правила, скиллы режиссёра и субагент motion-reviewer
├── remotion/                   # Remotion 4 + 2.5D Editorial Engine + эталонные композиции v3
│   ├── src/                    # ObsionCameraEngine, Kits, Compositions, Covers, AvatarLayer
│   └── scripts/                # Скрипты бандлинга, рендера обложек, проб и финальных MP4
├── tools/                      # avatar_engine, reel QA (LUFS/спектрограмма), leadux_editor
├── examples/                   # Чертежи саунд-дизайна, TTS, архивного парсинга и Evidence Ledgers
├── config/                     # Шаблон профиля автора (avatar_profile.example.json)
├── docs/                       # Архитектура, исследование, спецификация сцен, установка
├── tests/                      # Автотесты (11 сценариев)
├── .env.example                # Шаблон переменных окружения без секретов
└── requirements.txt            # Зависимости Python
```

---

## Приватность и безопасность

- Никакие API-ключи, реальные `.env`, личные фотографии, стикеры автора или тяжёлые рендеры (`.mp4`, `.mp3`, `.wav`) **не включены** в репозиторий.
- В `tools/avatar_engine` отправка медиа во внешние API заблокирована по умолчанию (`LEADUX_ALLOW_EXTERNAL_UPLOAD=false`) и дополнительно защищена лимитом бюджета (`BudgetGuard`).

## Документация

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — архитектура модулей и 7-слойный композитинг
- [docs/AVATAR_ENGINE.md](docs/AVATAR_ENGINE.md) — провайдеры аватара, кэш, бюджет и видео-маттинг
- [docs/SCENE_FORMAT.md](docs/SCENE_FORMAT.md) — спецификация JSON-раскадровки и валидации
- [docs/INSTALLATION.md](docs/INSTALLATION.md) — подробная установка и запуск
- [docs/TESTING.md](docs/TESTING.md) — тестовые сценарии и контроль качества
- [docs/CHANGELOG.md](docs/CHANGELOG.md) — история изменений

## Лицензия

[MIT](LICENSE)
