/** Money is integer poisha. These helpers refuse anything that is not a safe integer. */

function assertMinor(value: number): number {
  if (!Number.isSafeInteger(value)) throw new RangeError('Money must be a safe integer of poisha');
  return value;
}

export function multiplyMinor(unitPrice: number, quantity: number): number {
  return assertMinor(assertMinor(unitPrice) * assertMinor(quantity));
}

export function sumMinor(values: readonly number[]): number {
  return assertMinor(values.reduce((acc, v) => acc + assertMinor(v), 0));
}
