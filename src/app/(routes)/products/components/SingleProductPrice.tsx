import React from "react";
import { getStrikePrice, getVariantUnitPrice } from "../services/priceService";

export default function SingleProductPrice({
  product,
  groupOverridePrice,
  suppressPrice,
}: any) {
  const variant = product?.variantValues?.[0];
  const sale =
    typeof groupOverridePrice === "number" && groupOverridePrice > 0
      ? groupOverridePrice
      : getVariantUnitPrice(variant) ?? 0;
  const original = getStrikePrice(variant, sale);

  return (
    <>
      {product?.productType?.type === "single" && (
        suppressPrice ? (
          <div className="mt-1 h-7 w-40 animate-pulse rounded bg-gray-100" />
        ) : (
          <div className="flex flex-row items-center gap-1">
            {original !== null && (
              <s>
                <p className="text-sm font-light text-gray-900">
                  £{original.toLocaleString("en-GB", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{" "}
                  {typeof groupOverridePrice === "number" ? "was" : "new"}
                </p>
              </s>
            )}
            <p className="md:text-xl sm:text-lg text-md font-bold text-gray-900">
              £{sale.toLocaleString("en-GB", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
          </div>
        )
      )}
    </>
  );
}
