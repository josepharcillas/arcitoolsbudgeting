import { describe, it, expect } from "vitest";
import {
  divRoundHalfEven,
  parseFxRate,
  formatFxRate,
  convert,
  sumMinor,
  parseMajorToMinor,
  formatMinor,
} from "./money.js";
import { currencyExponent, isSupportedCurrency } from "./currencies.js";

describe("currencies", () => {
  it("knows minor-unit exponents per ISO 4217", () => {
    expect(currencyExponent("USD")).toBe(2);
    expect(currencyExponent("JPY")).toBe(0);
    expect(currencyExponent("BHD")).toBe(3);
  });
  it("rejects unknown currencies", () => {
    expect(isSupportedCurrency("ZZZ")).toBe(false);
    expect(() => currencyExponent("ZZZ")).toThrow(/Unsupported currency/);
  });
});

describe("divRoundHalfEven (banker's rounding)", () => {
  it("rounds half to even, both signs", () => {
    expect(divRoundHalfEven(5n, 2n)).toBe(2n); // 2.5 -> 2
    expect(divRoundHalfEven(7n, 2n)).toBe(4n); // 3.5 -> 4
    expect(divRoundHalfEven(-5n, 2n)).toBe(-2n); // -2.5 -> -2
    expect(divRoundHalfEven(-7n, 2n)).toBe(-4n); // -3.5 -> -4
  });
  it("rounds non-half normally", () => {
    expect(divRoundHalfEven(11n, 4n)).toBe(3n); // 2.75 -> 3
    expect(divRoundHalfEven(9n, 4n)).toBe(2n); // 2.25 -> 2
    expect(divRoundHalfEven(10n, 4n)).toBe(2n); // 2.5 -> 2 (even)
    expect(divRoundHalfEven(14n, 4n)).toBe(4n); // 3.5 -> 4 (even)
  });
  it("rejects non-positive denominators", () => {
    expect(() => divRoundHalfEven(1n, 0n)).toThrow();
    expect(() => divRoundHalfEven(1n, -2n)).toThrow();
  });
});

describe("parseFxRate / formatFxRate", () => {
  it("scales to 10 dp and round-trips", () => {
    expect(parseFxRate("1")).toBe(10_000_000_000n);
    expect(parseFxRate("1.0853")).toBe(10_853_000_000n);
    expect(formatFxRate(parseFxRate("1.0853"))).toBe("1.0853000000");
  });
  it("enforces Invariant 6: positive, ≤10dp, sane bound", () => {
    expect(() => parseFxRate("0")).toThrow(/positive/);
    expect(() => parseFxRate("-1.5")).toThrow(/Invalid FX rate format/);
    expect(() => parseFxRate("1.12345678901")).toThrow(/precision/); // 11 dp
    expect(() => parseFxRate("2000000000")).toThrow(/sane bound/);
    expect(() => parseFxRate("abc")).toThrow(/Invalid FX rate format/);
  });
});

describe("convert (FX, Invariant 2/3)", () => {
  it("same currency at rate 1 is identity", () => {
    expect(
      convert({ amountMinor: 12_345n, fromCurrency: "USD", toCurrency: "USD", fxRate: "1" }),
    ).toBe(12_345n);
  });

  it("USD→EUR same exponent", () => {
    // $100.00 (10000) * 0.92 = €92.00 -> 9200 minor
    expect(
      convert({ amountMinor: 10_000n, fromCurrency: "USD", toCurrency: "EUR", fxRate: "0.92" }),
    ).toBe(9_200n);
  });

  it("USD→JPY (2dp → 0dp) rounds half-even", () => {
    // $1.00 (100 minor) * 150.5 = ¥150.5 -> minor (exp0) = 150.5 -> 150 (even)
    expect(
      convert({ amountMinor: 100n, fromCurrency: "USD", toCurrency: "JPY", fxRate: "150.5" }),
    ).toBe(150n);
    // $1.00 * 151.5 = 151.5 -> 152 (even)
    expect(
      convert({ amountMinor: 100n, fromCurrency: "USD", toCurrency: "JPY", fxRate: "151.5" }),
    ).toBe(152n);
  });

  it("JPY→USD (0dp → 2dp)", () => {
    // ¥1000 * 0.0067 = $6.70 -> 670 minor
    expect(
      convert({ amountMinor: 1_000n, fromCurrency: "JPY", toCurrency: "USD", fxRate: "0.0067" }),
    ).toBe(670n);
  });

  it("USD→BHD (2dp → 3dp)", () => {
    // $100.00 (10000) * 0.376 = 37.600 BHD -> 37600 minor (exp3)
    expect(
      convert({ amountMinor: 10_000n, fromCurrency: "USD", toCurrency: "BHD", fxRate: "0.376" }),
    ).toBe(37_600n);
  });

  it("handles negative (outflow) amounts symmetrically", () => {
    expect(
      convert({ amountMinor: -10_000n, fromCurrency: "USD", toCurrency: "EUR", fxRate: "0.92" }),
    ).toBe(-9_200n);
  });
});

describe("sumMinor reconciliation (Invariant 3)", () => {
  it("summing stored rounded values avoids the pennies-don't-add-up bug", () => {
    // Three €-converted legs, each independently rounded at write time.
    const a = convert({ amountMinor: 333n, fromCurrency: "USD", toCurrency: "EUR", fxRate: "0.915" });
    const b = convert({ amountMinor: 333n, fromCurrency: "USD", toCurrency: "EUR", fxRate: "0.915" });
    const c = convert({ amountMinor: 334n, fromCurrency: "USD", toCurrency: "EUR", fxRate: "0.915" });
    const total = sumMinor([a, b, c]);
    // Report = sum of stored values, NOT a re-conversion of the 1000 total.
    expect(total).toBe(a + b + c);
  });
});

describe("parseMajorToMinor / formatMinor", () => {
  it("parses per-currency precision", () => {
    expect(parseMajorToMinor("12.34", "USD")).toBe(1_234n);
    expect(parseMajorToMinor("1000", "JPY")).toBe(1_000n);
    expect(parseMajorToMinor("1.234", "BHD")).toBe(1_234n);
    expect(parseMajorToMinor("-5.00", "USD")).toBe(-500n);
  });
  it("rejects over-precise input", () => {
    expect(() => parseMajorToMinor("1.234", "USD")).toThrow(/dp/);
    expect(() => parseMajorToMinor("1.5", "JPY")).toThrow(/dp/);
  });
  it("formats minor back to major", () => {
    expect(formatMinor(1_234n, "USD")).toBe("12.34");
    expect(formatMinor(1_000n, "JPY")).toBe("1000");
    expect(formatMinor(1_234n, "BHD")).toBe("1.234");
    expect(formatMinor(-500n, "USD")).toBe("-5.00");
    expect(formatMinor(5n, "USD")).toBe("0.05");
  });
  it("round-trips", () => {
    for (const [val, ccy] of [["99.99", "USD"], ["0", "JPY"], ["12.500", "BHD"]] as const) {
      expect(formatMinor(parseMajorToMinor(val, ccy), ccy)).toBe(
        ccy === "JPY" ? "0" : val,
      );
    }
  });
});
