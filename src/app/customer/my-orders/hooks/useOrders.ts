"use client";

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/app/context/Auth';
import { getUserOrders } from '../services/ordersService';
import type { Order, ImageFile } from '../types';

const LOAD_ERROR = "We couldn't load your orders. Please try again.";

interface UseOrdersReturn {
  orders: Order[];
  isLoading: boolean;
  error: string | null;
  refetchOrders: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  // Modal state
  isModalOpen: boolean;
  currentOrder: Order | null;
  openReturnModal: (order: Order) => void;
  closeReturnModal: () => void;
  // Return form state
  selectedReason: string;
  setSelectedReason: (reason: string) => void;
  orderDetails: string;
  setOrderDetails: (details: string) => void;
  orderImages: ImageFile[];
  setOrderImages: React.Dispatch<React.SetStateAction<ImageFile[]>>;
}

export const useOrders = (): UseOrdersReturn => {
  const auth = useAuth();
  const userId = auth?.user?._id;

  // Orders state
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [currentOrder, setCurrentOrder] = useState<Order | null>(null);

  // Return form state
  const [selectedReason, setSelectedReason] = useState<string>('');
  const [orderDetails, setOrderDetails] = useState<string>('');
  const [orderImages, setOrderImages] = useState<ImageFile[]>([]);

  // Fetch orders. `silent` keeps the current list on screen while refreshing.
  const loadOrders = useCallback(async (silent: boolean) => {
    if (!userId) {
      setIsLoading(false);
      return;
    }

    if (!silent) {
      setIsLoading(true);
      setError(null);
    }

    try {
      const response = await getUserOrders(userId);
      // The API answers 201 with orders, and 200 with an empty list when the
      // customer has none yet. Both are successes.
      if (response.status === 200 || response.status === 201) {
        setOrders(Array.isArray(response.orders) ? response.orders : []);
        setError(null);
      } else if (!silent) {
        setError(LOAD_ERROR);
      }
    } catch (err) {
      console.error('Error fetching orders:', err);
      if (!silent) setError(LOAD_ERROR);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [userId]);

  const fetchOrders = useCallback(() => loadOrders(false), [loadOrders]);
  const refreshOrders = useCallback(() => loadOrders(true), [loadOrders]);

  // Initial fetch
  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Modal handlers
  const openReturnModal = useCallback((order: Order) => {
    setCurrentOrder(order);
    setIsModalOpen(true);
    // Reset form state
    setSelectedReason('');
    setOrderDetails('');
    setOrderImages([]);
  }, []);

  const closeReturnModal = useCallback(() => {
    // currentOrder is kept so the return modal can still show its success message
    setIsModalOpen(false);
    // Clean up image URLs
    orderImages.forEach((image) => URL.revokeObjectURL(image.id));
    setOrderImages([]);
    setSelectedReason('');
    setOrderDetails('');
  }, [orderImages]);

  return {
    orders,
    isLoading,
    error,
    refetchOrders: fetchOrders,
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
  };
};

export default useOrders;
