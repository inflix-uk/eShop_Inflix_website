import { getVariantKind } from "../utils/variantUtils";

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

/**
 * The variant whose price is shown before the customer picks one, and the one Google is told about:
 * the first in-stock variant with a price, or the first with a price when all are sold out.
 * When every picker is condition or storage the page pre-selects the cheapest in-stock variant, so use that.
 */
export const getDefaultPricedVariant = (product: any): any => {
  const priced = (product?.variantValues || []).filter((v: any) => getVariantUnitPrice(v) !== null);
  const inStock = priced.filter((v: any) => Number(v.Quantity) > 0);
  if (inStock.length === 0) return priced[0] ?? null;

  const pickers = product?.variantNames || [];
  const isPreselected =
    pickers.length > 0 &&
    pickers.every((p: any) => ["condition", "storage"].includes(getVariantKind(p?.name || "")));
  if (!isPreselected) return inStock[0];

  return inStock.reduce((best: any, v: any) =>
    getVariantUnitPrice(v)! < getVariantUnitPrice(best)! ? v : best
  );
};
