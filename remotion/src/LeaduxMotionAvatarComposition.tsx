import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AvatarLayer, AvatarSceneConfig } from "./AvatarLayer";
import { fontCondensed, fontEditorialSerif, fontHead, fontTypewriter } from "./fonts";

export interface SubtitleWord {
  word: string;
  start: number;
  end: number;
}

export interface SubtitlePhrase {
  id: string;
  start: number;
  end: number;
  text: string;
  words: SubtitleWord[];
}

export interface SceneVisual {
  style?: string;
  theme?: string;
  kicker?: string;
  headline?: string;
  headlinePosition?: "top" | "lower";
  subtext?: string;
  accentWord?: string;
  metric?: string;
  items?: string[];
  transition?: string;
}

export interface StoryboardScene {
  id: string;
  type: "motion" | "sticker" | "avatar" | "hybrid" | "media";
  start: number;
  duration: number;
  startFrame?: number;
  durationInFrames?: number;
  purpose: string;
  narration?: string;
  visual?: SceneVisual;
  sticker?: {
    mood: string;
    publicSrc?: string | null;
    position?: string;
    scale?: number;
    label?: string;
  };
  avatar?: AvatarSceneConfig;
  media?: {
    publicSrc?: string | null;
    kind?: "image" | "video";
    caption?: string;
    fullBleed?: boolean;
    objectPosition?: string;
  };
}

export interface LeaduxMotionAvatarProps {
  project: string;
  topic?: string;
  format?: string;
  width?: number;
  height?: number;
  fps?: number;
  duration?: number;
  totalFrames?: number;
  visualTheme?: string;
  palette?: {
    bg: string;
    surface: string;
    ink: string;
    accent: string;
    danger: string;
  };
  masterAudioPublic?: string | null;
  backgroundMusicPublic?: string | null;
  subtitles?: SubtitlePhrase[];
  scenes?: StoryboardScene[];
}

