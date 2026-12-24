"use client";

import type { FC } from 'react';
import type { Order } from '../types';
import { calculateOrderDetails } from '../utils';
import { useAuth } from '@/app/context/Auth';

import OrderHeader from './OrderHeader';
import ProductItem from './ProductItem';
import OrderTimeline from './OrderTimeline';
import OrderStatusSection from './OrderStatusSection';

interface OrderCardProps {
  order: Order;
  onStartChat: (order: Order) => void;
  onOpenReturnModal: (order: Order) => void;
}

const OrderCard: FC<OrderCardProps> = ({ order, onStartChat, onOpenReturnModal }) => {
  const auth = useAuth();
  const baseUrl = auth?.ip || process.env.NEXT_PUBLIC_API_URL || '';
  const calculations = calculateOrderDetails(order);

  return (
    <article
      aria-label={`Order ${order.orderNumber}`}
      className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
    >
      <OrderHeader order={order} calculations={calculations} />

      <ul className="divide-y divide-gray-100 px-5">
        {calculations.regularItems.map((product, index) => (
          <ProductItem key={product._id || index} item={product} baseUrl={baseUrl} />
        ))}
      </ul>

      {/* Return progress - only once a return has been requested */}
      {order.returnRequestInitiated && <OrderTimeline order={order} />}

      <OrderStatusSection
        order={order}
        onStartChat={onStartChat}
        onOpenReturnModal={onOpenReturnModal}
      />
    </article>
  );
};

export default OrderCard;
