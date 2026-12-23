import { cmsServerFetchJson } from "@/app/lib/cmsServerFetch";
import { normalizeApiOriginForFetch } from "@/app/lib/cmsApiBase";

/** Shown until the store sets up its own list (admin: Product Options → Product Badges). */
const DEFAULT_PRODUCT_BADGES = ["Free Next day Delivery", "Unlocked"];

const TIMEOUT_MS = 3000;

/** Labels shown above the product name on every product page. */
export async function getProductBadgesServer(): Promise<string[]> {
  const base = normalizeApiOriginForFetch(process.env.NEXT_PUBLIC_API_URL || "");
  if (!base) return DEFAULT_PRODUCT_BADGES;
  try {
    const json = await cmsServerFetchJson<{
      status?: number;
      variantAttribute?: { isActive?: boolean };
      values?: Array<{ name?: string }>;
    }>(
      `${base}/get/variant-attributes?slug=product-badges`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
      { live: true }
    );
    if (json?.status === 404) return DEFAULT_PRODUCT_BADGES;
    if (json?.status !== 200 || json.variantAttribute?.isActive === false) return [];
    return (json.values || [])
      .map((value) => String(value?.name || "").trim())
      .filter(Boolean);
  } catch {
    // Better no badge than one the store has removed
    return [];
  }
}
