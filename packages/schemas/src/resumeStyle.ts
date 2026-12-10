// The look of the person's own resume, read from the PDF they uploaded, so every tailored resume can be laid out
// the way theirs is instead of in a template of ours. Only the look is kept: page, font, sizes, colors, spacing,
// section names and order. Never any text from the file. Template t3 prints a resume with a style; without one,
// resumes use the standard template (t2).
// Spacing is measured from baseline to baseline, as the PDF places lines, so the template can repeat it exactly.
// Spec: ARCHITECTURE.md section 8.1 (the person's layout).
import { z } from "zod";

const Points = z.number().min(0).max(400); // a distance on the page, in points (1/72 inch)
const FontSize = z.number().min(5).max(48);
const HexColor = z.string().regex(/^#[0-9a-f]{6}$/, "Expected a color such as #1f4e79.");

export const StyleSection = z.enum(["summary", "experience", "projects", "skills", "education"]);
export type StyleSection = z.infer<typeof StyleSection>;

export const DateFormat = z.enum(["MM/YYYY", "Mon YYYY", "Month YYYY", "YYYY-MM", "YYYY"]);
export type DateFormat = z.infer<typeof DateFormat>;

export const ResumeStyle = z.object({
  paper: z.enum(["a4", "us-letter"]),
  // top is the distance from the top of the page to the name's baseline; the others are to the text's edges.
  margin: z.object({ top: Points, bottom: Points, left: Points, right: Points }),
  font: z.object({
    family: z.string().min(1), // the font the template uses: the one the person used, or the closest one installed
    original: z.string().min(1), // the font the person's file uses, such as "Calibri"
    widthRatio: z.number().positive(), // how wide `family` sets the person's lines compared with their file (1 = same)
    tracking: z.number().min(-0.05).max(0.05), // letter spacing in em that evens out a small difference in width
  }),
  size: z.object({
    name: FontSize,
    headline: FontSize,
    contact: FontSize,
    sectionTitle: FontSize,
    body: FontSize,
    detail: FontSize, // dates and places at the right of a heading
  }),
  color: z.object({
    name: HexColor,
    headline: HexColor,
    contact: HexColor,
    sectionTitle: HexColor,
    rule: HexColor,
    body: HexColor,
    detail: HexColor,
    separator: HexColor, // the bars between contact details
  }),
  header: z.object({
    align: z.enum(["left", "center"]),
    locationLast: z.boolean(), // "email | phone | link | city" rather than "city | email | phone | link"
    headlineBold: z.boolean(),
    separator: z.string().min(1).max(3), // between contact details, such as "|"
  }),
  sectionTitle: z.object({
    uppercase: z.boolean(),
    bold: z.boolean(),
    rule: z.boolean(), // a line drawn under each section title
    ruleGap: Points, // from the title's baseline down to the line
    ruleThickness: z.number().min(0).max(5),
    // Letter spacing in em: "S U M M A R Y" titles are spaced out. Styles read before this existed have none.
    tracking: z.number().min(-0.05).max(0.4).default(0),
  }),
  gap: z.object({
    afterName: Points, // name baseline to the next line's baseline
    afterHeadline: Points,
    afterContact: Points, // contact line to the first section title
    beforeSection: Points, // last line of a section to the next section title
    afterSectionTitle: Points,
    line: Points, // from one line of a paragraph or bullet to the next
    bullet: Points, // from the last line of a bullet to the first line of the next
    afterEntryHeading: Points, // an entry's heading to its first bullet
    entry: Points, // an entry's last line to the next entry's heading
  }),
  bullet: z.object({
    marker: z.string().min(1).max(2),
    indent: Points, // from the left margin to the marker
    textIndent: Points, // from the left margin to the bullet's text
  }),
  entry: z.object({
    // one: "Title · Company        dates · place" on one line. two: company and place, then title and dates.
    rows: z.enum(["one", "two"]),
    separator: z.string().max(5), // between the parts of a one-row heading, such as " · "
    placeAfterDates: z.boolean(), // "06/2025 – Present · Denver"
  }),
  dates: z.object({ format: DateFormat, dash: z.string().min(1).max(3) }),
  skills: z.object({
    layout: z.enum(["table", "inline", "list"]), // table: labels in a column; inline: "Label: a, b"; list: "a, b, c"
    labelWidth: Points, // the label column of a table
  }),
  // boldPhrases: the person sets a few words inside their bullets or summary in bold ("cut latency by 40%" with "40%"
  // bold). Template t3 then prints the spans a resume marks (SourcedText.emphasis) in bold. Styles read before this
  // existed have it off.
  emphasis: z.object({ boldPhrases: z.boolean() }).default({ boldPhrases: false }),
  sections: z.array(StyleSection).min(1), // in the order the person's resume has them
  sectionNames: z.partialRecord(StyleSection, z.string().min(1).max(40)), // the person's own titles, such as "Technical Skills"
});
export type ResumeStyle = z.infer<typeof ResumeStyle>;

// A style as stored: its id is the SHA-256 of the style, so a resume names the exact look it was made with and
// prints the same way later, even after the person uploads a new resume.
export const StoredResumeStyle = z.object({
  id: z.string().regex(/^[0-9a-f]{64}$/),
  style: ResumeStyle,
  sourceFileName: z.string(),
  notes: z.array(z.string()), // plain words for the person: what could not be kept, and what was used instead
  createdAt: z.iso.datetime(),
});
export type StoredResumeStyle = z.infer<typeof StoredResumeStyle>;

// Which layout new resumes use. "original" needs a stored style; without one, resumes use the standard layout.
export const ResumeLayout = z.enum(["original", "standard"]);
export type ResumeLayout = z.infer<typeof ResumeLayout>;

// GET /api/resume-layout: the person's choice, and the style read from their resume if there is one.
export const ResumeLayoutResponse = z.object({
  layout: ResumeLayout,
  style: StoredResumeStyle.nullable(),
  // Why the original layout can't be used, in plain words, when the last upload could not be read for its look.
  unreadableReason: z.string().nullable(),
});
export type ResumeLayoutResponse = z.infer<typeof ResumeLayoutResponse>;

export const UpdateResumeLayoutRequest = z.object({ layout: ResumeLayout });
export type UpdateResumeLayoutRequest = z.infer<typeof UpdateResumeLayoutRequest>;
