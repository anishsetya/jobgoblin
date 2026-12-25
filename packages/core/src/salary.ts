// Expected base salary as an application form wants it: one plain amount in the job country's currency,
// such as "$150,000" for a US job and "₹30,00,000" for an India job. People type it the way they say it
// ("30 LPA", "150k", "india 30LPA base US around 150$k"), and a form answer that reads like a chat message
// looks careless, so the amount is read out of the words and written the standard way.
// Plain code, not a run: the salary is personal and a run never sees it.
// Spec: ARCHITECTURE.md section 5.3 (compensation) and 5.7 (data sheet).
import { TODO } from "@jobgoblin/schemas";
import type { CompensationSection } from "@jobgoblin/schemas";

type Currency = "USD" | "INR";

// The currency of each country that has a salary answer of its own.
const CURRENCY_OF_COUNTRY: Readonly<Record<string, Currency>> = { US: "USD", IN: "INR" };

const LAKH = 100_000;
const CRORE = 10_000_000;
// Below this, a number is not a yearly salary ("around 150" is not $150), so it is left as the person wrote it.
const SMALLEST_SALARY = 1_000;

type Amount = { value: number; currency: Currency | null };

// A number with what may stand around it: a currency before ("$", "₹", "Rs", "INR"), and after it a currency,
// a scale ("k", "LPA", "lakh", "crore", "million"), or both in either order ("150$k", "150k USD").
const AMOUNT_PATTERN =
  /(₹|rs\.?|inr|\$|usd)?\s*(\d+(?:[.,]\d+)*)\s*(\$|₹)?\s*(k|thousand|lpa|lakhs?|lacs?|l|crores?|cr|million|m)?\b\s*(usd|inr|dollars?|rupees?)?/gi;

// Every salary amount in the text, in the order written.
export function readSalaryAmounts(text: string): Amount[] {
  const amounts: Amount[] = [];
  for (const match of withRangeScalesSpelledOut(text).matchAll(AMOUNT_PATTERN)) {
    const [, before, digits, symbolAfter, scale, after] = match;
    const amount = toAmount(digits ?? "", (scale ?? "").toLowerCase(), [before, symbolAfter, after]);
    if (amount !== null) amounts.push(amount);
  }
  return amounts;
}

