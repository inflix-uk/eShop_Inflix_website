import { addDelivery, getDeliveryPrice } from '@/app/lib/orderTotals';
import type { FC, ReactNode } from 'react';
import type { Order, OrderCalculations } from '../types';
import { getProductsTotal, getStatusBadge } from '../utils';

interface OrderHeaderProps {
  order: Order;
  calculations: OrderCalculations;
}

const Detail: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <div>
    <dt className="text-xs text-gray-500">{label}</dt>
    <dd className="mt-0.5 text-sm font-semibold text-gray-900">{children}</dd>
  </div>
);

const OrderHeader: FC<OrderHeaderProps> = ({ order, calculations }) => {
  const { datePlaced, timePlaced, totalItems, saleAmount } = calculations;
  const deliveryPrice = getDeliveryPrice(order);
  const productsTotal = getProductsTotal(order, saleAmount);
  const hasDiscount = Boolean(order.coupon?.length) && saleAmount > productsTotal;
  const badge = getStatusBadge(order.status);

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-200 bg-gray-50 px-5 py-4">
      <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:flex sm:gap-x-10">
        <Detail label="Order number">{order.orderNumber}</Detail>
        <Detail label="Placed">
          {datePlaced}, {timePlaced}
        </Detail>
        <Detail label="Items">{totalItems}</Detail>
        <Detail label="Total">
          {hasDiscount && (
            <span className="mr-2 font-normal text-gray-500 line-through">
              £{addDelivery(saleAmount, order).toFixed(2)}
            </span>
          )}
          £{addDelivery(productsTotal, order).toFixed(2)}
          {deliveryPrice != null && (
            <span className="block text-xs font-normal text-gray-500">
              {deliveryPrice === 0
                ? 'Free delivery'
                : `Includes £${deliveryPrice.toFixed(2)} delivery`}
            </span>
          )}
        </Detail>
      </dl>
      <span
        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${badge.className}`}
      >
        {badge.label}
      </span>
    </div>
  );
};

export default OrderHeader;
