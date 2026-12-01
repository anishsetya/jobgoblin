// Renders a resume to PDF with Typst, in this process (no command to run, no file written).
// The resume reaches the template as one JSON string in `sys.inputs`, so text from a run or from the
// person can never become Typst markup: the template decodes it and prints it as plain strings.
// A resume is rendered with the template version it was made with (it is part of its version id), so a
// draft made before a template change still prints as it did; new resumes use the current version.
// Spec: "Resume pipeline" (Render); ARCHITECTURE.md section 8.1 and decision D13.
import { readFileSync } from "node:fs";
import { NodeCompiler } from "@myriaddreamin/typst-ts-node-compiler";
import { buildResumeView, type ResumeViewInput } from "./resumeView";
import { TEMPLATE_VERSION, templateFilePath } from "./templates";

export type RenderResumeInput = ResumeViewInput & {
  templateVersion?: string; // the version the resume was made with; the current one when left out
};

// Where the content of a rendered resume ends: on which page, and how far down that page's writing area,
// from 0 (nothing) to 1 (the bottom margin). A one-page resume at 0.6 leaves 40% of the page empty (#56).
export type ResumeMeasure = { pages: number; pageFill: number };

export type ResumeRenderer = {
  renderResumePdf(input: RenderResumeInput): Promise<Uint8Array>;
  // Lays the resume out without making a PDF. Synchronous and fast, so a master resume can be fitted to the
  // page by trying a few selections in a row.
  measureResume(input: RenderResumeInput): ResumeMeasure;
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
    const view = buildResumeView(input);
    const pdf = compileToPdf(compiler, templateSource(input.templateVersion ?? TEMPLATE_VERSION), JSON.stringify(view));
    return Uint8Array.from(pdf);
  }

  function measureResume(input: RenderResumeInput): ResumeMeasure {
    const view = buildResumeView(input);
    const source = templateSource(input.templateVersion ?? TEMPLATE_VERSION) + CONTENT_END_MARKER;
    return readContentEnd(compiler, source, JSON.stringify(view));
  }

  return { renderResumePdf, measureResume };
}

// Placed after everything else on the page: Typst reports where it lands. Appended here, so every template
// version can be measured the same way and the template files hold no measuring code.
const CONTENT_END_LABEL = "<jobgoblin-content-end>";
const CONTENT_END_MARKER = `\n#context [#metadata((page: here().position().page, y: here().position().y.pt())) ${CONTENT_END_LABEL}]\n`;

// The templates' page: US letter with 0.5 in margins at the top and bottom, in points.
const PAGE_HEIGHT_PT = 792;
const MARGIN_TOP_PT = 36;
const MARGIN_BOTTOM_PT = 36;

function readContentEnd(compiler: NodeCompiler, templateSource: string, resumeJson: string): ResumeMeasure {
  let result: unknown;
  try {
    result = compiler.query({ mainFileContent: templateSource, inputs: { resume: resumeJson } }, { selector: CONTENT_END_LABEL });
  } catch (error) {
    throw new Error(`The resume template failed to compile: ${describeTypstError(error)}`, { cause: error });
  }
  const marker = Array.isArray(result) ? (result[0] as { value?: { page?: unknown; y?: unknown } } | undefined) : undefined;
  const page = marker?.value?.page;
  const y = marker?.value?.y;
  if (typeof page !== "number" || typeof y !== "number") throw new Error("The resume template did not report where its content ends.");

  const writingHeight = PAGE_HEIGHT_PT - MARGIN_TOP_PT - MARGIN_BOTTOM_PT;
  const pageFill = Math.min(1, Math.max(0, (y - MARGIN_TOP_PT) / writingHeight));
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
