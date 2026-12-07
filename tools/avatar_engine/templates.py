"""10 video format templates with visual logic, pacing, and author presence rules."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List


@dataclass(frozen=True)
class TemplateConfig:
    id: str
    title_ru: str
    description: str
    visual_theme: str  # "editorial_dark" | "tactile_desk" | "paper_editorial" | "studio_contrast"
    palette: Dict[str, str]
    ratios: Dict[str, float]  # motion / avatar_hybrid / sticker
    preferred_placements: List[str]
    pace_sec_per_scene: tuple[float, float]
    author_entry_rules: str
    default_transition: str


TEMPLATES: Dict[str, TemplateConfig] = {
    "educational": TemplateConfig(
        id="educational",
        title_ru="Образовательный ролик",
        description="Разбор концепции, системы или навыка: чёткая структура, 60% моушен, 25% аватар/гибрид, 15% стикеры.",
        visual_theme="editorial_dark",
        palette={"bg": "#0B0F17", "surface": "#131A26", "ink": "#F6F6F2", "accent": "#15935D", "danger": "#DC2626"},
        ratios={"motion": 0.60, "avatar_hybrid": 0.25, "sticker": 0.15},
        preferred_placements=["cutout", "layered", "fullscreen", "pip"],
        pace_sec_per_scene=(5.0, 9.0),
        author_entry_rules="Появление автора на ключевом объяснении проблемы, в гибридном примере и на выводе/CTA.",
        default_transition="fade",
    ),
    "tech_explainer": TemplateConfig(
        id="tech_explainer",
        title_ru="Объяснение технологии",
        description="Архитектура, алгоритмы и системные связи с акцентом на чистые схемы и layered-композитинг.",
        visual_theme="editorial_dark",
        palette={"bg": "#0A0E16", "surface": "#121B2B", "ink": "#F8FAFC", "accent": "#15935D", "danger": "#DC2626"},
        ratios={"motion": 0.65, "avatar_hybrid": 0.25, "sticker": 0.10},
        preferred_placements=["layered", "split_screen", "pip"],
        pace_sec_per_scene=(5.0, 10.0),
        author_entry_rules="Автор объясняет сложный механизм рядом с инфографикой (split_screen / layered) и уходит на схемах.",
        default_transition="slide",
    ),
    "ai_model_review": TemplateConfig(
        id="ai_model_review",
        title_ru="Обзор нейросети",
        description="Сравнение метрик, демо возможностей и честные ограничения без хайпа.",
        visual_theme="paper_editorial",
        palette={"bg": "#F6F6F2", "surface": "#EAE7DF", "ink": "#0B0F17", "accent": "#15935D", "danger": "#DC2626"},
        ratios={"motion": 0.55, "avatar_hybrid": 0.30, "sticker": 0.15},
        preferred_placements=["pip", "cutout", "split_screen"],
        pace_sec_per_scene=(4.5, 8.5),
        author_entry_rules="Автор комментирует тесты из PiP-окна и выходит в cutout на вердикте.",
        default_transition="cut",
    ),
    "automation_demo": TemplateConfig(
        id="automation_demo",
        title_ru="Демонстрация автоматизации",
        description="Пошаговый разбор бизнес-процесса: до/после, пайплайн агентов, экономия времени.",
        visual_theme="editorial_dark",
        palette={"bg": "#0B0F17", "surface": "#141C2B", "ink": "#F6F6F2", "accent": "#15935D", "danger": "#DC2626"},
        ratios={"motion": 0.60, "avatar_hybrid": 0.25, "sticker": 0.15},
        preferred_placements=["cutout", "layered", "pip", "dynamic"],
        pace_sec_per_scene=(5.0, 9.0),
        author_entry_rules="Хук в графике, автор вводит проблему, гибридный показ пайплайна с вырезанным автором, финал LeaduxAI.",
        default_transition="fade",
    ),
    "news": TemplateConfig(
        id="news",
        title_ru="Новостной ролик",
        description="Быстрый темп, вырезки заголовков, факты с датами и короткий экспертный комментарий автора.",
        visual_theme="paper_editorial",
        palette={"bg": "#F6F6F2", "surface": "#E6E2D8", "ink": "#0B0F17", "accent": "#DC2626", "danger": "#DC2626"},
        ratios={"motion": 0.55, "avatar_hybrid": 0.25, "sticker": 0.20},
        preferred_placements=["fullscreen", "pip", "cutout"],
        pace_sec_per_scene=(3.5, 6.5),
        author_entry_rules="Короткое экспертное включение 5–7 сек в середине и острые реакции стикерами.",
        default_transition="cut",
    ),
    "client_case": TemplateConfig(
        id="client_case",
        title_ru="Кейс клиента",
        description="Точка А → внедрённое решение → измеримый результат с высоким доверием к автору.",
        visual_theme="tactile_desk",
        palette={"bg": "#15120E", "surface": "#F2E6CE", "ink": "#161310", "accent": "#15935D", "danger": "#B91C1C"},
        ratios={"motion": 0.50, "avatar_hybrid": 0.35, "sticker": 0.15},
        preferred_placements=["fullscreen", "layered", "cutout"],
        pace_sec_per_scene=(5.5, 9.5),
        author_entry_rules="Автор лично представляет задачу и итог, цифры и архитектура идут чистым моушеном.",
        default_transition="fade",
    ),
    "promo": TemplateConfig(
        id="promo",
        title_ru="Рекламный ролик",
        description="Динамичный оффер без агрессивных клише: боль → демонстрация системы → понятный следующий шаг.",
        visual_theme="studio_contrast",
        palette={"bg": "#0B0F17", "surface": "#182132", "ink": "#FFFFFF", "accent": "#15935D", "danger": "#DC2626"},
        ratios={"motion": 0.55, "avatar_hybrid": 0.30, "sticker": 0.15},
        preferred_placements=["dynamic", "cutout", "fullscreen"],
        pace_sec_per_scene=(3.5, 7.0),
        author_entry_rules="Сильное личное обращение на входе/выходе, середина — быстрая предметная графика.",
        default_transition="zoom",
    ),
    "tool_comparison": TemplateConfig(
        id="tool_comparison",
        title_ru="Сравнение инструментов",
        description="Противопоставление двух подходов или сервисов (A vs B) без скучных таблиц.",
        visual_theme="paper_editorial",
        palette={"bg": "#F6F6F2", "surface": "#E5E0D5", "ink": "#0B0F17", "accent": "#15935D", "danger": "#DC2626"},
        ratios={"motion": 0.65, "avatar_hybrid": 0.20, "sticker": 0.15},
        preferred_placements=["split_screen", "cutout", "pip"],
        pace_sec_per_scene=(4.5, 8.0),
        author_entry_rules="Автор появляется в split-screen и на итоговом выборе инструмента.",
        default_transition="wipe",
    ),
    "story": TemplateConfig(
        id="story",
        title_ru="История (Documentary)",
        description="Нарратив в духе тактильной документалки (EarnEdits / Vox): стол, бумаги, штампы, живой рассказчик.",
        visual_theme="tactile_desk",
        palette={"bg": "#14100C", "surface": "#F2E6CE", "ink": "#161310", "accent": "#15935D", "danger": "#B91C1C"},
        ratios={"motion": 0.55, "avatar_hybrid": 0.25, "sticker": 0.20},
        preferred_placements=["cutout", "layered", "fullscreen"],
        pace_sec_per_scene=(5.0, 9.0),
        author_entry_rules="Автор как рассказчик-комментатор в ключевых поворотах истории.",
        default_transition="fade",
    ),
    "video_podcast": TemplateConfig(
        id="video_podcast",
        title_ru="Видеоподкаст / Экспертный монолог",
        description="Более высокая доля присутствия автора, дополненная кинетическими выносками и инфографикой.",
        visual_theme="studio_contrast",
        palette={"bg": "#0D111A", "surface": "#161E2E", "ink": "#F6F6F2", "accent": "#15935D", "danger": "#DC2626"},
        ratios={"motion": 0.35, "avatar_hybrid": 0.50, "sticker": 0.15},
        preferred_placements=["fullscreen", "layered", "pip"],
        pace_sec_per_scene=(6.0, 10.0),
        author_entry_rules="Автор ведёт диалог, а графика мягко иллюстрирует ключевые тезисы на фоне и сбоку.",
        default_transition="fade",
    ),
}


def get_template(template_id: str) -> TemplateConfig:
    if template_id not in TEMPLATES:
        raise KeyError(f"Unknown template '{template_id}'. Available: {', '.join(sorted(TEMPLATES))}")
    return TEMPLATES[template_id]


def list_templates() -> List[Dict[str, object]]:
    return [
        {
            "id": t.id,
            "title_ru": t.title_ru,
            "description": t.description,
            "visual_theme": t.visual_theme,
            "ratios": t.ratios,
            "preferred_placements": t.preferred_placements,
        }
        for t in TEMPLATES.values()
    ]
