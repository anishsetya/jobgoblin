// The first page of a PDF as lines of text with their place, size, weight and color, plus the thin lines drawn
// across it (the rules under section titles). resumeLook.ts reads a person's resume style from this.
// Positions are in points, measured from the top-left corner of the page; a line's y is its baseline.
// Spec: ARCHITECTURE.md section 8.1 (the person's layout).
import type { PDFPageProxy } from "pdfjs-dist";
import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { withOpenPdf } from "./withOpenPdf";

export type TextPart = { text: string; x: number; width: number; size: number; bold: boolean; italic: boolean; color: string };
export type TextLine = { y: number; x: number; xEnd: number; text: string; parts: TextPart[] };
export type Rule = { y: number; x: number; width: number; thickness: number; color: string };
// A small filled shape, such as a bullet drawn as a dot instead of typed as a character.
export type Dot = { x: number; y: number; size: number };
export type PageLayout = {
  width: number;
  height: number;
  pages: number;
  lines: TextLine[]; // top to bottom
  rules: Rule[]; // top to bottom
  dots: Dot[];
  fontFamilies: string[]; // most used first, such as ["Calibri"]
};

const SAME_LINE_TOLERANCE = 1.5; // parts whose baselines are this close share a line
const RULE_MAX_THICKNESS = 3;
const DOT_MAX_SIZE = 6;
const DEFAULT_COLOR = "#000000";

export async function readPageLayout(bytes: Uint8Array): Promise<PageLayout> {
  return withOpenPdf(bytes, async (document) => {
    const page = await document.getPage(1);
    const [width, height] = pageSize(page);
    const drawing = await readDrawing(page, height);
    const { parts, families } = await readTextParts(page, height, drawing.textColors);
    return { width, height, pages: document.numPages, lines: groupIntoLines(parts), rules: drawing.rules, dots: drawing.dots, fontFamilies: families };
  }, { fontNames: true });
}

function pageSize(page: PDFPageProxy): [number, number] {
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = page.view;
  return [x1 - x0, y1 - y0];
}

// ---------------------------------------------------------------------------------------------
// Drawing: the color of each run of text, in the order it is drawn, and the rules
// ---------------------------------------------------------------------------------------------

type ColoredRun = { text: string; color: string };
type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

async function readDrawing(page: PDFPageProxy, pageHeight: number): Promise<{ textColors: ColoredRun[]; rules: Rule[]; dots: Dot[] }> {
  const operators = await page.getOperatorList();
  const textColors: ColoredRun[] = [];
  const rules: Rule[] = [];
  const dots: Dot[] = [];
  type State = { matrix: Matrix; color: string; strokeColor: string; lineWidth: number };
  const saved: State[] = [];
  const initial: State = { matrix: IDENTITY, color: DEFAULT_COLOR, strokeColor: DEFAULT_COLOR, lineWidth: 1 };
  let state: State = initial;

  operators.fnArray.forEach((operator, index) => {
    const args = operators.argsArray[index] as unknown[];
    if (operator === OPS.save) saved.push(state);
    else if (operator === OPS.restore) state = saved.pop() ?? initial;
    else if (operator === OPS.transform) state = { ...state, matrix: multiply(args as Matrix, state.matrix) };
    else if (operator === OPS.setFillRGBColor) state = { ...state, color: hexColorOf(args[0]) };
    else if (operator === OPS.setFillGray) state = { ...state, color: grayToHex(Number(args[0])) };
    else if (operator === OPS.setStrokeRGBColor) state = { ...state, strokeColor: hexColorOf(args[0]) };
    else if (operator === OPS.setStrokeGray) state = { ...state, strokeColor: grayToHex(Number(args[0])) };
    else if (operator === OPS.setLineWidth) state = { ...state, lineWidth: Number(args[0]) };
    else if (operator === OPS.showText) textColors.push({ text: glyphText(args[0]), color: state.color });
    else if (operator === OPS.constructPath) {
      // pdf.js passes the painting operator first: a stroked line is as thick as the pen and in the pen's color.
      const stroked = args[0] === OPS.stroke || args[0] === OPS.closeStroke;
      const box = pageBox(args[2], state.matrix, pageHeight);
      if (box === null) return;
      const penWidth = stroked ? state.lineWidth * Math.hypot(state.matrix[2], state.matrix[3]) : 0;
      const thickness = Math.max(box.height, penWidth);
      const color = stroked ? state.strokeColor : state.color;
      if (isRule({ ...box, height: thickness })) rules.push({ y: box.y + box.height / 2, x: box.x, width: box.width, thickness: Math.max(thickness, 0.3), color });
      if (!stroked && isDot(box)) dots.push({ x: box.x, y: box.y + box.height / 2, size: box.width });
    }
  });
  return { textColors, rules: rules.sort((a, b) => a.y - b.y), dots };
}

