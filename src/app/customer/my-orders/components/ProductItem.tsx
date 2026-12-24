import type { FC } from 'react';
import Image from 'next/image';
import { PhotoIcon } from '@heroicons/react/24/outline';
import type { OrderItem } from '../types';
import { getProductImageUrl } from '../utils';

interface ProductItemProps {
  item: OrderItem;
  baseUrl: string;
}

const ProductItem: FC<ProductItemProps> = ({ item, baseUrl }) => {
  const imageUrl = getProductImageUrl(item, baseUrl);
  const mainProductName = item.productName || item.name;
  // Prices can be saved as text on older orders
  const price = Number(item.Price) || 0;
  const salePrice = Number(item.salePrice) || 0;

  return (
    <li className="flex gap-4 py-4">
      <div className="flex h-20 w-20 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={mainProductName || ''}
            className="h-full w-full object-cover"
            width={80}
            height={80}
            unoptimized
          />
        ) : (
          <PhotoIcon className="h-8 w-8 text-gray-300" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-gray-900">{mainProductName}</h3>
        {item.name && item.name !== mainProductName && (
          <p className="mt-0.5 text-sm text-gray-600">{item.name}</p>
        )}
        <p className="mt-1 text-sm text-gray-600">Quantity: {item.qty}</p>
        {item.SKU && <p className="mt-1 text-xs text-gray-500">SKU: {item.SKU}</p>}
      </div>
      <div className="flex-shrink-0 text-right text-sm">
        <p className="font-semibold text-gray-900">£{salePrice.toFixed(2)}</p>
        {price > salePrice && (
          <p className="text-gray-500 line-through">£{price.toFixed(2)}</p>
        )}
      </div>
    </li>
  );
};

export default ProductItem;
