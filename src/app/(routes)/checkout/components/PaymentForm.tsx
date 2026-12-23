"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  PaymentElement,
  ExpressCheckoutElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { StripeExpressCheckoutElementConfirmEvent } from "@stripe/stripe-js";
import { logCheckoutEvent } from "../api/api";

interface ExpressShippingRate {
  id: string;
  displayName: string;
  amount: number;
  deliveryEstimate?: string;
}

interface PaymentFormProps {
  onPaymentSuccess: (paymentIntent: any) => void;
  /** The payment was declined or failed, so the customer can try again. */
  onPaymentFailed?: () => void;
  totalAmount: number;
  /** Changes whenever the PaymentIntent amount was updated on the server. */
  amountVersion?: number;
  isProcessing?: boolean;
  onBeforePayment?: () => Promise<{ success: boolean; error?: string }>;
  onBeforeExpressPayment?: (expressCheckoutData: any) => Promise<{ success: boolean; error?: string }>;
  expressShippingRates?: ExpressShippingRate[];
  onExpressShippingRateChange?: (rateId: string) => Promise<{ success: boolean }>;
  returnUrl?: string;
}

const PaymentForm: React.FC<PaymentFormProps> = ({
  onPaymentSuccess,
  onPaymentFailed,
  totalAmount,
  amountVersion,
  isProcessing: externalProcessing = false,
  onBeforePayment,
  onBeforeExpressPayment,
  expressShippingRates,
  onExpressShippingRateChange,
  returnUrl,
}) => {
  const stripe = useStripe();
  const elements = useElements();

  const [message, setMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isPaymentElementComplete, setIsPaymentElementComplete] = useState<boolean>(false);
  const [expressCheckoutReady, setExpressCheckoutReady] = useState<boolean>(false);
  const [_paymentElementReady, setPaymentElementReady] = useState<boolean>(false);
  const [elementLoadError, setElementLoadError] = useState<string | null>(null);

  // Stripe caches the amount it loaded with. Reload it after a server-side
  // change so Google Pay, Apple Pay and Link show the same total as the page.
  useEffect(() => {
    if (!elements || !amountVersion) return;
    elements
      .fetchUpdates()
      .then(({ error }) => {
        if (error) console.error('Failed to refresh Stripe amount:', error.message);
      })
      .catch((error) => console.error('Failed to refresh Stripe amount:', error));
  }, [elements, amountVersion]);

  // Handle card payment form submission
  const handleSubmit = useCallback(
    async (e?: React.FormEvent<HTMLFormElement>) => {
      e?.preventDefault();

      const paymentIntentId = typeof window !== 'undefined' ? localStorage.getItem('paymentIntentId') : null;
      logCheckoutEvent({ event: 'frontend.card.handleSubmit.enter', paymentIntentId });

      if (!stripe || !elements) {
        logCheckoutEvent({ event: 'frontend.card.handleSubmit.stripe_not_ready', paymentIntentId });
        return;
      }

      setIsProcessing(true);
      setMessage(null);

      // Call validation callback before payment
      if (onBeforePayment) {
        logCheckoutEvent({ event: 'frontend.card.onBeforePayment.calling', paymentIntentId });
        try {
          const result = await onBeforePayment();
          logCheckoutEvent({
            event: 'frontend.card.onBeforePayment.result',
            paymentIntentId,
            data: { success: result.success, error: result.error },
          });
          if (!result.success) {
            setMessage(result.error || 'Please fill in all required fields.');
            setIsProcessing(false);
            return;
          }
        } catch (error: any) {
          logCheckoutEvent({
            event: 'frontend.card.onBeforePayment.threw',
            paymentIntentId,
            data: { message: error?.message },
          });
          setMessage(error.message || 'Validation failed. Please try again.');
          setIsProcessing(false);
          return;
        }
      } else {
        logCheckoutEvent({ event: 'frontend.card.onBeforePayment.not_provided', paymentIntentId });
      }

      try {
        // Use redirect: 'if_required' to stay on page for most payments
        // 3DS will open in a modal, handled automatically by Stripe
        const { error, paymentIntent } = await stripe.confirmPayment({
          elements,
          confirmParams: {
            return_url: returnUrl || `${window.location.origin}/checkout?payment_intent_success=true`,
          },
          redirect: 'if_required',
        });

        if (error) {
          // Handle payment errors
          if (error.type === "card_error" || error.type === "validation_error") {
            setMessage(error.message || "Payment failed. Please try again.");
          } else {
            setMessage("An unexpected error occurred. Please try again.");
          }
          setIsProcessing(false);
          onPaymentFailed?.();
        } else if (paymentIntent && paymentIntent.status === 'succeeded') {
          // Payment succeeded without redirect
          console.log('Payment successful:', paymentIntent.id);
          setMessage("Payment successful!");
          onPaymentSuccess({ paymentIntent });
        } else if (paymentIntent && paymentIntent.status === 'requires_action') {
          // Additional action required (e.g., 3DS) - Stripe handles this
          setMessage("Additional authentication required...");
        } else {
          // Payment is processing or in another state
          setMessage("Payment is being processed...");
        }
      } catch (err: any) {
        console.error('Payment error:', err);
        setMessage(err.message || "Payment failed. Please try again.");
        setIsProcessing(false);
        onPaymentFailed?.();
      }
    },
    [stripe, elements, onBeforePayment, onPaymentSuccess, onPaymentFailed]
  );

  // Handle Express Checkout click — request user info AND provide shipping rates.
  // Google Pay rejects with OR_BIBED_06 if we require a shipping address but
  // never return any rates for it.
  const handleExpressCheckoutClick = useCallback(
    (event: { resolve: (options: any) => void }) => {
      const rates = (expressShippingRates || []).map(r => ({
        id: r.id,
        displayName: r.displayName,
        amount: r.amount,
        deliveryEstimate: r.deliveryEstimate,
      }));
      const hasRates = rates.length > 0;

      logCheckoutEvent({
        event: 'frontend.express.click',
        data: { ratesCount: rates.length, rates: rates.map(r => r.displayName) },
      });

      event.resolve({
        emailRequired: true,
        phoneNumberRequired: true,
        shippingAddressRequired: hasRates,
        billingAddressRequired: true,
        ...(hasRates ? { shippingRates: rates } : {}),
      });
    },
    [expressShippingRates]
  );

  // User picked a shipping rate inside the wallet — sync the PaymentIntent amount.
  const handleExpressShippingRateChange = useCallback(
    async (event: any) => {
      const rateId: string = event.shippingRate?.id;
      logCheckoutEvent({
        event: 'frontend.express.shippingRateChange',
        data: { rateId, displayName: event.shippingRate?.displayName, amount: event.shippingRate?.amount },
      });
      try {
        if (onExpressShippingRateChange && rateId) {
          const result = await onExpressShippingRateChange(rateId);
          if (!result.success) {
            event.reject();
            return;
          }
          // The wallet reads its total from Elements, so refresh it first.
          const { error } = (await elements?.fetchUpdates()) || {};
          if (error) {
            event.reject();
            return;
          }
        }
        event.resolve();
      } catch (err: any) {
        logCheckoutEvent({
          event: 'frontend.express.shippingRateChange.threw',
          data: { message: err?.message },
        });
        event.reject();
      }
    },
    [elements, onExpressShippingRateChange]
  );

  // User changed address inside the wallet — re-offer the same rates.
  const handleExpressShippingAddressChange = useCallback(
    (event: any) => {
      const rates = (expressShippingRates || []).map(r => ({
        id: r.id,
        displayName: r.displayName,
        amount: r.amount,
        deliveryEstimate: r.deliveryEstimate,
      }));
      logCheckoutEvent({
        event: 'frontend.express.shippingAddressChange',
        data: { country: event.address?.country, ratesOffered: rates.length },
      });
      if (rates.length === 0) {
        event.reject();
        return;
      }
      event.resolve({ shippingRates: rates });
    },
    [expressShippingRates]
  );

  // Handle Express Checkout (Apple Pay, Google Pay, Link)
  const handleExpressCheckoutConfirm = useCallback(
    async (event: StripeExpressCheckoutElementConfirmEvent) => {
      const paymentIntentId = typeof window !== 'undefined' ? localStorage.getItem('paymentIntentId') : null;
      const expressPaymentType = (event as any).expressPaymentType;

      logCheckoutEvent({
        event: 'frontend.express.handleExpressCheckoutConfirm.enter',
        paymentIntentId,
        paymentMethodType: expressPaymentType,
        data: {
          hasShippingAddress: !!event.shippingAddress,
          hasBillingDetails: !!event.billingDetails,
          payerEmail: (event as any).payerEmail,
          payerName: (event as any).payerName,
        },
      });

      if (!stripe || !elements) {
        logCheckoutEvent({
          event: 'frontend.express.stripe_not_ready',
          paymentIntentId,
          paymentMethodType: expressPaymentType,
        });
        return;
      }

      setIsProcessing(true);
      setMessage(null);

      const expressCheckoutData = {
        billingDetails: event.billingDetails,
        shippingAddress: event.shippingAddress,
        shippingRate: (event as any).shippingRate,
        payerEmail: (event as any).payerEmail,
        payerName: (event as any).payerName,
        payerPhone: (event as any).payerPhone,
      };

      // Create the order and patch PaymentIntent metadata BEFORE stripe.confirmPayment.
      // Stripe's payment_intent.succeeded webhook is a frozen snapshot taken at the
      // moment of success, so the orderNumber must be present in metadata by then.
      if (onBeforeExpressPayment) {
        logCheckoutEvent({
          event: 'frontend.express.onBeforeExpressPayment.calling',
          paymentIntentId,
          paymentMethodType: expressPaymentType,
        });
        try {
          const result = await onBeforeExpressPayment(expressCheckoutData);
          logCheckoutEvent({
            event: 'frontend.express.onBeforeExpressPayment.result',
            paymentIntentId,
            paymentMethodType: expressPaymentType,
            data: { success: result.success, error: result.error },
          });
          if (!result.success) {
            logCheckoutEvent({
              event: 'frontend.express.aborted_pre_payment_failed',
              paymentIntentId,
              paymentMethodType: expressPaymentType,
              data: { error: result.error },
            });
            setMessage(result.error || 'Unable to prepare order. Please try again.');
            setIsProcessing(false);
            return;
          }
        } catch (error: any) {
          logCheckoutEvent({
            event: 'frontend.express.onBeforeExpressPayment.threw',
            paymentIntentId,
            paymentMethodType: expressPaymentType,
            data: { message: error?.message },
          });
          setMessage(error.message || 'Unable to prepare order. Please try again.');
          setIsProcessing(false);
          return;
        }
      } else {
        logCheckoutEvent({
          event: 'frontend.express.onBeforeExpressPayment.not_provided',
          paymentIntentId,
          paymentMethodType: expressPaymentType,
        });
      }

      try {
        logCheckoutEvent({
          event: 'frontend.express.confirmPayment.calling',
          paymentIntentId,
          paymentMethodType: expressPaymentType,
        });
        const { error, paymentIntent } = await stripe.confirmPayment({
          elements,
          confirmParams: {
            return_url: returnUrl || `${window.location.origin}/checkout?payment_intent_success=true`,
          },
          redirect: 'if_required',
        });

        if (error) {
          setMessage(error.message || "Payment failed. Please try again.");
          setIsProcessing(false);
          onPaymentFailed?.();
        } else if (paymentIntent && paymentIntent.status === 'succeeded') {
          setMessage("Payment successful!");
          onPaymentSuccess({
            paymentIntent,
            expressCheckoutData,
          });
        }
      } catch (err: any) {
        console.error('Express checkout error:', err);
        setMessage(err.message || "Payment failed. Please try again.");
        setIsProcessing(false);
        onPaymentFailed?.();
      }
    },
    [stripe, elements, onBeforeExpressPayment, onPaymentSuccess, onPaymentFailed]
  );

  // Listen for PaymentElement changes
  useEffect(() => {
    if (elements) {
      const paymentElement = elements.getElement(PaymentElement);
      if (paymentElement) {
        const handleChange = (event: { complete: boolean; error?: { message: string } }) => {
          setIsPaymentElementComplete(event.complete);
          if (event.error) {
            setMessage(event.error.message);
          } else {
            setMessage(null);
          }
        };
        // Cast to any to access the on method which exists at runtime
        (paymentElement as any).on("change", handleChange);
      }
    }
  }, [elements]);

  // Check if 3DS redirect happened and handle return
  useEffect(() => {
    if (!stripe) return;

    const queryParams = new URLSearchParams(window.location.search);
    const paymentIntentSuccess = queryParams.get('payment_intent_success');
    const paymentIntentClientSecret = queryParams.get('payment_intent_client_secret');

    if (paymentIntentSuccess === 'true' && paymentIntentClientSecret) {
      // User returned from 3DS redirect
      stripe.retrievePaymentIntent(paymentIntentClientSecret).then(({ paymentIntent }) => {
        if (paymentIntent && paymentIntent.status === 'succeeded') {
          onPaymentSuccess({ paymentIntent });
        } else if (paymentIntent && paymentIntent.status === 'requires_payment_method') {
          setMessage('Payment failed. Please try another payment method.');
        }
      });
    }
  }, [stripe, onPaymentSuccess]);

  const formattedAmount = totalAmount.toFixed(2);
  const isButtonDisabled = isProcessing || externalProcessing || !stripe || !elements || !isPaymentElementComplete;

  return (
    <div className="payment-form-container space-y-6">
      {/* Express Checkout Section - Apple Pay, Google Pay, Link */}
      {!elementLoadError && (
        <div className="express-checkout-section">
          <ExpressCheckoutElement
            onClick={handleExpressCheckoutClick}
            onConfirm={handleExpressCheckoutConfirm}
            onShippingAddressChange={handleExpressShippingAddressChange}
            onShippingRateChange={handleExpressShippingRateChange}
            onReady={() => setExpressCheckoutReady(true)}
            onLoadError={(error) => {
              console.log('Express checkout not available:', error);
              // This is normal if Apple Pay/Google Pay aren't set up on this device/browser
            }}
            options={{
              buttonType: {
                applePay: 'buy',
                googlePay: 'buy',
              },
            }}
          />
        </div>
      )}

      {/* Divider - only show if express checkout is available */}
      {expressCheckoutReady && (
        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-300"></div>
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-4 bg-white text-gray-500">Or pay with card</span>
          </div>
        </div>
      )}

      {/* Card Payment Form */}
      <form id="payment-form" onSubmit={handleSubmit} className="space-y-4">
        {elementLoadError ? (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-md text-sm">
            <p className="font-medium">Payment form error</p>
            <p>{elementLoadError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 text-red-600 underline hover:text-red-800"
            >
              Refresh page to try again
            </button>
          </div>
        ) : (
          <PaymentElement
            id="payment-element"
            onReady={() => {
              console.log('Payment element ready');
              setPaymentElementReady(true);
            }}
            onLoadError={(error) => {
              console.error('Payment element load error:', error);
              // Check for common error types - error has shape { elementType, error: StripeError }
              const errorMessage = error?.error?.message || 'Unknown error';
              if (errorMessage.includes('401') || errorMessage.includes('Unauthorized')) {
                setElementLoadError('Payment configuration error. Please contact support or try again later.');
              } else {
                setElementLoadError('Failed to load payment form. Please refresh the page.');
              }
              setMessage(null);
            }}
            options={{
              layout: 'tabs',
            }}
          />
        )}

        {/* Error/Success Message */}
        {message && !elementLoadError && (
          <div
            id="payment-message"
            className={`text-sm p-3 rounded-md ${
              message.includes('successful')
                ? 'bg-green-50 text-green-700 border border-green-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {message}
          </div>
        )}

        {/* Pay Button */}
        {!elementLoadError && (
          <button
            type="submit"
            disabled={isButtonDisabled}
            className={`w-full rounded-md border border-transparent px-4 py-3 text-base font-medium text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 transition-colors ${
              isButtonDisabled
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-primary hover:bg-primary-dark focus:ring-primary'
            }`}
          >
            {isProcessing || externalProcessing ? (
              <span className="flex items-center justify-center">
                <svg
                  className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  ></circle>
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
                Processing...
              </span>
            ) : (
              `Pay GBP ${formattedAmount}`
            )}
          </button>
        )}
      </form>

      {/* Security Notice */}
      <div className="flex items-center justify-center text-xs text-gray-500 mt-4">
        <svg
          className="w-4 h-4 mr-1"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
        Secured by Stripe. Your payment information is encrypted.
      </div>
    </div>
  );
};

export default PaymentForm;
