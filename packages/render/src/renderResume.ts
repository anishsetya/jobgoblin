// Renders a resume to PDF with Typst, in this process (no command to run, no file written).
// The resume reaches the template as one JSON string in `sys.inputs`, so text from a run or from the
// person can never become Typst markup: the template decodes it and prints it as plain strings.
// A resume is rendered with the template version it was made with (it is part of its version id), so a
// draft made before a template change still prints as it did; new resumes use the current version.
// A resume in the person's own layout uses template t3 and carries the style it was made with.
// Spec: "Resume pipeline" (Render); ARCHITECTURE.md section 8.1 and decision D13.
import { readFileSync } from "node:fs";
import { NodeCompiler } from "@myriaddreamin/typst-ts-node-compiler";
import type { ResumeStyle } from "@jobgoblin/schemas";
import { buildResumeView, type ResumeViewInput } from "./resumeView";
import { chooseFont, trackingFor } from "./fontMatch";
import { readPageLayout } from "./pdfLayout";
import { readResumeLook } from "./resumeLook";
import { buildStyledResumeView } from "./styledView";
import { STYLED_TEMPLATE_VERSION, TEMPLATE_VERSION, templateFilePath } from "./templates";

export type RenderResumeInput = ResumeViewInput & {
  templateVersion?: string; // the version the resume was made with; the current one when left out
  style?: ResumeStyle | null; // the person's layout; needed by template t3, ignored by the others
};

// Where the content of a rendered resume ends: on which page, and how far down that page's writing area,
// from 0 (nothing) to 1 (the bottom margin). A one-page resume at 0.6 leaves 40% of the page empty (#56).
export type ResumeMeasure = { pages: number; pageFill: number };

// The person's layout read from their uploaded resume, or the reason it can't be copied. The notes are plain
// words about what couldn't be kept (a section with no place yet, a font that isn't installed).
export type ResumeStyleReading = { ok: true; style: ResumeStyle; notes: string[] } | { ok: false; reason: string };

export type ResumeRenderer = {
  renderResumePdf(input: RenderResumeInput): Promise<Uint8Array>;
  // Lays the resume out without making a PDF. Synchronous and fast, so a master resume can be fitted to the
  // page by trying a few selections in a row.
  measureResume(input: RenderResumeInput): ResumeMeasure;
  // Reads the look of an uploaded PDF resume, with the installed font that sets its lines most like the file.
  readResumeStyle(pdfBytes: Uint8Array): Promise<ResumeStyleReading>;
};

// `templatesDir` is the folder that holds one subfolder per template version (t1, t2, ...).
// The current template is read here, so a wrong folder fails when the app starts, not on the first resume.
// Older versions are read the first time a resume needs one.
export function createResumeRenderer(options: { templatesDir: string }): ResumeRenderer {
  const templates = new Map<string, string>([[TEMPLATE_VERSION, readTemplate(options.templatesDir, TEMPLATE_VERSION)]]);
  const compiler = NodeCompiler.create();

  function templateSource(version: string): string {
    const known = templates.get(version);
    if (known !== undefined) return known;
    const source = readTemplate(options.templatesDir, version);
    templates.set(version, source);
    return source;
  }

  // Typst compiles synchronously, so this is `async` only to keep the door open for moving the work
  // to a worker thread later without changing any caller.
  async function renderResumePdf(input: RenderResumeInput): Promise<Uint8Array> {
    const version = input.templateVersion ?? TEMPLATE_VERSION;
    const pdf = compileToPdf(compiler, templateSource(version), viewJson(input, version));
    return Uint8Array.from(pdf);
  }

  function measureResume(input: RenderResumeInput): ResumeMeasure {
    const version = input.templateVersion ?? TEMPLATE_VERSION;
    return readContentEnd(compiler, templateSource(version) + CONTENT_END_MARKER, viewJson(input, version));
  }

  async function readResumeStyle(pdfBytes: Uint8Array): Promise<ResumeStyleReading> {
    const look = readResumeLook(await readPageLayout(pdfBytes));
    if (!look.ok) return look;
    const font = chooseFont(compiler, look.style.font.original, look.samples);
    const notes = [...look.notes];
    if (font.family !== look.style.font.original) {
      notes.push(`Your resume uses ${look.style.font.original}, which isn't installed on this computer, so resumes use ${font.family}, the closest one that is.`);
    }
    const titleTracking = trackingFor(compiler, font.family, look.titleSample);
    const sectionTitle = { ...look.style.sectionTitle, tracking: titleTracking };
    return { ok: true, style: { ...look.style, font: { ...look.style.font, ...font }, sectionTitle }, notes };
  }

  return { renderResumePdf, measureResume, readResumeStyle };
}

