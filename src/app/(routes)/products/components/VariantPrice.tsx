import React from "react";
import { getStrikePrice, getVariantUnitPrice } from "../services/priceService";

const VariantPrice: React.FC<{
  selectedVariant: { Price: number; salePrice: number };
}> = ({ selectedVariant }) => {
  if (!selectedVariant) {
    return null;
  }

  const price = getVariantUnitPrice(selectedVariant);
  const original = getStrikePrice(selectedVariant, price);

  // Not on sale: no discount badge
  if (price === null || original === null) {
    return null;
  }

  const discountPercentage = Math.round(((original - price) / original) * 100);

  return (
    <div className="sm:text-sm text-[10px] bg-black bg-opacity-80 px-3 py-1 text-white rounded-lg flex flex-col items-center justify-center ms-1 text-nowrap font-bold">
      <span>{discountPercentage}% OFF</span>
    </div>
  );
};
export default VariantPrice;
