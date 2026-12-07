import "./index.css";
import { Composition } from "remotion";
import {
  LeaduxMotionAvatarComposition,
  LeaduxMotionAvatarProps,
  defaultAvatarProps,
} from "./LeaduxMotionAvatarComposition";
import {
  SavitskayaEp1V3Composition,
  SAVITSKAYA_EP1_DURATION,
  SAVITSKAYA_EP1_FPS,
} from "./SavitskayaEp1V3Composition";
import {
  SavitskayaEp2V3Composition,
  SAVITSKAYA_EP2_DURATION,
  SAVITSKAYA_EP2_FPS,
} from "./SavitskayaEp2V3Composition";
import { SavitskayaCoverComposition } from "./SavitskayaCovers";
import {
  PinterestBusinessV3Composition,
  PINTEREST_BUSINESS_DURATION,
  PINTEREST_BUSINESS_FPS,
} from "./PinterestBusinessV3Composition";
import { PinterestCoverComposition } from "./PinterestCover";
import {
  MusicOnBonesV3Composition,
  MUSIC_ON_BONES_DURATION,
  MUSIC_ON_BONES_FPS,
} from "./MusicOnBonesV3Composition";
import { MusicOnBonesCoverComposition } from "./MusicOnBonesCover";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* 1. Historical Documentary v3 Example — Music on the Bones */}
      <Composition
        id="MusicOnBonesCover"
        component={MusicOnBonesCoverComposition}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="MusicOnBonesV3"
        component={MusicOnBonesV3Composition}
        durationInFrames={MUSIC_ON_BONES_DURATION}
        fps={MUSIC_ON_BONES_FPS}
        width={1080}
        height={1920}
      />

      {/* 2. Business & Editorial v3 Example — Pinterest Automation */}
      <Composition
        id="PinterestBusinessCover"
        component={PinterestCoverComposition}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="PinterestBusinessV3"
        component={PinterestBusinessV3Composition}
        durationInFrames={PINTEREST_BUSINESS_DURATION}
        fps={PINTEREST_BUSINESS_FPS}
        width={1080}
        height={1920}
      />

      {/* 3. Two-Part Historical Documentary Series v3 Example */}
      <Composition
        id="SavitskayaCover1"
        component={SavitskayaCoverComposition as any}
        defaultProps={{ episode: 1 }}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="SavitskayaCover2"
        component={SavitskayaCoverComposition as any}
        defaultProps={{ episode: 2 }}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="SavitskayaEp1V3"
        component={SavitskayaEp1V3Composition}
        durationInFrames={SAVITSKAYA_EP1_DURATION}
        fps={SAVITSKAYA_EP1_FPS}
        width={1080}
        height={1920}
      />
      <Composition
        id="SavitskayaEp2V3"
        component={SavitskayaEp2V3Composition}
        durationInFrames={SAVITSKAYA_EP2_DURATION}
        fps={SAVITSKAYA_EP2_FPS}
        width={1080}
        height={1920}
      />

      {/* 4. Data-Driven 7-Layer Motion + Talking Avatar Engine */}
      <Composition
        id="LeaduxMotionAvatar"
        component={LeaduxMotionAvatarComposition as any}
        durationInFrames={300}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={defaultAvatarProps as any}
        calculateMetadata={({ props }) => {
          const p = props as unknown as LeaduxMotionAvatarProps;
          const fps = p.fps ?? 30;
          const frames = p.totalFrames ?? Math.max(1, Math.round((p.duration ?? 10) * fps));
          return {
            durationInFrames: frames,
            fps,
            width: p.width ?? 1080,
            height: p.height ?? 1920,
          };
        }}
      />
    </>
  );
};
