import { currencyExponent } from "./currencies.js";

/**
 * Money primitives. All amounts are integer minor units stored as `bigint`
 * (Money Invariant 1). No floats ever touch a stored figure.
 *
 * FX rate direction is account_ccy → base_ccy at scale 10 dp (Invariant 2).
 * Conversion rounds half-even (banker's rounding) at write time (Invariant 3).
 */

/** Decimal places carried by an FX rate (Invariant 2). */
export const FX_RATE_SCALE = 10;
const FX_RATE_DENOM = 10n ** BigInt(FX_RATE_SCALE);

/** Upper sanity bound for a manual/feed FX rate (Invariant 6). */
const MAX_FX_RATE = 1_000_000_000; // 1e9

/**
 * Integer division of N/D rounded HALF-TO-EVEN (banker's rounding).
 * Sign-symmetric: 2.5→2, 3.5→4, -2.5→-2, -3.5→-4. D must be > 0.
 */
export function divRoundHalfEven(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error("denominator must be positive");
  const negative = numerator < 0n;
  const n = negative ? -numerator : numerator;
  const q = n / denominator;
  const r = n % denominator;
  const twice = r * 2n;
  let result: bigint;
  if (twice < denominator) {
    result = q;
  } else if (twice > denominator) {
    result = q + 1n;
  } else {
    // exactly half → round to even
    result = q % 2n === 0n ? q : q + 1n;
  }
  return negative ? -result : result;
}

/**
 * Parse an FX rate string (e.g. "1.0853") into a scaled bigint at FX_RATE_SCALE.
 * Enforces Invariant 6: positive, finite, ≤ MAX_FX_RATE, ≤ 10 dp precision.
 */
export function parseFxRate(input: string): bigint {
  const trimmed = input.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error(`Invalid FX rate format: ${JSON.stringify(input)}`);
  }
  const parts = trimmed.split(".");
  const intPart = parts[0] as string; // regex guarantees presence
  const fracPartRaw = parts[1] ?? "";
  if (fracPartRaw.length > FX_RATE_SCALE) {
    throw new Error(`FX rate exceeds ${FX_RATE_SCALE} dp precision: ${input}`);
  }
  const fracPart = fracPartRaw.padEnd(FX_RATE_SCALE, "0");
  const scaled = BigInt(intPart) * FX_RATE_DENOM + BigInt(fracPart);
  if (scaled <= 0n) {
    throw new Error(`FX rate must be positive: ${input}`);
  }
  if (scaled > BigInt(MAX_FX_RATE) * FX_RATE_DENOM) {
    throw new Error(`FX rate exceeds sane bound (${MAX_FX_RATE}): ${input}`);
  }
  return scaled;
}

/** Format a scaled FX-rate bigint back to a decimal string (for storage/display). */
export function formatFxRate(scaled: bigint): string {
  if (scaled < 0n) throw new Error("FX rate cannot be negative");
  const intPart = scaled / FX_RATE_DENOM;
  const frac = (scaled % FX_RATE_DENOM).toString().padStart(FX_RATE_SCALE, "0");
  return `${intPart}.${frac}`;
}

export interface ConvertArgs {
  /** Signed amount in source-currency minor units. */
  amountMinor: bigint;
  fromCurrency: string;
  toCurrency: string;
  /** account_ccy → base_ccy rate, as a decimal string (≤10 dp). */
  fxRate: string;
}

/**
 * Convert a minor-unit amount from one currency to another (Invariant 2/3).
 *
 *   base_minor = amount_minor × fxRate × 10^(toExp − fromExp)
 *
 * Computed exactly in bigint, rounded half-even to target minor units once.
 * Same-currency conversions still honour the supplied rate (callers store "1").
 */
export function convert({ amountMinor, fromCurrency, toCurrency, fxRate }: ConvertArgs): bigint {
  const fromExp = currencyExponent(fromCurrency);
  const toExp = currencyExponent(toCurrency);
  const rateScaled = parseFxRate(fxRate);
  const delta = toExp - fromExp;

  // result = amountMinor * rateScaled * 10^delta / FX_RATE_DENOM
  let numerator = amountMinor * rateScaled;
  let denominator = FX_RATE_DENOM;
  if (delta >= 0) {
    numerator *= 10n ** BigInt(delta);
  } else {
    denominator *= 10n ** BigInt(-delta);
  }
  return divRoundHalfEven(numerator, denominator);
}

/**
 * Sum stored minor-unit values. Aggregates ALWAYS sum already-rounded stored
 * figures and never re-convert (Invariant 3) so reports reconcile to the cent.
 */
export function sumMinor(values: readonly bigint[]): bigint {
  return values.reduce((acc, v) => acc + v, 0n);
}

/** Parse a major-unit decimal string (e.g. "12.34") into minor units for a currency. */
export function parseMajorToMinor(major: string, currency: string): bigint {
  const exp = currencyExponent(currency);
  const trimmed = major.trim();
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!m) throw new Error(`Invalid amount: ${JSON.stringify(major)}`);
  const sign = m[1] ? -1n : 1n;
  const intPart = m[2]!;
  const fracRaw = m[3] ?? "";
  if (fracRaw.length > exp) {
    throw new Error(`Amount has more than ${exp} dp for ${currency}: ${major}`);
  }
  const frac = fracRaw.padEnd(exp, "0");
  const scale = 10n ** BigInt(exp);
  return sign * (BigInt(intPart) * scale + BigInt(frac || "0"));
}

/** Format minor units back to a major-unit decimal string for a currency. */
export function formatMinor(amountMinor: bigint, currency: string): string {
  const exp = currencyExponent(currency);
  const negative = amountMinor < 0n;
  const abs = negative ? -amountMinor : amountMinor;
  const sign = negative ? "-" : "";
  if (exp === 0) return `${sign}${abs.toString()}`;
  const scale = 10n ** BigInt(exp);
  const intPart = abs / scale;
  const frac = (abs % scale).toString().padStart(exp, "0");
  return `${sign}${intPart}.${frac}`;
}
