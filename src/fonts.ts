import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

// Fonts are bundled in public/fonts (SIL Open Font License) so renders never depend on the network.
export const serif = "CF Serif";
export const serifItalic = "CF Serif";
export const sans = "CF Sans";

const faces: [string, string, string, "normal" | "italic"][] = [
  [serif, "fonts/cormorant-garamond-latin-500-normal.woff2", "500", "normal"],
  [serif, "fonts/cormorant-garamond-latin-600-normal.woff2", "600", "normal"],
  [serif, "fonts/cormorant-garamond-latin-500-italic.woff2", "500", "italic"],
  [sans, "fonts/inter-latin-400-normal.woff2", "400", "normal"],
  [sans, "fonts/inter-latin-500-normal.woff2", "500", "normal"],
  [sans, "fonts/inter-latin-700-normal.woff2", "700", "normal"],
  [sans, "fonts/inter-latin-800-normal.woff2", "800", "normal"],
];
for (const [family, file, weight, style] of faces) {
  loadFont({ family, url: staticFile(file), weight, style });
}
