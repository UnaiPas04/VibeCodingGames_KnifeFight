// Color conversions (HSV and RGB <-> hex). Pure functions, unit tested; also used by tools/palette-editor.html.
// HSV here: h in degrees [0, 360), s and v in percent [0, 100]. RGB channels are 0-255.

/** @typedef {{h: number, s: number, v: number}} Hsv */
/** @typedef {{r: number, g: number, b: number}} Rgb */

/** Decimals kept in palette.json: one is enough for any RGB color to survive the HSV round trip. */
export const HSV_DECIMALS = 1;

/**
 * @param {Hsv} hsv
 * @param {number} [decimals]
 * @returns {Hsv}
 */
export function roundHsv({ h, s, v }, decimals = 0) {
  const k = 10 ** decimals;
  const round = (/** @type {number} */ x) => Math.round(x * k) / k;
  return { h: round(h) % 360, s: round(s), v: round(v) };
}

/** @param {string} hex '#rrggbb' @returns {Rgb} */
export function hexToRgb(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`hexToRgb: expected #rrggbb, got ${hex}`);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return { r, g, b };
}

/** @param {Rgb} rgb @returns {string} '#rrggbb' */
export function rgbToHex({ r, g, b }) {
  return `#${[r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * @param {Hsv} hsv
 * @returns {string} '#rrggbb'
 */
export function hsvToHex({ h, s, v }) {
  const hue = (((h % 360) + 360) % 360) / 60;
  const sat = clamp01(s / 100);
  const val = clamp01(v / 100);
  const chroma = val * sat;
  const x = chroma * (1 - Math.abs((hue % 2) - 1));
  const m = val - chroma;
  const [r, g, b] = [
    [chroma, x, 0],
    [x, chroma, 0],
    [0, chroma, x],
    [0, x, chroma],
    [x, 0, chroma],
    [chroma, 0, x]
  ][Math.floor(hue) % 6];
  return `#${[r, g, b].map((c) => Math.round((c + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Blend two colors: t = 0 gives `a`, t = 1 gives `b` (clamped).
 * @param {string} a '#rrggbb'
 * @param {string} b '#rrggbb'
 * @param {number} t
 * @returns {string} '#rrggbb'
 */
export function mixHex(a, b, t) {
  const k = Math.min(1, Math.max(0, t));
  const [x, y] = [hexToRgb(a), hexToRgb(b)];
  return rgbToHex({ r: x.r + (y.r - x.r) * k, g: x.g + (y.g - x.g) * k, b: x.b + (y.b - x.b) * k });
}

/**
 * @param {string} hex '#rrggbb'
 * @param {number} [decimals] Rounding of the result (whole numbers by default).
 * @returns {Hsv}
 */
export function hexToHsv(hex, decimals = 0) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`hexToHsv: expected #rrggbb, got ${hex}`);
  const { r, g, b } = Object.fromEntries(Object.entries(hexToRgb(hex)).map(([k, c]) => [k, c / 255]));
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return roundHsv({ h: (h + 360) % 360, s: max ? (d / max) * 100 : 0, v: max * 100 }, decimals);
}

/**
 * Check a palette file's content and return its colors as hex. Throws a clear error if invalid.
 * @param {unknown} data Parsed palette.json: {colors: Hsv[]}.
 * @param {number} min Fewest colors allowed (one per crab of a full lobby).
 * @returns {string[]}
 */
export function paletteToHex(data, min) {
  const colors = /** @type {{colors?: unknown}} */ (data)?.colors;
  if (!Array.isArray(colors)) throw new Error('palette.json: "colors" must be a list of {h, s, v}');
  const hex = colors.map((c, i) => {
    const ok = c && ['h', 's', 'v'].every((k) => Number.isFinite(c[k]));
    if (!ok) throw new Error(`palette.json: color ${i + 1} needs numeric h, s and v`);
    return hsvToHex(c);
  });
  if (hex.length < min) throw new Error(`palette.json: needs at least ${min} colors (one per crab), has ${hex.length}`);
  const repeated = hex.find((c, i) => hex.indexOf(c) !== i);
  if (repeated) throw new Error(`palette.json: color ${repeated} appears twice`);
  return hex;
}

/** @param {number} x */
const clamp01 = (x) => Math.min(1, Math.max(0, x));
