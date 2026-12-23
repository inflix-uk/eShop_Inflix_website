/**
 * `totalOrderValue` is the products total after discount, without delivery. The
 * delivery price is saved separately on `shippingMethod`. Use these helpers
 * wherever a page shows what the customer paid.
 */
export interface OrderDelivery {
  name?: string;
  price?: number | null;
}

type OrderWithDelivery = { shippingMethod?: OrderDelivery | null } | null | undefined;

/** Delivery price saved on the order, or null when no delivery was saved. */
export const getDeliveryPrice = (order: OrderWithDelivery): number | null => {
  const price = order?.shippingMethod?.price;
  if (price == null || !Number.isFinite(Number(price))) return null;
  return Number(price);
};

/** Adds the order's delivery price to a products total. */
export const addDelivery = (
  productsTotal: number | null | undefined,
  order: OrderWithDelivery
): number =>
  Math.round(((Number(productsTotal) || 0) + (getDeliveryPrice(order) || 0)) * 100) / 100;
