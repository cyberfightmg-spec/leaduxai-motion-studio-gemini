import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadMontserrat } from "@remotion/google-fonts/Montserrat";
import { loadFont as loadNeucha } from "@remotion/google-fonts/Neucha";
import { loadFont as loadPTMono } from "@remotion/google-fonts/PTMono";
import { loadFont as loadPTSerif } from "@remotion/google-fonts/PTSerif";
import { loadFont as loadOswald } from "@remotion/google-fonts/Oswald";
import { loadFont as loadCaveat } from "@remotion/google-fonts/Caveat";

const inter = loadInter("normal", {
  weights: ["600", "700", "800", "900"],
  subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext"],
});

const neucha = loadNeucha("normal", {
  weights: ["400"],
  subsets: ["latin", "cyrillic"],
});

const montserrat = loadMontserrat("italic", {
  weights: ["600", "800"],
  subsets: ["latin", "cyrillic"],
});

const ptMono = loadPTMono("normal", {
  weights: ["400"],
  subsets: ["latin", "cyrillic"],
});

const ptSerif = loadPTSerif("normal", {
  weights: ["400", "700"],
  subsets: ["latin", "cyrillic"],
});

const oswald = loadOswald("normal", {
  weights: ["600", "700"],
  subsets: ["latin", "cyrillic"],
});

const caveat = loadCaveat("normal", {
  weights: ["700"],
  subsets: ["latin", "cyrillic"],
});

export const fontHead = inter.fontFamily;
export const fontLadder = montserrat.fontFamily;
export const fontHand = neucha.fontFamily;
export const fontTypewriter = ptMono.fontFamily;
export const fontEditorialSerif = ptSerif.fontFamily;
export const fontCondensed = oswald.fontFamily;
export const fontMarker = caveat.fontFamily;
