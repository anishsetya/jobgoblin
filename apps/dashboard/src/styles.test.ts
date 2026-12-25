// Checks the colors in styles.css: every text color is readable on every background it is used on, in both themes
// (WCAG 2.1 AA: 4.5:1 for text, 3:1 for the outline of a text box and the focus ring). axe checks the pairs that
// happen to be on screen in the end-to-end tests; this checks all of them, including the ones no screen uses yet.
// Spec: issue #61, PRD "Accessibility".
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const CSS = fs.readFileSync(path.join(import.meta.dirname, "styles.css"), "utf8");
const TEXT_CONTRAST = 4.5;
const OUTLINE_CONTRAST = 3;

type Theme = Record<string, string>;

// The "--name: #rrggbb" lines of the first block that starts with `selector`, looking from `startAt`.
function colorsOfBlock(selector: string, startAt: number): Theme {
  const start = CSS.indexOf(selector, startAt);
  if (start === -1) throw new Error(`styles.css has no ${selector} block.`);
  const block = CSS.slice(start, CSS.indexOf("}", start));
  const colors: Theme = {};
  for (const match of block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)) {
    colors[match[1] ?? ""] = match[2] ?? "";
  }
  return colors;
}

const LIGHT = colorsOfBlock(":root,\n.paper {", 0);
const DARK = { ...LIGHT, ...colorsOfBlock(":root {", CSS.indexOf("@media (prefers-color-scheme: dark)")) };

// WCAG 2.1: relative luminance and contrast ratio.
function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(theme: Theme, first: string, second: string): number {
  const [a, b] = [first, second].map((name) => {
    const color = theme[name];
    if (color === undefined) throw new Error(`styles.css does not define --${name}.`);
    return luminance(color);
  }) as [number, number];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const TEXT_PAIRS: [text: string, background: string][] = [
  // Text, secondary text and links on every plain background.
  ...["ink", "ink-muted", "ink-soft", "accent-text"].flatMap((text) =>
    ["ground", "surface", "surface-muted", "highlight"].map((background): [string, string] => [text, background]),
  ),
  // Buttons and the current place in the navigation.
  ["ground", "ink"],
  ["ground", "ink-soft"],
  ["accent-contrast", "accent"],
  ["accent-on-dark-text", "accent-on-dark"],
  // Messages. Their text also stands alone on a card or on the page.
  ["needs-input-fg", "needs-input-bg"],
  ["needs-input-fg", "surface"],
  ["needs-input-fg", "ground"],
  ["success-fg", "success-bg"],
  ["success-fg", "surface"],
  ["success-fg", "ground"],
  ["danger-fg", "danger-bg"],
  ["danger-fg", "surface"],
  ["danger-fg", "ground"],
  ["ink", "danger-bg"],
  // The highlight behind a reworded resume line.
  ["ink", "band-great-bg"],
  ...["band-great", "band-stretch", "band-long-shot", "band-low"].map((name): [string, string] => [`${name}-fg`, `${name}-bg`]),
  ...["todo", "waiting", "sent", "interviewing", "closed"].map((name): [string, string] => [`status-${name}-fg`, `status-${name}-bg`]),
];

const OUTLINE_PAIRS: [outline: string, background: string][] = [
  ["control-edge", "surface"],
  ["control-edge", "ground"],
  ["focus", "surface"],
  ["focus", "ground"],
];

function pairsBelow(theme: Theme, pairs: [string, string][], minimum: number): string[] {
  return pairs
    .filter(([first, second]) => contrast(theme, first, second) < minimum)
    .map(([first, second]) => `--${first} on --${second} is ${contrast(theme, first, second).toFixed(2)}:1`);
}

describe.each([
  ["light", LIGHT],
  ["dark", DARK],
])("the %s theme", (_name, theme) => {
  it("has readable text on every background", () => {
    expect(pairsBelow(theme, TEXT_PAIRS, TEXT_CONTRAST)).toEqual([]);
  });

  it("has visible text box outlines and focus rings", () => {
    expect(pairsBelow(theme, OUTLINE_PAIRS, OUTLINE_CONTRAST)).toEqual([]);
  });
});

describe("the dark theme", () => {
  it("gives every light color a dark one, so none is forgotten", () => {
    const lightNames = Object.keys(LIGHT).sort();

    const darkNames = Object.keys(colorsOfBlock(":root {", CSS.indexOf("@media (prefers-color-scheme: dark)"))).sort();

    expect(darkNames).toEqual(lightNames);
  });
});