function viewJson(input: RenderResumeInput, version: string): string {
  if (version !== STYLED_TEMPLATE_VERSION) return JSON.stringify(buildResumeView(input));
  if (input.style === undefined || input.style === null) throw new Error(`Template ${version} prints the person's own layout and needs their resume style.`);
  return JSON.stringify(buildStyledResumeView({ ...input, style: input.style }));
}

// Placed after everything else on the page: Typst reports where it lands. Appended here, so every template
// version can be measured the same way and the template files hold no measuring code.
const CONTENT_END_LABEL = "<jobgoblin-content-end>";
// It also reports the page height and its top and bottom margins, which differ between templates and styles.
const CONTENT_END_MARKER = `
#context {
  let points(value) = if type(value) == length { value.pt() } else { value.length.pt() }
  let margin = page.margin
  let top = if type(margin) == dictionary { margin.at("top") } else { margin }
  let bottom = if type(margin) == dictionary { margin.at("bottom") } else { margin }
  [#metadata((page: here().position().page, y: here().position().y.pt(), height: page.height.pt(), top: points(top), bottom: points(bottom))) ${CONTENT_END_LABEL}]
}
`;

function readContentEnd(compiler: NodeCompiler, templateSource: string, resumeJson: string): ResumeMeasure {
  let result: unknown;
  try {
    result = compiler.query({ mainFileContent: templateSource, inputs: { resume: resumeJson } }, { selector: CONTENT_END_LABEL });
  } catch (error) {
    throw new Error(`The resume template failed to compile: ${describeTypstError(error)}`, { cause: error });
  }
  const marker = Array.isArray(result) ? (result[0] as { value?: Record<string, unknown> } | undefined) : undefined;
  const { page, y, height, top, bottom } = marker?.value ?? {};
  if (typeof page !== "number" || typeof y !== "number" || typeof height !== "number" || typeof top !== "number" || typeof bottom !== "number") {
    throw new Error("The resume template did not report where its content ends.");
  }

  const writingHeight = height - top - bottom;
  const pageFill = Math.min(1, Math.max(0, (y - top) / writingHeight));
  return { pages: page, pageFill };
}

// A version is "t" and a number; anything else would be a path, so it is refused before it reaches the disk.
const TEMPLATE_VERSION_PATTERN = /^t\d+$/;

function readTemplate(templatesDir: string, version: string): string {
  if (!TEMPLATE_VERSION_PATTERN.test(version)) throw new Error(`"${version}" is not a resume template version.`);
  const filePath = templateFilePath(templatesDir, version);
  try {
    return readFileSync(filePath, "utf8");
  } catch (error) {
    throw new Error(`The resume template was not found at ${filePath}.`, { cause: error });
  }
}

function compileToPdf(compiler: NodeCompiler, templateSource: string, resumeJson: string): Uint8Array {
  try {
    return compiler.pdf({ mainFileContent: templateSource, inputs: { resume: resumeJson } });
  } catch (error) {
    throw new Error(`The resume template failed to compile: ${describeTypstError(error)}`, { cause: error });
  }
}

// Typst's Node binding puts its diagnostic ("0: unknown variable: x") in `code` and leaves `message` empty.
function describeTypstError(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as Error & { code?: unknown }).code;
    if (typeof code === "string" && code !== "") return code;
    if (error.message !== "") return error.message;
  }
  return String(error);
}
