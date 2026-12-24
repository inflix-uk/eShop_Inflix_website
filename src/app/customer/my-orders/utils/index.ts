import type { Order, OrderItem, OrderCalculations, OrderStatus } from '../types';

/**
 * Format date for timeline display
 */
export const formatTimelineDate = (dateString: string): string => {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  };
  return new Date(dateString).toLocaleDateString(undefined, options);
};

/**
 * Format time for timeline display
 */
export const formatTimelineTime = (dateString: string): string => {
  const options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
  };
  return new Date(dateString).toLocaleTimeString(undefined, options);
};

/**
 * Format date in UK format (e.g. 24 Dec 2026)
 */
export const formatDateUK = (dateString: string): string => {
  return new Date(dateString).toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

/**
 * Format time in UK format (HH:MM)
 */
export const formatTimeUK = (dateString: string): string => {
  return new Date(dateString).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Calculate order details
 */
export const calculateOrderDetails = (order: Order): OrderCalculations => {
  const regularItems = Array.isArray(order.cart) ? order.cart : [];

  const totalItems = regularItems.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  const saleAmount = regularItems.reduce(
    (sum, item) => sum + (Number(item.salePrice) || 0) * (Number(item.qty) || 0),
    0
  );

  const datePlaced = formatDateUK(order.createdAt);
  const timePlaced = formatTimeUK(order.createdAt);

  return {
    regularItems,
    totalItems,
    saleAmount,
    datePlaced,
    timePlaced,
  };
};

/** What the customer paid for products: the saved total, or the cart's when none was saved. */
export const getProductsTotal = (order: Order, saleAmount: number): number =>
  order.totalOrderValue == null || !Number.isFinite(Number(order.totalOrderValue))
    ? saleAmount
    : Number(order.totalOrderValue);

/** Customer-facing label and badge colours for each order status. */
export const getStatusBadge = (
  status: OrderStatus | string
): { label: string; className: string } => {
  switch (status) {
    case 'Pending':
      return { label: 'Preparing', className: 'bg-amber-50 text-amber-800 ring-amber-200' };
    case 'Approved':
      return { label: 'Approved', className: 'bg-blue-50 text-blue-800 ring-blue-200' };
    case 'Shipped':
      return { label: 'On its way', className: 'bg-blue-50 text-blue-800 ring-blue-200' };
    case 'Delivered':
      return { label: 'Delivered', className: 'bg-teal-50 text-teal-800 ring-teal-200' };
    case 'Failed':
      return { label: 'Not completed', className: 'bg-red-50 text-red-800 ring-red-200' };
    default:
      return { label: status, className: 'bg-gray-100 text-gray-700 ring-gray-200' };
  }
};

/** API origin without trailing slash (matches checkout / cart image logic). */
function normalizeApiOrigin(raw: string): string {
  return (raw || "").replace(/\/+$/, "");
}

function absoluteFromApiBase(base: string, path: string): string {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const origin = normalizeApiOrigin(base);
  let p = path.startsWith("/") ? path : `/${path}`;
  if (!p.toLowerCase().startsWith("/uploads/") && p.startsWith("/products/")) {
    p = `/uploads${p}`;
  }
  return `${origin}${p}`;
}

/**
 * Resolve product image URL for order line items (handles cart + persisted order shapes).
 */
export const getProductImageUrl = (item: OrderItem, baseUrl: string): string => {
  const origin =
    normalizeApiOrigin(baseUrl) ||
    normalizeApiOrigin(process.env.NEXT_PUBLIC_API_URL || "");

  if (item.variantImages && item.variantImages.length > 0) {
    const img = item.variantImages[0];
    if (img.url) return img.url;
    if (img.path) return absoluteFromApiBase(origin, img.path);
  }

  if (item.galleryImages && item.galleryImages.length > 0) {
    const img = item.galleryImages[0];
    if (img.url) return img.url;
    if (img.path) return absoluteFromApiBase(origin, img.path);
  }

  if (item.productthumbnail) {
    if (typeof item.productthumbnail === "string") {
      const t = item.productthumbnail.trim();
      if (!t) return "";
      if (t.startsWith("http://") || t.startsWith("https://")) return t;
      if (t.startsWith("/")) return absoluteFromApiBase(origin, t);
      return absoluteFromApiBase(origin, `uploads/products/${t}`);
    }
    if (item.productthumbnail.url) return item.productthumbnail.url;
    if (item.productthumbnail.path) {
      return absoluteFromApiBase(origin, item.productthumbnail.path);
    }
  }

  if (item.metaImage?.url) return item.metaImage.url;
  if (item.metaImage?.path) {
    return absoluteFromApiBase(origin, item.metaImage.path);
  }

  if (item.image) {
    if (item.image.startsWith("http://") || item.image.startsWith("https://")) {
      return item.image;
    }
    return absoluteFromApiBase(origin, item.image);
  }

  return "";
};

/**
 * Check if return is already initiated or converted
 */
export const isReturnInitiated = (order: Order): boolean => {
  return Boolean(order.returnRequestInitiated || order.returnOrderId);
};

/**
 * Get return status label
 */
export const getReturnStatusLabel = (order: Order): string => {
  if (order.returnOrderId) {
    return 'Return Approved';
  }
  if (order.returnRequestInitiated) {
    return 'Return Requested';
  }
  return '';
};

/**
 * Calculate timeline progress percentage
 */
export const getTimelineProgress = (order: Order): string => {
  if (order.returnOrderId) {
    return '100%';
  }
  if (order.returnRequestInitiated) {
    return '50%';
  }
  return '0%';
};
