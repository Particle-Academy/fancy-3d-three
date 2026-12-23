/**
 * The adapter's own default colours, as kit theme tokens.
 *
 * WebGL takes colours as values, so `var(--fancy-...)` means nothing to it: the
 * tokens are read from an element's computed style when the mesh is built. Each
 * default lists the names to try, most specific first, then the colour it has
 * always been. This file is the same in fancy-3d-babylon and fancy-3d-three.
 */
const DEFAULTS = {
  stage: { tokens: ["--fancy-3d-stage-bg", "--fancy-surface-dark"], fallback: "#06080f" },
  monitor: { tokens: ["--fancy-3d-monitor-bg", "--fancy-surface-dark"], fallback: "#0b1220" },
  bezel: { tokens: ["--fancy-3d-monitor-bezel", "--fancy-p-neutral-950"], fallback: "#0b0f17" },
  signPost: { tokens: ["--fancy-3d-sign-post", "--fancy-p-neutral-800"], fallback: "#1f2937" },
  building: { tokens: ["--fancy-3d-building", "--fancy-p-neutral-600"], fallback: "#475569" },
} as const;

export type DefaultColor = keyof typeof DEFAULTS;

/** Hex in any CSS length as `#rrggbb` (alpha dropped), or null when it is not hex. */
export function hex6(value: string): string | null {
  if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(value)) return value.slice(0, 7);
  if (/^#[0-9a-f]{3,4}$/i.test(value)) return `#${[...value.slice(1, 4)].map((c) => c + c).join("")}`;
  return null;
}

/** A CSS colour as `#rrggbb`, or null when the browser cannot read it. */
function toHex(value: string): string | null {
  const hex = hex6(value);
  if (hex) return hex;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  } catch {
    return null;
  }
  if (!ctx) return null;
  // An invalid value leaves fillStyle alone, so it shows as two different answers.
  ctx.fillStyle = "black";
  ctx.fillStyle = value;
  const first = ctx.fillStyle;
  ctx.fillStyle = "white";
  ctx.fillStyle = value;
  if (ctx.fillStyle !== first) return null;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  if (!a) return null;
  return `#${[r!, g!, b!].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * A default colour as `#rrggbb`: the first of its tokens set at `el` (the
 * document root when there is no element on the page), else the fixed colour.
 */
export function defaultColor(which: DefaultColor, el?: Element | null): string {
  const { tokens, fallback } = DEFAULTS[which];
  if (typeof document === "undefined") return fallback;
  const style = getComputedStyle(el?.isConnected ? el : document.documentElement);
  for (const name of tokens) {
    const raw = style.getPropertyValue(name).trim();
    const color = raw ? toHex(raw) : null;
    if (color) return color;
  }
  return fallback;
}

/** The same default as a CSS value, for the parts that are DOM. */
export function defaultColorCss(which: DefaultColor): string {
  const { tokens, fallback } = DEFAULTS[which];
  return tokens.reduceRight<string>((rest, name) => `var(${name}, ${rest})`, fallback);
}
