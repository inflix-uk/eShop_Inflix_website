"use client";

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExclamationTriangleIcon, ShoppingBagIcon } from '@heroicons/react/24/outline';
import Top from '@/app/customer/components/TopBar';
import Sidebar from '@/app/customer/components/Sidebar';
import { OrderCard } from './components';
import ReturnItemModal from './components/ReturnModal';
import { useOrders } from './hooks/useOrders';
import type { Order } from './types';

const primaryButton =
  'inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

export default function MyOrders() {
  const router = useRouter();
  const [selectedPage, setSelectedPage] = useState('My-Orders');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const {
    orders,
    isLoading,
    error,
    refetchOrders,
    refreshOrders,
    isModalOpen,
    currentOrder,
    openReturnModal,
    closeReturnModal,
    selectedReason,
    setSelectedReason,
    orderDetails,
    setOrderDetails,
    orderImages,
    setOrderImages,
  } = useOrders();

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);
  const closeSidebar = () => setIsSidebarOpen(false);

  const handleStartChat = (order: Order): void => {
    router.push(`/customer/messages?orderId=${order._id}&orderNumber=${order.orderNumber}`);
  };

  return (
    <>
      <Sidebar
        selectedPage={selectedPage}
        setSelectedPage={setSelectedPage}
        isSidebarOpen={isSidebarOpen}
        closeSidebar={closeSidebar}
        toggleSidebar={toggleSidebar}
      />
      <div
        className={`customer-account flex flex-col bg-gray-50 lg:pl-72 ${isSidebarOpen ? 'pl-0' : ''}`}
      >
        <Top
          toggleSidebar={toggleSidebar}
          isSidebarOpen={isSidebarOpen}
          selectedPage={selectedPage}
          setSelectedPage={setSelectedPage}
        />
        <main className="flex-1 px-4 py-8 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-5xl">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">My orders</h1>
            <p className="mt-1 text-sm text-gray-600">
              Track deliveries, start a return or message us about an order.
            </p>

            <section aria-label="Your orders" aria-busy={isLoading} className="mt-6">
              {isLoading && (
                <div role="status" className="space-y-5">
                  <span className="sr-only">Loading your orders</span>
                  {[0, 1].map((i) => (
                    <div
                      key={i}
                      className="animate-pulse rounded-xl border border-gray-200 bg-white p-5"
                    >
                      <div className="h-4 w-40 rounded bg-gray-200" />
                      <div className="mt-6 flex gap-4">
                        <div className="h-20 w-20 rounded-lg bg-gray-200" />
                        <div className="flex-1 space-y-3 pt-1">
                          <div className="h-4 w-2/3 rounded bg-gray-200" />
                          <div className="h-4 w-1/4 rounded bg-gray-200" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {error && !isLoading && (
                <div
                  role="alert"
                  className="rounded-xl border border-gray-200 bg-white px-6 py-14 text-center"
                >
                  <ExclamationTriangleIcon
                    className="mx-auto h-10 w-10 text-red-500"
                    aria-hidden="true"
                  />
                  <p className="mt-4 text-base font-semibold text-gray-900">{error}</p>
                  <button
                    type="button"
                    onClick={refetchOrders}
                    className={`mt-6 ${primaryButton}`}
                  >
                    Try again
                  </button>
                </div>
              )}

              {!isLoading && !error && orders.length === 0 && (
                <div className="rounded-xl border border-gray-200 bg-white px-6 py-14 text-center">
                  <ShoppingBagIcon
                    className="mx-auto h-12 w-12 text-gray-400"
                    aria-hidden="true"
                  />
                  <p className="mt-4 text-lg font-semibold text-gray-900">No orders yet</p>
                  <p className="mx-auto mt-2 max-w-md text-sm text-gray-600">
                    When you place an order, you can track it and manage returns here. Orders
                    placed with a different email address won&apos;t show in this account.
                  </p>
                  <Link href="/" className={`mt-6 ${primaryButton}`}>
                    Start shopping
                  </Link>
                </div>
              )}

              {!isLoading && !error && orders.length > 0 && (
                <div className="space-y-5">
                  {orders.map((order) => (
                    <OrderCard
                      key={order._id}
                      order={order}
                      onStartChat={handleStartChat}
                      onOpenReturnModal={openReturnModal}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        </main>
      </div>

      {currentOrder && (
        <ReturnItemModal
          key={currentOrder._id}
          isModalOpen={isModalOpen}
          setIsModalOpen={(isOpen) => {
            if (!isOpen) closeReturnModal();
          }}
          selectedReason={selectedReason}
          setSelectedReason={setSelectedReason}
          order={currentOrder}
          orderDetails={orderDetails}
          setOrderDetails={setOrderDetails}
          orderImages={orderImages}
          setOrderImages={setOrderImages}
          onSubmitted={refreshOrders}
        />
      )}
    </>
  );
}
