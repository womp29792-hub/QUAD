/** Convert a human amount ("1.5") into base units for the given decimals. */
export function toBaseUnits(display: string, decimals: number): string {
  const trimmed = display.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error('invalid amount');
  }
  const [whole, frac = ''] = trimmed.split('.');
  if (frac.length > decimals) {
    throw new Error(`amount has more than ${decimals} decimal places`);
  }
  const fracPadded = (frac + '0'.repeat(decimals)).slice(0, decimals);
  return (BigInt(whole || '0') * 10n ** BigInt(decimals) + BigInt(fracPadded || '0')).toString();
}

export function positiveBaseUnits(value: string, decimals: number): string | undefined {
  try {
    const base = toBaseUnits(value, decimals);
    return BigInt(base) > 0n ? base : undefined;
  } catch {
    return undefined;
  }
}
