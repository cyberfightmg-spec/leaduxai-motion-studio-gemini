---
trigger: glob
globs: "**/*.ts,**/*.tsx"
description: Deterministic Remotion frame-based 2.5D motion design with layered parallax, stickers, and stable typography.
---

# Remotion Implementation Standards

1. **Детерминированность по кадрам:**
   - Всегда используй `useCurrentFrame()`, `interpolate()` и `spring()`. Никаких CSS transitions, `@keyframes` в стилях, `setTimeout`, `setInterval` или несидированного рандома.
   - Кадр `frame` — единственный источник времени.

2. **2.5D многослойный параллакс (Multilayer Parallax):**
   - Разделяй сцену на независимые плоскости с разной глубиной `z`:
     - `Background` (коэффициент смещения 0.2x – 0.4x).
     - `Midground / World` (коэффициент 1.0x — здесь живут стикеры и cutout-объекты).
     - `Foreground` (коэффициент 1.3x – 1.6x).
   - Запрещено применять слепой `transform: scale()` ко всей странице и выдавать это за движение камеры.

3. **Стикеры с обводкой (Sticker FX):**
   - Для создания аккуратной белой обводки стикера используй CSS filter:
     `filter: drop-shadow(0 0 1px #fff) drop-shadow(0 0 3px #fff) drop-shadow(0 12px 28px rgba(0,0,0,0.22));`
     или SVG `<feMorphology>` / `<feDropShadow>`.

4. **Стабильный HUD и чтение:**
   - Главные заголовки рендерятся в экранном слое `HUD` (вне мировых трансформаций) с высоким z-index.
   - Обязателен **Reading Hold**: минимум 45 кадров (1.5 сек) стабильного неподвижного отображения ключевого текста.

5. **Производительность и контроль:**
   - Проверяй ключевые стоп-кадры через `npx remotion still`.
   - Проверяй готовый MP4 на соответствие: 1080×1920, 30 fps, AAC audio.