function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[1] * b[2],
    a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2],
    a[2] * b[1] + a[3] * b[3],
    a[4] * b[0] + a[5] * b[2] + b[4],
    a[4] * b[1] + a[5] * b[3] + b[5],
  ];
}

function apply(matrix: Matrix, x: number, y: number): [number, number] {
  return [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
}

type Box = { x: number; y: number; width: number; height: number }; // y is the top edge, from the top of the page

// The box a path covers on the page, from the bounds pdf.js gives in the path's own coordinates.
function pageBox(bounds: unknown, matrix: Matrix, pageHeight: number): Box | null {
  if (bounds === null || typeof bounds !== "object") return null;
  const values = Array.from(bounds as ArrayLike<number>);
  if (values.length < 4) return null;
  const [ax, ay] = apply(matrix, values[0] ?? 0, values[1] ?? 0);
  const [bx, by] = apply(matrix, values[2] ?? 0, values[3] ?? 0);
  return { x: Math.min(ax, bx), y: pageHeight - Math.max(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay) };
}

// Long and thin: a rule. Small and about as wide as it is tall: a dot, such as a bullet.
function isRule(box: Box): boolean {
  return box.height <= RULE_MAX_THICKNESS && box.width >= Math.max(box.height, 0.5) * 20;
}

function isDot(box: Box): boolean {
  return box.width > 0.5 && box.width <= DOT_MAX_SIZE && box.height > 0.5 && box.height <= DOT_MAX_SIZE && Math.abs(box.width - box.height) < 1.5;
}

function glyphText(glyphs: unknown): string {
  if (!Array.isArray(glyphs)) return "";
  return glyphs.map((glyph) => (glyph !== null && typeof glyph === "object" && "unicode" in glyph ? String(glyph.unicode) : "")).join("");
}

function hexColorOf(value: unknown): string {
  if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  if (Array.isArray(value) && value.length >= 3) return `#${value.slice(0, 3).map((part) => toHexByte(Number(part))).join("")}`;
  return DEFAULT_COLOR;
}

function grayToHex(gray: number): string {
  const byte = toHexByte(gray <= 1 ? gray * 255 : gray);
  return `#${byte}${byte}${byte}`;
}

function toHexByte(value: number): string {
  return Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0");
}

// ---------------------------------------------------------------------------------------------
// Text: each run with its font, and its color matched from the drawing order
// ---------------------------------------------------------------------------------------------

type FontFace = { family: string; bold: boolean; italic: boolean };

type PlacedPart = TextPart & { y: number };

async function readTextParts(page: PDFPageProxy, pageHeight: number, colors: ColoredRun[]): Promise<{ parts: PlacedPart[]; families: string[] }> {
  const content = await page.getTextContent();
  const faces = new Map<string, FontFace>();
  const familyUse = new Map<string, number>();
  const colorOf = colorReader(colors);
  const parts: PlacedPart[] = [];

  for (const item of content.items) {
    if (!("str" in item) || item.str.trim() === "") continue;
    const face = faces.get(item.fontName) ?? faceOf(page, item.fontName);
    faces.set(item.fontName, face);
    familyUse.set(face.family, (familyUse.get(face.family) ?? 0) + item.str.length);
    const [a = 0, b = 0, c = 0, d = 0, x = 0, y = 0] = item.transform as number[];
    const size = Math.hypot(c, d) || Math.hypot(a, b);
    parts.push({ text: item.str, x, y: pageHeight - y, width: item.width, size: round1(size), bold: face.bold, italic: face.italic, color: colorOf(item.str) });
  }
  const families = [...familyUse].sort((one, two) => two[1] - one[1]).map(([family]) => family);
  return { parts, families };
}

// Text runs are drawn in about the order getTextContent lists them. All drawn characters are joined into one
// string with a color for each, and each part is looked up from where the last one ended, so a run that the two
// lists split differently can't shift the colors of everything after it.
const COLOR_SEARCH_WINDOW = 400;

function colorReader(runs: ColoredRun[]): (text: string) => string {
  const characters: string[] = [];
  const colors: string[] = [];
  for (const run of runs) {
    for (const character of run.text.replace(/\s/g, "")) {
      characters.push(character);
      colors.push(run.color);
    }
  }
  const drawn = characters.join("");
  let position = 0;
  return (text) => {
    const key = text.replace(/\s/g, "");
    const found = findNear(drawn, key, position);
    if (found < 0) return colors[position] ?? DEFAULT_COLOR;
    position = found + key.length;
    return colors[found] ?? DEFAULT_COLOR;
  };
}

function findNear(drawn: string, key: string, from: number): number {
  for (const probe of [key, key.slice(0, 6)]) {
    if (probe === "") continue;
    const index = drawn.indexOf(probe, from);
    if (index >= 0 && index - from <= COLOR_SEARCH_WINDOW) return index;
  }
  return -1;
}

// pdf.js names an embedded font "AAAAAA+Calibri-Bold": a subset tag, the family, and the style.
function faceOf(page: PDFPageProxy, fontName: string): FontFace {
  let name = fontName;
  try {
    const font = page.commonObjs.get(fontName) as { name?: unknown } | undefined;
    if (typeof font?.name === "string") name = font.name;
  } catch {
    // the font object isn't loaded: keep the internal name, which gives no family
  }
  return parseFontName(name);
}

export function parseFontName(fullName: string): FontFace {
  const withoutSubset = fullName.replace(/^[A-Z]{6}\+/, "");
  const [familyPart = "", stylePart = ""] = withoutSubset.split(/[-,]/, 2);
  const styleText = `${stylePart} ${familyPart}`;
  const family = familyPart
    .replace(/(PSMT|PS|MT)$/, "")
    .replace(/(Bold|Italic|Regular|Oblique)+$/i, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
  return { family: family === "" ? withoutSubset : family, bold: /bold|black|heavy|semibold/i.test(styleText), italic: /italic|oblique/i.test(styleText) };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

// ---------------------------------------------------------------------------------------------
// Lines: parts that share a baseline, left to right
// ---------------------------------------------------------------------------------------------

function groupIntoLines(parts: PlacedPart[]): TextLine[] {
  const sorted = [...parts].sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: { y: number; parts: TextPart[] }[] = [];
  for (const part of sorted) {
    const { y, ...plain } = part;
    const line = lines.find((candidate) => Math.abs(candidate.y - y) <= SAME_LINE_TOLERANCE);
    if (line === undefined) lines.push({ y, parts: [plain] });
    else line.parts.push(plain);
  }
  return lines.map(({ y, parts: lineParts }) => {
    const ordered = lineParts.sort((a, b) => a.x - b.x);
    const last = ordered[ordered.length - 1];
    return {
      y,
      x: ordered[0]?.x ?? 0,
      xEnd: last === undefined ? 0 : last.x + last.width,
      text: joinParts(ordered),
      parts: ordered,
    };
  });
}

// Parts with a visible gap between them get a space, so "Northwind" and "06/2025" don't run together.
function joinParts(parts: TextPart[]): string {
  let text = "";
  let end = Number.NEGATIVE_INFINITY;
  for (const part of parts) {
    const gap = part.x - end;
    if (text !== "" && gap > part.size * 0.15 && !/\s$/.test(text) && !/^\s/.test(part.text)) text += " ";
    text += part.text;
    end = part.x + part.width;
  }
  return text.replace(/\s+/g, " ").trim();
}
