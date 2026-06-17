/**
 * Currency → minor-unit exponent map. This is the SINGLE SOURCE OF SCALE
 * (Money Invariant 1). Minor units = major × 10^exponent.
 *   USD exponent 2 → $1.00 = 100 minor units
 *   JPY exponent 0 → ¥1   = 1 minor unit
 *   BHD exponent 3 → 1.000 = 1000 minor units
 *
 * Exponents follow ISO 4217. Add currencies here as needed; never infer scale
 * anywhere else in the codebase.
 */
export const CURRENCY_EXPONENTS: Readonly<Record<string, number>> = Object.freeze({
  // exponent 0
  JPY: 0,
  KRW: 0,
  VND: 0,
  CLP: 0,
  ISK: 0,
  XOF: 0,
  XAF: 0,
  PYG: 0,
  RWF: 0,
  UGX: 0,
  // exponent 3
  BHD: 3,
  IQD: 3,
  JOD: 3,
  KWD: 3,
  OMR: 3,
  TND: 3,
  LYD: 3,
  // exponent 2 (the common case)
  USD: 2,
  EUR: 2,
  GBP: 2,
  CHF: 2,
  CAD: 2,
  AUD: 2,
  NZD: 2,
  CNY: 2,
  HKD: 2,
  SGD: 2,
  INR: 2,
  PHP: 2,
  MYR: 2,
  THB: 2,
  IDR: 2,
  SEK: 2,
  NOK: 2,
  DKK: 2,
  PLN: 2,
  CZK: 2,
  HUF: 2,
  ZAR: 2,
  BRL: 2,
  MXN: 2,
  AED: 2,
  SAR: 2,
  TRY: 2,
  ILS: 2,
});

export type CurrencyCode = string;

export function isSupportedCurrency(code: string): boolean {
  return Object.prototype.hasOwnProperty.call(CURRENCY_EXPONENTS, code);
}

/** Minor-unit exponent for a currency. Throws on unknown currency. */
export function currencyExponent(code: string): number {
  const exp = CURRENCY_EXPONENTS[code];
  if (exp === undefined) {
    throw new Error(`Unsupported currency code: ${JSON.stringify(code)}`);
  }
  return exp;
}
