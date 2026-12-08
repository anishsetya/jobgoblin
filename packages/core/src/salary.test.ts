import { describe, expect, it } from "vitest";
import { TODO } from "@jobgoblin/schemas";
import { expectedBaseFor, readSalaryAmounts, splitExpectedBase } from "./salary";

function compensation(expectedBase: string, byRegion: Record<string, string> = {}) {
  return { expectedBase, byRegion };
}

describe("readSalaryAmounts", () => {
  it("reads lakhs per year as rupees and thousands with a dollar sign as dollars", () => {
    const amounts = readSalaryAmounts("india 30LPA base US around 150$k");

    expect(amounts).toEqual([
      { value: 3_000_000, currency: "INR" },
      { value: 150_000, currency: "USD" },
    ]);
  });

  it("reads Indian digit grouping, a crore and a plain number", () => {
    expect(readSalaryAmounts("₹30,00,000")).toEqual([{ value: 3_000_000, currency: "INR" }]);
    expect(readSalaryAmounts("1.2 crore")).toEqual([{ value: 12_000_000, currency: "INR" }]);
    expect(readSalaryAmounts("150000")).toEqual([{ value: 150_000, currency: null }]);
  });

  it("ignores numbers too small to be a yearly salary", () => {
    expect(readSalaryAmounts("around 150")).toEqual([]);
  });
});

describe("expectedBaseFor", () => {
  it("gives each country the amount in its own currency from one sentence", () => {
    const answer = compensation("india 30LPA base US around 150$k");

    expect(expectedBaseFor(answer, "US")).toBe("$150,000");
    expect(expectedBaseFor(answer, "IN")).toBe("₹30,00,000");
  });

  it("never converts another country's amount, so that country stays missing", () => {
    expect(expectedBaseFor(compensation("30 LPA"), "US")).toBe(TODO);
  });

  it("writes a country's own answer the standard way", () => {
    expect(expectedBaseFor(compensation(TODO, { US: "140-160k" }), "US")).toBe("$140,000 to $160,000");
    expect(expectedBaseFor(compensation(TODO, { IN: "3000000" }), "IN")).toBe("₹30,00,000");
  });

  it("keeps a general answer with no currency as written instead of guessing one", () => {
    expect(expectedBaseFor(compensation("150000"), "IN")).toBe("150000");
    expect(expectedBaseFor(compensation("Open to discuss"), "US")).toBe("Open to discuss");
  });
});

describe("splitExpectedBase", () => {
  it("moves each country's amount into its own box and clears the general answer", () => {
    const split = splitExpectedBase(compensation("india 30LPA base US around 150$k"), ["US", "IN"]);

    expect(split).toEqual({ expectedBase: TODO, byRegion: { US: "$150,000", IN: "₹30,00,000" } });
  });

  it("moves an amount that is already written the standard way, instead of losing it", () => {
    const split = splitExpectedBase(compensation("$120,000"), ["US"]);

    expect(split).toEqual({ expectedBase: TODO, byRegion: { US: "$120,000" } });
  });

  it("leaves a general answer with no currency where it is", () => {
    const split = splitExpectedBase(compensation("150000"), ["US", "IN"]);

    expect(split).toEqual({ expectedBase: "150000", byRegion: {} });
  });
});
