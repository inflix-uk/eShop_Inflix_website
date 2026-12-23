/** A price typed in admin can be a number, a string, "" or null. Returns null unless it is above zero. */
export const toPrice = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * What the customer pays for a variant: the sale price, or the normal price when no sale price is set.
 * Must match `variantOriginalUnit` in the backend, which rejects a cart whose prices differ from its own.
 */
export const getVariantUnitPrice = (variant: any): number | null =>
  toPrice(variant?.salePrice) ?? toPrice(variant?.Price);

/** The normal price to cross out, or null when it is not higher than what the customer pays. */
export const getStrikePrice = (variant: any, unitPrice: number | null): number | null => {
  const regular = toPrice(variant?.Price);
  return regular !== null && unitPrice !== null && regular > unitPrice ? regular : null;
};

/** The variant whose price is shown before the customer picks one: the first that has a price. */
export const getDefaultPricedVariant = (product: any): any =>
  product?.variantValues?.find((v: any) => getVariantUnitPrice(v) !== null) ?? null;
