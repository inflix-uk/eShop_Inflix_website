type ShippingMethodRow = {
  name?: string;
  description?: string;
  price?: number | string | null;
  estimatedDays?: string | null;
  order?: number | null;
};

export type ShippingOptions = {
  methods?: ShippingMethodRow[];
  freeShippingThreshold?: number | null;
  freeShippingEnabled?: boolean;
};

/** The delivery options set in admin, as the checkout charges them. Null when they can't be read. */
export async function getShippingOptionsServer(): Promise<ShippingOptions | null> {
  const base = String(process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
  if (!base) return null;
  try {
    const res = await fetch(`${base}/shipping/methods/active`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.success && json.data ? json.data : null;
  } catch {
    return null;
  }
}

/** "2-3 working days" -> 2 to 3, "1 day" -> 1 to 1. Null when there is no number of days. */
function parseTransitDays(text: unknown): { min: number; max: number } | null {
  const value = String(text || "").toLowerCase();
  if (!value.includes("day")) return null;
  const numbers = (value.match(/\d+/g) || []).map(Number);
  if (numbers.length === 0 || numbers.length > 2) return null;
  return { min: Math.min(...numbers), max: Math.max(...numbers) };
}

/**
 * Delivery options for Google, one per method, at the price the checkout charges for this item.
 * Same rule as getShippingPrice in checkout/hooks/useCheckout.ts: above the free delivery
 * threshold only the first method is free. Empty when the options are unknown.
 */
export function buildShippingDetails(
  options: ShippingOptions | null | undefined,
  itemPrice: number | null
): Record<string, unknown>[] {
  const methods = [...(options?.methods || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const threshold = Number(options?.freeShippingThreshold);
  const isFree =
    Boolean(options?.freeShippingEnabled) &&
    threshold > 0 &&
    itemPrice !== null &&
    itemPrice >= threshold;

  return methods.flatMap((method, index) => {
    // Collecting from the shop is not delivery.
    if (/collect|pick[\s-]?up/i.test(String(method.name || ""))) return [];
    const price = Number(method.price);
    if (method.price == null || !Number.isFinite(price) || price < 0) return [];
    const days = parseTransitDays(method.estimatedDays);
    return [
      {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: isFree && index === 0 ? 0 : price,
          currency: "GBP",
        },
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "GB" },
        ...(days && {
          deliveryTime: {
            "@type": "ShippingDeliveryTime",
            transitTime: {
              "@type": "QuantitativeValue",
              minValue: days.min,
              maxValue: days.max,
              unitCode: "DAY",
            },
          },
        }),
      },
    ];
  });
}
