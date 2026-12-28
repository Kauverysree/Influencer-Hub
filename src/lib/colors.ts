function lum(hex: string) {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
/** White or dark text, whichever is easier to read on this colour. */
export const readable = (bg: string) => ((lum(bg) + 0.05) / 0.0625 > 1.05 / (lum(bg) + 0.05) ? "#171826" : "#FFFFFF");
/** Darkens a colour until white-page text in it passes the 4.5 to 1 contrast rule. */
export function inkOf(hex: string) {
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const h = () => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  for (let i = 0; i < 40 && 1.05 / (lum(h()) + 0.05) < 4.9; i++) {
    r *= 0.94;
    g *= 0.94;
    b *= 0.94;
  }
  return h();
}
/* The first versions of the app used deep colours for steps, platforms and categories. Records that still hold one of them are shown in its light shade. */
const LIGHT: Record<string, string> = {
  "#C8780A": "#F6B795",
  "#B45309": "#F6B795",
  "#D9480F": "#F6B795",
  "#0B8F87": "#7CCFB4",
  "#0F766E": "#7CCFB4",
  "#15803D": "#93D7AE",
  "#C2410C": "#F3A6B9",
  "#B42318": "#F3A6B9",
  "#C4302B": "#F3A6B9",
  "#1D4ED8": "#A3CBF5",
  "#1877F2": "#A3CBF5",
  "#0A66C2": "#B4D3F3",
  "#7C3AED": "#C6B2F3",
  "#8A90A0": "#D0CBDD",
  "#667085": "#D0CBDD",
  "#C13584": "#EFA9CC",
  "#8A7A00": "#E8DDB0",
  "#333333": "#CBC7D6",
  "#6A55EE": "#F6B795",
  "#23243F": "#C6B2F3",
  "#9A8CF5": "#F3A6B9",
  "#3D31B8": "#A3CBF5",
  "#2C2F56": "#B4D3F3",
  "#5647CF": "#93D7AE",
  "#B3A9F8": "#FAD6BE",
  "#7B5CE6": "#D9CBF7",
  "#383B70": "#7CCFB4",
  "#4A35A8": "#EFA9CC",
  "#1A1B30": "#D0CBDD",
  "#CDC6FB": "#E8DDB0",
  "#8E7BF0": "#C6B2F3",
  "#5B4BC4": "#F3A6B9",
  "#A79AF6": "#A3CBF5",
  "#2F3266": "#93D7AE",
};
export const soft = (hex: string) => LIGHT[hex.toUpperCase()] ?? hex;
