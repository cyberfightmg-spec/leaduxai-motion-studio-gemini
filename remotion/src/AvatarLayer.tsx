import React from "react";
import {
  Easing,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  Video,
} from "remotion";

export type AvatarPlacement =
  | "fullscreen"
  | "pip"
  | "cutout"
  | "split_screen"
  | "layered"
  | "dynamic";

export interface AvatarSceneConfig {
  provider: string;
  placement: AvatarPlacement;
  position?: "bottom-right" | "bottom-left" | "center" | "top-right" | "bottom-center";
  scale?: number;
  removeBackground?: boolean;
  mood?: string;
  publicVideoSrc?: string | null;
  publicMatteSrc?: string | null;
  isNative1080p?: boolean;
  sourceWidth?: number;
  sourceHeight?: number;
}

const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;

export const AvatarLayer: React.FC<{
  avatar: AvatarSceneConfig;
  durationInFrames: number;
  theme?: string;
}> = ({ avatar, durationInFrames, theme = "editorial_dark" }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  if (!avatar.publicVideoSrc || avatar.provider === "disabled") {
    return null;
  }

  const src = staticFile(avatar.publicVideoSrc);
  const placement = avatar.placement || "cutout";
  const baseScale = avatar.scale ?? 0.55;

  // Smooth entry and exit transitions (never abrupt blinking)
  const enterSpr = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 120, mass: 0.9 },
  });
  const exitOpacity = interpolate(
    frame,
    [Math.max(0, durationInFrames - 10), durationInFrames - 1],
    [1, 0],
    clamp
  );
  const entryOpacity = interpolate(frame, [0, 8], [0, 1], clamp);
  const opacity = Math.min(entryOpacity, exitOpacity);

  // Subtle lighting / color-grade integration matching dark vs paper editorial scenes
  const colorFilter =
    theme === "tactile_desk"
      ? "contrast(1.03) saturate(0.96) sepia(0.06)"
      : theme === "paper_editorial"
      ? "contrast(1.02) brightness(1.02)"
      : "contrast(1.04) saturate(1.02)";

  // 1. FULLSCREEN — Author takes primary frame with motivated gentle push-in
  if (placement === "fullscreen") {
    const pushScale = interpolate(frame, [0, durationInFrames], [1.02, 1.07], {
      ...clamp,
      easing: Easing.inOut(Easing.quad),
    });
    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          overflow: "hidden",
          opacity,
          zIndex: 12,
        }}
      >
        <Video
          src={src}
          muted
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: `scale(${pushScale})`,
            filter: colorFilter,
          }}
        />
        {/* Editorial bottom/top vignette so Safe Area typography & subtitles stay legible */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(180deg, rgba(11,15,23,0.72) 0%, rgba(11,15,23,0.12) 28%, rgba(11,15,23,0.12) 64%, rgba(11,15,23,0.88) 100%)",
            pointerEvents: "none",
          }}
        />
      </div>
    );
  }

  // 2. PICTURE-IN-PICTURE (PiP) — Clean editorial floating frame in lower corner
  if (placement === "pip") {
    const pipW = Math.round(width * Math.min(0.42, Math.max(0.30, baseScale)));
    const pipH = Math.round(pipW * 1.32);
    const pos = avatar.position || "bottom-right";
    const isLeft = pos === "bottom-left";
    const slideY = interpolate(enterSpr, [0, 1], [60, 0]);

    return (
      <div
        style={{
          position: "absolute",
          bottom: 340,
          left: isLeft ? 72 : undefined,
          right: isLeft ? undefined : 72,
          width: pipW,
          height: pipH,
          borderRadius: 24,
          overflow: "hidden",
          border: "3px solid rgba(246, 246, 242, 0.85)",
          boxShadow: "0 24px 48px rgba(0,0,0,0.62)",
          background: "#121824",
          opacity,
          transform: `translateY(${slideY}px)`,
          zIndex: 16,
        }}
      >
        <Video
          src={src}
          muted
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            filter: colorFilter,
          }}
        />
      </div>
    );
  }

  // 3. SPLIT SCREEN — Lower 44% dedicated to author, upper 56% to infographics
  if (placement === "split_screen") {
    const splitH = Math.round(height * 0.44);
    const slideY = interpolate(enterSpr, [0, 1], [120, 0]);
    return (
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: splitH,
          overflow: "hidden",
          borderTop: "3px solid rgba(21, 147, 93, 0.9)",
          boxShadow: "0 -20px 44px rgba(0,0,0,0.55)",
          background: "#0B0F17",
          opacity,
          transform: `translateY(${slideY}px)`,
          zIndex: 14,
        }}
      >
        <Video
          src={src}
          muted
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "center 22%",
            filter: colorFilter,
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(180deg, rgba(11,15,23,0.18) 0%, rgba(11,15,23,0.72) 100%)",
            pointerEvents: "none",
          }}
        />
      </div>
    );
  }

  // 4. DYNAMIC — Starts centered hero, smoothly glides to bottom-right as infographics enter
  if (placement === "dynamic") {
    const glide = interpolate(
      frame,
      [Math.round(durationInFrames * 0.25), Math.round(durationInFrames * 0.50)],
      [0, 1],
      { ...clamp, easing: Easing.inOut(Easing.cubic) }
    );
    const dynScale = interpolate(glide, [0, 1], [1.0, 0.78]);
    const dynX = interpolate(glide, [0, 1], [0, 175]);
    const dynY = interpolate(glide, [0, 1], [-40, 80]);
    const boxW = Math.round(width * 0.62);
    const boxH = Math.round(boxW * 1.32);

    return (
      <div
        style={{
          position: "absolute",
          left: (width - boxW) / 2,
          bottom: 245,
          width: boxW,
          height: boxH,
          opacity,
          transform: `translate(${dynX}px, ${dynY}px) scale(${dynScale})`,
          transformOrigin: "bottom center",
          filter: `${colorFilter} drop-shadow(0 26px 42px rgba(0,0,0,0.72))`,
          zIndex: 15,
          pointerEvents: "none",
        }}
      >
        <Video
          src={src}
          muted
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
          }}
        />
      </div>
    );
  }

  // 5 & 6. CUTOUT & LAYERED — Transparent alpha WebM author integrated into 7-layer editorial depth
  const isLayered = placement === "layered";
  const cutoutW = Math.round(width * (isLayered ? 0.56 : Math.min(0.62, Math.max(0.42, baseScale))));
  const cutoutH = Math.round(cutoutW * 1.32);
  const pos = avatar.position || (isLayered ? "center" : "bottom-right");
  const slideY = interpolate(enterSpr, [0, 1], [110, 0]);

  const leftPos =
    pos === "bottom-left"
      ? 48
      : pos === "center" || pos === "bottom-center"
      ? Math.round((width - cutoutW) / 2)
      : width - cutoutW - 48;

  return (
    <div
      style={{
        position: "absolute",
        left: leftPos,
        bottom: 230,
        width: cutoutW,
        height: cutoutH,
        opacity,
        transform: `translateY(${slideY}px)`,
        transformOrigin: "bottom center",
        filter: `${colorFilter} drop-shadow(0 28px 42px rgba(0,0,0,0.74))`,
        zIndex: isLayered ? 15 : 16,
        pointerEvents: "none",
      }}
    >
      <Video
        src={src}
        muted
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
        }}
      />
    </div>
  );
};
