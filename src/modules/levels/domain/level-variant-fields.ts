/** Extracts the `variant` object of a stored level document, or an empty object if absent. */
export function variantOf(data: unknown): Readonly<Record<string, unknown>> {
  const variant = isRecord(data) ? data['variant'] : undefined;
  return isRecord(variant) ? variant : {};
}

/**
 * Extracts all positive integer fields of a `variant` section. Used to snapshot economic level fields
 * generically without coupling `levels` to `wallet` or any specific variant (RNF-07, D-274).
 */
export function positiveIntFieldsOf(
  variant: Readonly<Record<string, unknown>>,
): Readonly<Record<string, number>> {
  const fields: Record<string, number> = {};
  for (const [key, value] of Object.entries(variant)) {
    if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
      fields[key] = value;
    }
  }
  return fields;
}

/**
 * Returns true if updating from `(oldOrder, oldFields)` to `(newOrder, newFields)` changes the level's order
 * or removes/reduces any positive integer field of its `variant` section (RN-COM-74, RN-ECO-12, RN-ECO-14).
 */
export function hasEconomicRegressionOrOrderChange(
  oldOrder: number,
  oldFields: Readonly<Record<string, number>>,
  newOrder: number,
  newFields: Readonly<Record<string, number>>,
): boolean {
  if (oldOrder !== newOrder) return true;
  for (const [key, oldValue] of Object.entries(oldFields)) {
    const newValue = newFields[key] ?? 0;
    if (newValue < oldValue) return true;
  }
  return false;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
