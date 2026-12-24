// Turns story item dates ("2024-06", "2024", "Present") into the text printed on a resume
// ("Jun 2024 – Present"). Story dates are always in one of these shapes (see schemas/story.ts),
// so this file never has to guess at other formats.
// Spec: "Resume pipeline" (the template prints dates from the cited story item).
import type { DateFormat } from "@jobgoblin/schemas";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const EN_DASH = "–";

// "2024-06" -> "Jun 2024"; "2024" -> "2024"; "Present" -> "Present".
export function formatStoryDate(date: string): string {
  const [year, month] = date.split("-");
  if (year === undefined || month === undefined) return date;

  const monthName = MONTH_NAMES[Number(month) - 1];
  if (monthName === undefined) return date;
  return `${monthName} ${year}`;
}

// "Jun 2024 – Present". With only one end known, prints just that one. With neither, prints nothing.
export function formatDateRange(startDate: string | undefined, endDate: string | undefined): string {
  return joinRange(startDate === undefined ? "" : formatStoryDate(startDate), endDate === undefined ? "" : formatStoryDate(endDate), EN_DASH);
}

// The same, in the format a person's own resume uses (template t3): "06/2024 – Present", "June 2024 – Present".
export function formatDateRangeAs(startDate: string | undefined, endDate: string | undefined, format: DateFormat, dash: string): string {
  const start = startDate === undefined ? "" : formatStoryDateAs(startDate, format);
  const end = endDate === undefined ? "" : formatStoryDateAs(endDate, format);
  return joinRange(start, end, dash);
}

function joinRange(start: string, end: string, dash: string): string {
  if (start === "") return end;
  if (end === "" || end === start) return start;
  return `${start} ${dash} ${end}`;
}

const LONG_MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// A date with no month ("2024") or a word ("Present") prints as it is in every format.
export function formatStoryDateAs(date: string, format: DateFormat): string {
  const [year, month] = date.split("-");
  const monthNumber = Number(month);
  if (year === undefined || month === undefined || !(monthNumber >= 1 && monthNumber <= 12)) return date;
  switch (format) {
    case "MM/YYYY":
      return `${month.padStart(2, "0")}/${year}`;
    case "Month YYYY":
      return `${LONG_MONTH_NAMES[monthNumber - 1]} ${year}`;
    case "YYYY-MM":
      return `${year}-${month.padStart(2, "0")}`;
    case "YYYY":
      return year;
    case "Mon YYYY":
      return formatStoryDate(date);
  }
}
