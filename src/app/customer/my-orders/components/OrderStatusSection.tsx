"use client";

import type { FC } from 'react';
import type { Order } from '../types';
import { isReturnInitiated, getReturnStatusLabel } from '../utils';
import { getTrackingUrl } from '@/utils/courierTracking';

interface OrderStatusSectionProps {
  order: Order;
  onStartChat: (order: Order) => void;
  onOpenReturnModal: (order: Order) => void;
}

const buttonBase =
  'inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';
const primaryButton = `${buttonBase} bg-primary text-white hover:bg-secondary`;
const secondaryButton = `${buttonBase} border border-gray-300 bg-white text-gray-800 hover:bg-gray-50`;

const getStatusMessage = (order: Order): string => {
  switch (order.status) {
    case 'Pending':
      return "We're preparing your order and it will be on its way soon.";
    case 'Approved':
      return 'Your order has been approved and is being processed.';
    case 'Shipped': {
      const { provider, trackingNumber } = order.shippingDetails || {};
      return `Your order has been dispatched${provider ? ` with ${provider}` : ''}.${
        trackingNumber ? ` Tracking number: ${trackingNumber}` : ''
      }`;
    }
    case 'Delivered':
      return 'Your order has been delivered.';
    case 'Refunded':
      return 'Your refund has been processed and should reach your account in 3 to 5 days.';
    case 'Cancelled':
      return 'This order has been cancelled. Message us if you have any questions.';
    case 'Failed':
      return "There was a problem and this order wasn't completed. Please message us for help.";
    default:
      return '';
  }
};

const OrderStatusSection: FC<OrderStatusSectionProps> = ({
  order,
  onStartChat,
  onOpenReturnModal,
}) => {
  const message = getStatusMessage(order);
  const isShipped = order.status === 'Shipped';
  const canReturn = isShipped || order.status === 'Delivered';
  const trackingUrl = isShipped ? getTrackingUrl(order.shippingDetails) : '';

  return (
    <div className="flex flex-col gap-4 border-t border-gray-200 px-5 py-4 md:flex-row md:items-center md:justify-between">
      <p className="min-w-0 break-words text-sm text-gray-700">{message}</p>
      <div className="flex flex-shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
        {canReturn &&
          (isReturnInitiated(order) ? (
            <span className="px-2 text-sm font-medium text-gray-600">
              {getReturnStatusLabel(order)}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onOpenReturnModal(order)}
              className={secondaryButton}
            >
              Return an item
            </button>
          ))}
        <button type="button" onClick={() => onStartChat(order)} className={secondaryButton}>
          Message us
        </button>
        {trackingUrl && (
          <a
            href={trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={primaryButton}
          >
            Track parcel
          </a>
        )}
      </div>
    </div>
  );
};

export default OrderStatusSection;
