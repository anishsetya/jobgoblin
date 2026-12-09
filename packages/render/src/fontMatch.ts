// Chooses the installed font that sets the person's lines closest to how their file set them. Their own font is
// tried first (Typst finds fonts installed on the computer); when it's missing, a font made to the same widths
// (Carlito for Calibri) or the nearest common one of the same kind. A small leftover difference in width is evened
// out with letter spacing, so lines break where the person's did.
// Spec: ARCHITECTURE.md section 8.1 (the person's layout).
import type { NodeCompiler } from "@myriaddreamin/typst-ts-node-compiler";
import type { FontSample } from "./resumeLook";

export type FontChoice = { family: string; widthRatio: number; tracking: number };

// Fonts made to the same widths as a common one, so a resume set in one reflows the same in the other.
const SAME_WIDTH_FONTS: Record<string, readonly string[]> = {
  calibri: ["Carlito"],
  cambria: ["Caladea"],
  arial: ["Liberation Sans", "Arimo", "Helvetica"],
  helvetica: ["Arial", "Liberation Sans", "Arimo"],
  "times new roman": ["Liberation Serif", "Tinos", "Times"],
  times: ["Times New Roman", "Liberation Serif", "Tinos"],
  "courier new": ["Liberation Mono", "Cousine"],
};
const SANS_FALLBACKS = ["Calibri", "Carlito", "Arial", "Helvetica", "Liberation Sans", "Segoe UI", "DejaVu Sans"];
const SERIF_FALLBACKS = ["Times New Roman", "Liberation Serif", "Georgia", "Cambria", "Libertinus Serif", "New Computer Modern"];
const ALWAYS_THERE = ["Libertinus Serif", "New Computer Modern"]; // fonts that ship with Typst
const SERIF_NAMES = /times|georgia|garamond|cambria|book antiqua|palatino|baskerville|caslon|minion|libertinus|computer modern|serif|didot|bodoni/i;
const GOOD_ENOUGH = 0.02; // a font within 2% of the person's widths is taken without trying the rest
const MAX_TRACKING_EM = 0.03;
const WIDTHS_LABEL = "<jobgoblin-widths>";

// The candidates are tried in order: the first installed one within 2% of the person's widths is taken, and when
// none is that close, the closest. Libertinus Serif ships with Typst, so there is always an answer.
export function chooseFont(compiler: NodeCompiler, original: string, samples: readonly FontSample[]): FontChoice {
  const usable = samples.filter((sample) => sample.width > 0);
  let best: FontChoice | null = null;
  for (const family of candidates(original)) {
    const widths = measureWidths(compiler, family, usable);
    if (widths === null) continue; // not installed
    const choice = choiceFor(family, usable, widths);
    if (Math.abs(choice.widthRatio - 1) <= GOOD_ENOUGH) return choice;
    if (best === null || Math.abs(choice.widthRatio - 1) < Math.abs(best.widthRatio - 1)) best = choice;
  }
  return best ?? { family: "Libertinus Serif", widthRatio: 1, tracking: 0 };
}

function candidates(original: string): string[] {
  const key = original.trim().toLowerCase();
  const kind = SERIF_NAMES.test(original) ? SERIF_FALLBACKS : SANS_FALLBACKS;
  return [...new Set([original, ...(SAME_WIDTH_FONTS[key] ?? []), ...kind, ...ALWAYS_THERE])];
}

// The letter spacing that makes `family` set the sample as wide as the file did, in em; 0 when the difference is
// too small to be spacing. Used for spaced-out section titles.
const MIN_TITLE_TRACKING_EM = 0.01;
const MAX_TITLE_TRACKING_EM = 0.4;

export function trackingFor(compiler: NodeCompiler, family: string, sample: FontSample): number {
  const width = measureWidths(compiler, family, [sample])?.[0];
  const gaps = Math.max(1, sample.text.length - 1);
  if (width === undefined || sample.width <= 0) return 0;
  const tracking = (sample.width - width) / (gaps * sample.size);
  if (Math.abs(tracking) < MIN_TITLE_TRACKING_EM) return 0;
  return round(Math.max(-MAX_TRACKING_EM, Math.min(MAX_TITLE_TRACKING_EM, tracking)), 3);
}

function choiceFor(family: string, samples: readonly FontSample[], widths: readonly number[]): FontChoice {
  const theirs = samples.reduce((sum, sample) => sum + sample.width, 0);
  const ours = widths.reduce((sum, width) => sum + width, 0);
  if (theirs <= 0 || ours <= 0) return { family, widthRatio: 1, tracking: 0 };
  // Letter spacing adds the same amount after every character: the difference spread over all of them, in em.
  const characterEms = samples.reduce((sum, sample) => sum + sample.text.length * sample.size, 0);
  const tracking = clamp((theirs - ours) / characterEms, MAX_TRACKING_EM);
  return { family, widthRatio: round(ours / theirs, 4), tracking: round(tracking, 4) };
}

// The width of each sample set in `family`, or null when the font isn't installed. Typst is told not to fall
// back to another font, so a missing font sets nothing and measures 0.
function measureWidths(compiler: NodeCompiler, family: string, samples: readonly FontSample[]): number[] | null {
  if (samples.length === 0) return [];
  const source = widthsDocument();
  let result: unknown;
  try {
    result = compiler.query({ mainFileContent: source, inputs: { samples: JSON.stringify(samples), family } }, { selector: WIDTHS_LABEL });
  } catch {
    return null;
  }
  const marker = Array.isArray(result) ? (result[0] as { value?: unknown } | undefined) : undefined;
  const widths = Array.isArray(marker?.value) ? (marker.value as unknown[]).map(Number) : null;
  if (widths === null || widths.some((width) => !Number.isFinite(width) || width <= 0)) return null;
  return widths;
}

// The samples and the family name are passed as data, so text or a font name from a file can't become Typst code.
function widthsDocument(): string {
  return `#let samples = json(bytes(sys.inputs.samples))
#let family = sys.inputs.family
#set page(width: 2000pt, height: auto)
#set text(fallback: false, ligatures: false)
#context [#metadata(samples.map(s => measure(text(font: family, size: s.size * 1pt, weight: if s.bold { "bold" } else { "regular" }, style: if s.italic { "italic" } else { "normal" }, s.text)).width.pt())) ${WIDTHS_LABEL}]
`;
}

function clamp(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}
