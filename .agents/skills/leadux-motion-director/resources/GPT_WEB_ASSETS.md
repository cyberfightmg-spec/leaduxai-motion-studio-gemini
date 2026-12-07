# Ассеты через ChatGPT (веб-версия)

Запасной источник изображений для стикеров, вырезанных предметов и иконок, когда Google Flow недоступен (`GOOGLE_FLOW_ASSETS.md`). Генерация идёт в аккаунте пользователя на chatgpt.com через браузер. Готовый файл обрабатывается `tools/gpt_asset.py`.

## Порядок работы

1. **Список ассетов из раскадровки.** Для каждого: ID, сцена, роль (HERO, стикер, иконка), режим (`sticker` или `cutout`).
2. **Открыть chatgpt.com во встроенном браузере.** Вход в аккаунт делает пользователь. Агент не вводит пароли и не создаёт аккаунты.
3. **Отправить промпт** по шаблону ниже. Один объект на картинку.
4. **Проверить результат на экране** до скачивания: один объект, чистый фон, нет текста, нет логотипов, края не обрезаны. Слабый результат — переделать в том же чате.
5. **Скачать файл.** Каждое скачивание — с разрешения пользователя (имя файла и источник).
6. **Обработать:**
   ```bash
   .venv/bin/python tools/gpt_asset.py ~/Downloads/<файл>.png --name <asset_id> --mode sticker --prompt "<промпт>"
   ```
   Результат: `remotion/public/assets/gpt/<asset_id>.png`, исходник — в `assets_raw/gpt/`, запись — в `public/assets/ASSET_LEDGER.json`.
7. **Подключить в Remotion:** `staticFile("assets/gpt/<asset_id>.png")`. Обводка уже в файле, повторно через CSS её не добавлять.
8. **Контакт-лист** ключевых кадров с новыми ассетами до полного рендера.

## Шаблоны промптов

Промпты на английском дают более стабильный результат. Кириллицу в картинках не генерировать: весь текст набирается в Remotion.

**Стикер-предмет:**
> A single [OBJECT], die-cut sticker style, clean vector-like illustration with soft shading, centered, generous empty margin around it, plain pure white background (#FFFFFF), no text, no letters, no logos, no shadow on the background. Square 1:1.

**Фотореалистичный вырезанный объект (HERO):**
> Studio product photo of a single [OBJECT], [ANGLE: three-quarter view / top view], soft diffused light, realistic materials, centered with empty margin, isolated on a plain pure white background, no text, no logos, no props. Square 1:1.

**Иконка-стикер:**
> A minimal flat icon of [CONCEPT], bold simple shapes, palette graphite #0B0F17, off-white #F6F6F2 and accent [#DC2626 or #15935D], centered on a plain pure white background, no text, no letters. Square 1:1.

**Прозрачный фон.** Если ChatGPT поддерживает прозрачный фон в текущей версии, можно добавить «transparent background, PNG». Скрипт сам определяет настоящую альфу и не трогает её.

## Правила

- **Стикеры автора** — только с реальным фото автора, загруженным пользователем в этот же чат как референс. При обработке обязателен флаг `--author-likeness --reference <путь к фото>`. Без фото — не генерировать.
- **Чужие бренды.** Логотипы, фирменные интерфейсы и узнаваемые персонажи не генерировать.
- **Белые детали внутри объекта** (рубашка, блики) сохраняются: удаляется только белый фон, связанный с краем картинки. Если объект касается края кадра, переделать промпт с «generous empty margin».
- **Обводка:** по умолчанию 8 px. По правилам проекта допустимо 4–8 px (`--outline`).
- Каждый ассет в ролике должен иметь запись в `ASSET_LEDGER.json`.
