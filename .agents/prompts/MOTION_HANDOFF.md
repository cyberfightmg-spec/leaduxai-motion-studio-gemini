# Модульный запуск: Motion Animation & Remotion Implementation

Используй активный навык `/leadux-motion-director` (`.agents/skills/leadux-motion-director/SKILL.md`).
Применяется, когда сценарий, озвучка и ключевые кадры уже согласованы, и требуется собрать и отрендерить ролик в Remotion.

Входные данные:
- Сценарий и аудиофайл озвучки (Fish Audio Дудь)
- Ключевые кадры и ассеты (стикеры автора, вырезанные HERO-объекты)
- Handoff-спецификация (`references/HANDOFF.md`)

Задачи:
1. Собрать многослойную 2.5D композицию в `remotion/src/`.
2. Настроить независимый параллакс слоев (Background, Midground, Foreground, HUD).
3. Обеспечить соблюдение Safe Area (72/150/220) и Reading Holds (1.5–2 сек на чтение главных тезисов).
4. Отрендерить MP4 в `dist/`.
5. Запустить независимого субагента `motion-reviewer` для финальной валидации Export Gate.