export const defaultAvatarProps: LeaduxMotionAvatarProps = {
  project: "leadux-motion-avatar-default",
  topic: "LeadUX Motion Avatar Engine",
  format: "9:16",
  width: 1080,
  height: 1920,
  fps: 30,
  duration: 10,
  totalFrames: 300,
  visualTheme: "editorial_dark",
  palette: {
    bg: "#0B0F17",
    surface: "#131A26",
    ink: "#F6F6F2",
    accent: "#15935D",
    danger: "#DC2626",
  },
  scenes: [
    {
      id: "scene_001",
      type: "motion",
      start: 0,
      duration: 10,
      startFrame: 0,
      durationInFrames: 300,
      purpose: "hook",
      visual: {
        kicker: "LEADUXAI",
        headline: "MOTION AVATAR ENGINE",
        subtext: "Моушен-графика + реалистичный аватар + стикеры",
      },
    },
  ],
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// =========================================================================
// LAYER 1 & 2: Editorial Background + Motivated Parallax Motion Graphics
// =========================================================================
const EditorialSceneBackground: React.FC<{
  theme: string;
  palette: NonNullable<LeaduxMotionAvatarProps["palette"]>;
  metric?: string;
  durationInFrames: number;
  isHybridLayered?: boolean;
}> = ({ theme, palette, metric, durationInFrames, isHybridLayered }) => {
  const frame = useCurrentFrame();
  const drift = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, -28], clamp);
  const bgScale = interpolate(frame, [0, Math.max(1, durationInFrames)], [1.01, 1.05], clamp);
  const isLight = theme === "paper_editorial";

  return (
    <AbsoluteFill style={{ backgroundColor: palette.bg, overflow: "hidden" }}>
      {theme === "tactile_desk" ? (
        <Img
          src={staticFile("assets/tactile/bg_dark_wood.jpg")}
          style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${bgScale})` }}
        />
      ) : (
        <Img
          src={staticFile("assets/editorial_paper_bg.jpg")}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: isLight ? 0.34 : 0.08,
            transform: `scale(${bgScale}) translateY(${drift}px)`,
          }}
        />
      )}

      {/* Subtle architectural accent rules (NEVER neon grids or SaaS boxes) */}
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 72,
          width: 1,
          background: isLight ? "rgba(11,15,23,0.10)" : "rgba(246,246,242,0.08)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          right: 72,
          width: 1,
          background: isLight ? "rgba(11,15,23,0.10)" : "rgba(246,246,242,0.08)",
        }}
      />

      {/* Layer 2: Oversized background editorial metric BEHIND avatar in layered/hybrid mode */}
      {metric && (
        <div
          style={{
            position: "absolute",
            top: isHybridLayered ? 560 : 620,
            left: 56,
            right: 56,
            textAlign: "center",
            fontFamily: fontCondensed,
            fontSize: isHybridLayered ? 230 : 190,
            fontWeight: 700,
            lineHeight: 0.9,
            letterSpacing: "-0.03em",
            color: palette.accent,
            opacity: isHybridLayered ? 0.24 : 0.95,
            transform: `translateY(${drift * 0.7}px)`,
            pointerEvents: "none",
            zIndex: 5,
          }}
        >
          {metric}
        </div>
      )}

      {/* Soft cinematic vignette */}
      <AbsoluteFill
        style={{
          background: isLight
            ? "radial-gradient(ellipse 85% 75% at 50% 45%, transparent 50%, rgba(11,15,23,0.14) 100%)"
            : "radial-gradient(ellipse 80% 70% at 50% 40%, rgba(21,147,93,0.07) 0%, rgba(5,8,14,0.68) 100%)",
          pointerEvents: "none",
        }}
      />
    </AbsoluteFill>
  );
};

// =========================================================================
// SINGLE SCENE RENDERER (7-LAYER COMPOSITING STACK)
// =========================================================================
const SceneRenderer: React.FC<{
  scene: StoryboardScene;
  palette: NonNullable<LeaduxMotionAvatarProps["palette"]>;
  theme: string;
}> = ({ scene, palette, theme }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dur = scene.durationInFrames || Math.max(1, Math.round(scene.duration * fps));
  const vis = scene.visual || {};

  const transition = vis.transition || "fade";
  const transOpacity =
    transition === "cut" ? 1 : interpolate(frame, [0, 7], [0, 1], clamp);
  const transY =
    transition === "slide"
      ? interpolate(frame, [0, 10], [42, 0], { ...clamp, easing: Easing.out(Easing.cubic) })
      : 0;
  const transScale =
    transition === "zoom"
      ? interpolate(frame, [0, 10], [0.95, 1], { ...clamp, easing: Easing.out(Easing.cubic) })
      : 1;

  const headSpr = spring({ frame, fps, config: { damping: 16, stiffness: 150 } });
  const headY = interpolate(headSpr, [0, 1], [34, 0]);

  const isFullscreenAvatar = scene.type === "avatar" && scene.avatar?.placement === "fullscreen";
  const isSplitScreen = scene.avatar?.placement === "split_screen";
  const isLayered = scene.avatar?.placement === "layered";
  const isLight = theme === "paper_editorial" && !isFullscreenAvatar;
  const textColor = isLight ? "#0B0F17" : "#F6F6F2";
  const mutedColor = isLight ? "#475569" : "rgba(246,246,242,0.78)";

  const headline = vis.headline || "";
  const items = vis.items || [];

  const renderHeadline = () => {
    if (!vis.accentWord || !headline.toLowerCase().includes(vis.accentWord.toLowerCase())) {
      return headline;
    }
    const idx = headline.toLowerCase().indexOf(vis.accentWord.toLowerCase());
    const before = headline.slice(0, idx);
    const match = headline.slice(idx, idx + vis.accentWord.length);
    const after = headline.slice(idx + vis.accentWord.length);
    return (
      <>
        {before}
        <span style={{ color: scene.purpose === "problem-explanation" ? palette.danger : palette.accent }}>
          {match}
        </span>
        {after}
      </>
    );
  };

  return (
    <AbsoluteFill
      style={{
        opacity: transOpacity,
        transform: `translateY(${transY}px) scale(${transScale})`,
      }}
    >
      {/* LAYERS 1 & 2: Background + Background Motion Graphics */}
      <EditorialSceneBackground
        theme={theme}
        palette={palette}
        metric={vis.metric}
        durationInFrames={dur}
        isHybridLayered={isLayered || scene.type === "hybrid"}
      />

      {/* LAYER 3: Avatar Layer (when scene is avatar or hybrid) */}
      {(scene.type === "avatar" || scene.type === "hybrid") && scene.avatar && (
        <AvatarLayer avatar={scene.avatar} durationInFrames={dur} theme={theme} />
      )}

      {/* MEDIA LAYER (if type === "media") */}
      {scene.type === "media" && scene.media?.publicSrc && (
        scene.media.fullBleed ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              overflow: "hidden",
              zIndex: 12,
            }}
          >
            <Img
              src={staticFile(scene.media.publicSrc)}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: scene.media.objectPosition || "center center",
                transform: `scale(${interpolate(frame, [0, dur], [1.02, 1.08], {
                  ...clamp,
                  easing: Easing.inOut(Easing.quad),
                })})`,
                filter: "contrast(1.04) saturate(1.02)",
              }}
            />
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "linear-gradient(180deg, rgba(11,15,23,0.68) 0%, rgba(11,15,23,0.08) 26%, rgba(11,15,23,0.12) 56%, rgba(11,15,23,0.92) 100%)",
                pointerEvents: "none",
              }}
            />
          </div>
        ) : (
          <div
            style={{
              position: "absolute",
              top: 520,
              left: 72,
              right: 72,
              height: 760,
              borderRadius: 18,
              overflow: "hidden",
              border: "2px solid rgba(246,246,242,0.22)",
              boxShadow: "0 24px 48px rgba(0,0,0,0.55)",
              zIndex: 12,
            }}
          >
            <Img
              src={staticFile(scene.media.publicSrc)}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: scene.media.objectPosition || "center center",
              }}
            />
          </div>
        )
      )}

      {/* LAYER 4: Foreground Motion Graphics — Typographic Process Rows / Accent Badges (NO SaaS cards!) */}
      {items.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: isSplitScreen ? 510 : 620,
            left: 72,
            right: scene.type === "hybrid" && scene.avatar?.placement === "cutout" ? 410 : 72,
            display: "flex",
            flexDirection: "column",
            gap: 28,
            zIndex: 20,
          }}
        >
          {items.map((item, idx) => {
            const appearAt = 14 + idx * 24;
            const itemSpr = spring({
              frame: Math.max(0, frame - appearAt),
              fps,
              config: { damping: 15, stiffness: 150 },
            });
            const itemOpacity = interpolate(frame - appearAt, [0, 8], [0, 1], clamp);
            const itemX = interpolate(itemSpr, [0, 1], [-32, 0]);
            return (
              <div
                key={idx}
                style={{
                  opacity: itemOpacity,
                  transform: `translateX(${itemX}px)`,
                  borderBottom: `2px solid ${isLight ? "rgba(11,15,23,0.14)" : "rgba(246,246,242,0.16)"}`,
                  paddingBottom: 18,
                  display: "flex",
                  alignItems: "baseline",
                  gap: 20,
                }}
              >
                <span
                  style={{
                    fontFamily: fontTypewriter,
                    fontSize: 34,
                    fontWeight: 700,
                    color: palette.accent,
                  }}
                >
                  0{idx + 1}
                </span>
                <span
                  style={{
                    fontFamily: fontHead,
                    fontSize: 38,
                    fontWeight: 800,
                    color: textColor,
                    lineHeight: 1.2,
                  }}
                >
                  {item}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* LAYER 4B: Existing Realistic Author Sticker (when scene type === "sticker") */}
      {scene.type === "sticker" && scene.sticker?.publicSrc && (
        <div
          style={{
            position: "absolute",
            bottom: 245,
            right: scene.sticker.position === "bottom-left" ? undefined : 64,
            left: scene.sticker.position === "bottom-left" ? 64 : undefined,
            width: Math.round(490 * (scene.sticker.scale || 0.9)),
            height: Math.round(620 * (scene.sticker.scale || 0.9)),
            transform: `translateY(${interpolate(headSpr, [0, 1], [110, 0])}px) rotate(-1.5deg)`,
            filter: "drop-shadow(0 28px 40px rgba(0,0,0,0.72))",
            zIndex: 22,
            pointerEvents: "none",
          }}
        >
          <Img
            src={staticFile(scene.sticker.publicSrc)}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        </div>
      )}

      {/* LAYER 5: Screen-Space Kinetic Typography (strictly inside Safe Area, never overlapping avatar face) */}
      <div
        style={{
          position: "absolute",
          ...(vis.headlinePosition === "lower"
            ? { bottom: scene.purpose === "cta" ? 450 : 420 }
            : { top: 236 }),
          left: 72,
          right: 72,
          zIndex: 25,
          transform: `translateY(${headY}px)`,
        }}
      >
        {vis.metric && scene.media?.fullBleed && (
          <div
            style={{
              fontFamily: fontCondensed,
              fontSize: 128,
              fontWeight: 700,
              lineHeight: 0.92,
              letterSpacing: "-0.02em",
              color: scene.purpose === "problem-explanation" ? palette.danger : palette.accent,
              textShadow: "0 10px 30px rgba(0,0,0,0.85)",
              marginBottom: 14,
            }}
          >
            {vis.metric}
          </div>
        )}
        <div
          style={{
            fontFamily: fontCondensed,
            fontSize: isFullscreenAvatar || scene.media?.fullBleed ? 76 : 92,
            fontWeight: 700,
            color: textColor,
            lineHeight: 1.02,
            letterSpacing: "0.01em",
            textShadow: isLight ? undefined : "0 8px 28px rgba(0,0,0,0.72)",
          }}
        >
          {renderHeadline()}
        </div>

        {vis.subtext && vis.subtext !== scene.narration && !isFullscreenAvatar && items.length === 0 && (
          <div
            style={{
              marginTop: 22,
              fontFamily: fontHead,
              fontSize: 38,
              fontWeight: 600,
              color: mutedColor,
              lineHeight: 1.32,
              maxWidth: scene.type === "hybrid" && scene.avatar?.placement === "cutout" ? 600 : 900,
            }}
          >
            {vis.subtext}
          </div>
        )}
      </div>

      {/* LAYER 5B: CTA LeaduxAI Banner on final CTA scene */}
      {scene.purpose === "cta" && (
        <div
          style={{
            position: "absolute",
            left: 88,
            right: 88,
            bottom: 240,
            zIndex: 32,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background: "linear-gradient(135deg, #15935D 0%, #0F764A 100%)",
              color: "#FFFFFF",
              padding: "22px 40px",
              borderRadius: 12,
              border: "2px solid rgba(255,255,255,0.65)",
              boxShadow: "0 20px 44px rgba(0,0,0,0.6)",
              textAlign: "center",
            }}
          >
            <div style={{ fontFamily: fontCondensed, fontSize: 52, fontWeight: 700, letterSpacing: "0.04em" }}>
              ПОДПИСЫВАЙСЯ НА LEADUXAI
            </div>
            <div style={{ fontFamily: fontTypewriter, fontSize: 22, marginTop: 4, opacity: 0.92 }}>
              ВНЕДРЕНИЕ ИИ И СИСТЕМ ДЛЯ БИЗНЕСА
            </div>
          </div>
        </div>
      )}

      {/* LAYER 7: Top Editorial Rubric & Branding inside Top Safe Area (y=152) */}
      <div
        style={{
          position: "absolute",
          top: 152,
          left: 72,
          right: 72,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          zIndex: 30,
        }}
      >
        <div
          style={{
            background: palette.accent,
            color: "#FFFFFF",
            fontFamily: fontTypewriter,
            fontSize: 22,
            fontWeight: 700,
            padding: "8px 18px",
            borderRadius: 4,
            letterSpacing: "0.06em",
          }}
        >
          {vis.kicker || "LEADUXAI"}
        </div>
        <div
          style={{
            fontFamily: fontEditorialSerif,
            fontSize: 28,
            fontWeight: 700,
            color: textColor,
            opacity: 0.9,
          }}
        >
          Leadux<span style={{ color: palette.accent }}>AI</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// =========================================================================
// LAYER 6: Synchronized Russian Word-Highlighted Subtitles (Safe Area)
// =========================================================================
const SynchronizedSubtitles: React.FC<{
  subtitles: SubtitlePhrase[];
  accentColor: string;
  hideOnCta?: boolean;
}> = ({ subtitles, accentColor, hideOnCta = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (hideOnCta || !subtitles || subtitles.length === 0) return null;

  const t = frame / fps;
  const active = subtitles.find((p) => t >= p.start - 0.05 && t <= p.end + 0.15);
  if (!active) return null;

  return (
    <div
      style={{
        position: "absolute",
        bottom: 245,
        left: 72,
        right: 72,
        display: "flex",
        justifyContent: "center",
        zIndex: 40,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          background: "rgba(11, 15, 23, 0.84)",
          padding: "14px 26px",
          borderRadius: 12,
          border: "1px solid rgba(246,246,242,0.16)",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "8px 12px",
          maxWidth: 920,
          boxShadow: "0 14px 32px rgba(0,0,0,0.55)",
        }}
      >
        {(active.words || []).map((w, idx) => {
          const isCurrent = t >= w.start - 0.04 && t <= w.end + 0.06;
          return (
            <span
              key={idx}
              style={{
                fontFamily: fontHead,
                fontSize: 40,
                fontWeight: 800,
                color: isCurrent ? accentColor : "#F6F6F2",
                transform: isCurrent ? "scale(1.06)" : "scale(1)",
                lineHeight: 1.18,
              }}
            >
              {w.word}
            </span>
          );
        })}
      </div>
    </div>
  );
};

// =========================================================================
// ROOT UNIVERSAL COMPOSITION: LeaduxMotionAvatar
// =========================================================================
export const LeaduxMotionAvatarComposition: React.FC<LeaduxMotionAvatarProps> = (incoming) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const props = { ...defaultAvatarProps, ...incoming };
  const palette = props.palette || defaultAvatarProps.palette!;
  const theme = props.visualTheme || "editorial_dark";
  const scenes = props.scenes || defaultAvatarProps.scenes!;
  const subtitles = props.subtitles || [];

  // Keep subtitles clear of bottom CTA banner on the final CTA scene
  const currentTime = frame / fps;
  const activeScene = scenes.find((s) => currentTime >= s.start && currentTime < s.start + s.duration);
  const isCtaNow = activeScene?.purpose === "cta";

  const musicVol =
    0.13 *
    interpolate(frame, [0, 18], [0, 1], clamp) *
    interpolate(frame, [Math.max(1, durationInFrames - 45), durationInFrames - 2], [1, 0], clamp);

  return (
    <AbsoluteFill style={{ backgroundColor: palette.bg }}>
      {/* Single Continuous Master Audio Track (never re-synthesized per scene) */}
      {props.masterAudioPublic && (
        <Audio src={staticFile(props.masterAudioPublic)} volume={1.0} />
      )}

      {/* Subtle Background Music Bed */}
      {props.backgroundMusicPublic && (
        <Audio src={staticFile(props.backgroundMusicPublic)} volume={musicVol} />
      )}

      {/* Continuous Sequence of Directed Scenes */}
      {scenes.map((scene) => {
        const from = scene.startFrame ?? Math.round(scene.start * fps);
        const dur = scene.durationInFrames ?? Math.max(1, Math.round(scene.duration * fps));
        return (
          <Sequence key={scene.id} from={from} durationInFrames={dur}>
            <SceneRenderer scene={scene} palette={palette} theme={theme} />
          </Sequence>
        );
      })}

      {/* Synchronized Subtitles */}
      <SynchronizedSubtitles
        subtitles={subtitles}
        accentColor={palette.accent}
        hideOnCta={isCtaNow}
      />
    </AbsoluteFill>
  );
};