// In a range the scale is written once: "140-160k" is "140k - 160k", "25 to 30 LPA" is "25LPA - 30LPA".
const RANGE_WITH_ONE_SCALE = /(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*(k|lpa|lakhs?|lacs?|l|crores?|cr|million|m)\b/gi;

function withRangeScalesSpelledOut(text: string): string {
  return text.replace(RANGE_WITH_ONE_SCALE, "$1$3 - $2$3");
}

function toAmount(digits: string, scale: string, currencyWords: readonly (string | undefined)[]): Amount | null {
  const number = parseDigits(digits);
  if (number === null) return null;

  let value = number;
  let currency = currencyOfWords(currencyWords);
  if (scale === "k" || scale === "thousand") value = number * 1_000;
  if (scale === "m" || scale === "million") value = number * 1_000_000;
  if (["lpa", "lakh", "lakhs", "lac", "lacs", "l"].includes(scale)) {
    value = number * LAKH;
    currency = "INR";
  }
  if (["crore", "crores", "cr"].includes(scale)) {
    value = number * CRORE;
    currency = "INR";
  }
  if (value < SMALLEST_SALARY) return null;
  return { value: Math.round(value), currency };
}

// "30,00,000" and "150,000" are thousands separators; "1.5" is a decimal point.
function parseDigits(digits: string): number | null {
  const withoutGrouping = /,\d{2,3}(?!\d)/.test(digits) ? digits.replace(/,/g, "") : digits.replace(/,/g, ".");
  const number = Number(withoutGrouping);
  return Number.isFinite(number) ? number : null;
}

function currencyOfWords(words: readonly (string | undefined)[]): Currency | null {
  for (const word of words) {
    const lower = (word ?? "").toLowerCase();
    if (lower === "$" || lower === "usd" || lower.startsWith("dollar")) return "USD";
    if (lower === "₹" || lower.startsWith("rs") || lower === "inr" || lower.startsWith("rupee")) return "INR";
  }
  return null;
}

// "$150,000" and "₹30,00,000": the way each country writes a salary on a form.
export function formatSalary(value: number, currency: Currency): string {
  if (currency === "INR") return `₹${new Intl.NumberFormat("en-IN").format(value)}`;
  return `$${new Intl.NumberFormat("en-US").format(value)}`;
}

// The expected base salary for one country, written the standard way, or TODO when the person gave none for it.
//   1. The country's own answer (byRegion), when given. A bare number there is in that country's currency.
//   2. Otherwise the amounts in the general answer that are in this country's currency.
//   3. Otherwise the general answer as the person wrote it, when it names no currency at all ("150000" could
//      be dollars or rupees, so it is not guessed at).
// An amount in another country's currency is never converted: "₹30,00,000" on a US form would be wrong, so the
// US answer stays missing for the person to give.
export function expectedBaseFor(compensation: CompensationSection, country: string | null): string {
  const currency = country === null ? undefined : CURRENCY_OF_COUNTRY[country];
  const own = country === null ? undefined : compensation.byRegion[country];
  if (own !== undefined && own.trim() !== "" && own !== TODO) return normalizeSalaryText(own, currency);

  const general = compensation.expectedBase;
  if (general === TODO || general.trim() === "") return TODO;
  const amounts = readSalaryAmounts(general);
  if (currency === undefined || amounts.length === 0) return general.trim();

  const inCurrency = amounts.filter((amount) => amount.currency === currency);
  if (inCurrency.length > 0) return joinAmounts(inCurrency, currency);
  const namesAnyCurrency = amounts.some((amount) => amount.currency !== null);
  return namesAnyCurrency ? TODO : general.trim();
}

// The compensation answers with each country's amount written the standard way ("150k" is "$150,000"), or read
// out of the general answer, for the Form answers screen to show in that country's box. When every amount in the general answer went to one of those countries
// ("india 30LPA base US around 150$k"), nothing is left for anywhere else, so the general answer is cleared.
export function splitExpectedBase(compensation: CompensationSection, countries: readonly string[]): CompensationSection {
  const byRegion = { ...compensation.byRegion };
  const amounts = readSalaryAmounts(compensation.expectedBase);
  for (const country of countries) {
    const value = expectedBaseFor(compensation, country);
    const hasOwn = (byRegion[country] ?? "").trim() !== "";
    // Only an amount the general answer gives in this country's currency; a bare number is not copied in.
    // ("$120,000" is already written the standard way, so comparing the text would miss it.)
    const wasReadOut = value !== TODO && amounts.some((amount) => amount.currency === CURRENCY_OF_COUNTRY[country]);
    if (hasOwn || wasReadOut) byRegion[country] = value;
  }

  const currencies = countries.map((country) => CURRENCY_OF_COUNTRY[country]);
  const wasSplit =
    amounts.length > 0 && amounts.every((amount) => amount.currency !== null && currencies.includes(amount.currency));
  return { expectedBase: wasSplit ? TODO : compensation.expectedBase, byRegion };
}

// What the person typed for one country, written the standard way when it holds an amount.
function normalizeSalaryText(text: string, currency: Currency | undefined): string {
  if (currency === undefined) return text.trim();
  const amounts = readSalaryAmounts(text).filter((amount) => amount.currency === null || amount.currency === currency);
  return amounts.length === 0 ? text.trim() : joinAmounts(amounts, currency);
}

// One amount, or a range such as "$140,000 to $160,000".
function joinAmounts(amounts: readonly Amount[], currency: Currency): string {
  const first = amounts[0];
  const last = amounts[amounts.length - 1];
  if (first === undefined || last === undefined) return TODO;
  if (amounts.length === 1 || first.value === last.value) return formatSalary(first.value, currency);
  return `${formatSalary(first.value, currency)} to ${formatSalary(last.value, currency)}`;
}
