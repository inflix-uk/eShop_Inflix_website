import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useAuth } from '@/app/context/Auth';
import { useAppDispatch, useAppSelector } from '@/app/lib/hooks';
import { setUser } from '@/app/lib/features/userslice/userSlice';
import { setPaymentDetails } from '@/app/lib/features/paymentdetails/paymentDetailsSlice';
import { toast } from 'react-toastify';
import { useRouter } from 'next/navigation';

import { AuthService } from '../services/authService';
import { OrderService } from '../services/orderService';
import { PaymentService } from '../services/paymentService';
import { CouponService } from '../services/couponService';
import { ValidationService } from '../services/validationService';
import { api, getActiveShippingMethods, ShippingMethod, logCheckoutEvent } from '../api';

import {
  ShippingInformation,
  ContactInfo,
  Errors,
  ProductItem,
  Coupon,
} from '../../../../../types';

export const useCheckout = () => {
  const auth = useAuth();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const userState = useAppSelector((state: any) => state.user);
  const paymentDetails = useAppSelector((state: any) => state.payment);

  // Initialize services with memoization
  const authService = useMemo(() => AuthService.init(), []);
  const orderService = useMemo(() => OrderService.init(), []);
  const paymentService = useMemo(() => PaymentService.init(), []);
  const couponService = useMemo(() => CouponService.init(), []);

  // State
  const [progress, setProgress] = useState<number>(0);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [errors, setErrors] = useState<Errors>(ValidationService.getCleanErrors());
  const [shippingInformation, setShippingInformation] = useState<ShippingInformation>({
    firstName: auth?.user?.firstname || '',
    lastName: auth?.user?.lastname || '',
    companyName: auth?.user?.companyname || '',
    address: auth?.user?.address?.address || '',
    apartment: auth?.user?.address?.apartment || '',
    country: auth?.user?.address?.country || 'United Kingdom',
    city: auth?.user?.address?.city || '',
    county: auth?.user?.address?.county || '',
    postalCode: auth?.user?.address?.postalCode || '',
    phoneNumber: auth?.user?.phoneNumber || '',
  });

  const [contactInfo, setContactInfo] = useState<ContactInfo>({
    email: auth?.user?.email || '',
    userId: auth?.user?._id || '',
  });

  const getPaymentIntentAccessEmail = useCallback(() => {
    return auth?.user?.email || userState?.email || 'pending@checkout.local';
  }, [auth?.user?.email, userState?.email]);

  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [enteredCoupon, setEnteredCoupon] = useState<string>('');
  const [isCouponValid, setIsCouponValid] = useState<boolean>(false);
  const [couponError, setCouponError] = useState<string>('');
  const [totalSalePrice, setTotalSalePrice] = useState<number>(0);
  const [discountedPrice, setDiscountedPrice] = useState<number>(0);

  // Shipping state
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([]);
  const [selectedShippingMethod, setSelectedShippingMethod] = useState<ShippingMethod | null>(null);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState<number | null>(null);
  const [freeShippingEnabled, setFreeShippingEnabled] = useState<boolean>(false);
  const [shippingMethodsLoaded, setShippingMethodsLoaded] = useState<boolean>(false);
  // True only once the store's delivery options were really fetched, so a failed
  // request is never mistaken for "this store charges no delivery".
  const [shippingMethodsConfirmed, setShippingMethodsConfirmed] = useState<boolean>(false);

  const [stripePromise, setStripePromise] = useState<any>(null);
  const [clientSecret, setClientSecret] = useState<string>('');
  const [paymentDetailsFetched, setPaymentDetailsFetched] = useState<boolean>(false);

  // Embedded payment state
  const [isPaymentReady, setIsPaymentReady] = useState<boolean>(false);
  const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [paymentError, setPaymentError] = useState<string>('');
  const [currentOrderNumber, setCurrentOrderNumber] = useState<string | null>(null);

  // Auth form states
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [isChecked, setIsChecked] = useState<boolean>(false);
  const [showWarning, setShowWarning] = useState<boolean>(false);
  const [generalError, setGeneralError] = useState<string>('');

  // Initialize Stripe on page load
  useEffect(() => {
    const initStripe = async () => {
      const stripe = await paymentService.initializeStripe();
      if (!stripe) {
        setPaymentError(
          'Unable to load payment provider. Check your connection and refresh the page.'
        );
      }
      setStripePromise(stripe);
    };
    initStripe();
  }, [paymentService]);

  // Recover PaymentIntent from localStorage (e.g. React Strict Mode remount wrote storage but skipped setState)
  useEffect(() => {
    if (clientSecret) return;

    const storedSecret = localStorage.getItem('clientSecret');
    const storedPaymentIntentId = localStorage.getItem('paymentIntentId');
    const createdTimestamp = localStorage.getItem('paymentIntentCreatedAt');
    const isRecentlyCreated =
      createdTimestamp && Date.now() - parseInt(createdTimestamp, 10) < 300000;

    if (
      storedSecret?.includes('_secret_') &&
      storedPaymentIntentId &&
      isRecentlyCreated
    ) {
      setClientSecret(storedSecret);
      setPaymentIntentId(storedPaymentIntentId);
      setIsPaymentReady(true);
    }
  }, [clientSecret]);

  // Fetch shipping methods on page load
  useEffect(() => {
    const fetchShippingMethods = async () => {
      try {
        const response = await getActiveShippingMethods();
        if (response.success) setShippingMethodsConfirmed(true);
        if (response.success && response.data.methods.length > 0) {
          setShippingMethods(response.data.methods);
          setFreeShippingThreshold(response.data.freeShippingThreshold);
          setFreeShippingEnabled(response.data.freeShippingEnabled);
          // Select the first shipping method by default
          setSelectedShippingMethod(response.data.methods[0]);
        }
      } catch (error) {
        console.error('Error fetching shipping methods:', error);
      } finally {
        setShippingMethodsLoaded(true);
      }
    };
    fetchShippingMethods();
  }, []);

  // Price of a shipping method for this cart. Mirrors the backend's
  // resolveShipping: free shipping only applies to the cheapest (first) method.
  const getShippingPrice = useCallback(
    (method: ShippingMethod): number => {
      const cheapestMethod = [...shippingMethods].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0];
      const qualifiesForFreeShipping =
        freeShippingEnabled &&
        Number(freeShippingThreshold) > 0 &&
        totalSalePrice >= Number(freeShippingThreshold);

      return qualifiesForFreeShipping && method._id === cheapestMethod?._id
        ? 0
        : Number(method.price) || 0;
    },
    [shippingMethods, freeShippingEnabled, freeShippingThreshold, totalSalePrice]
  );

  const shippingCost = selectedShippingMethod ? getShippingPrice(selectedShippingMethod) : 0;

  // What the customer pays: products after discount, plus delivery.
  const payableTotal = Math.round((discountedPrice + shippingCost) * 100) / 100;

  // Handle shipping method selection
  const handleShippingMethodChange = useCallback((method: ShippingMethod) => {
    setSelectedShippingMethod(method);
  }, []);

  // Shipping rates for the wallet (Apple Pay / Google Pay). Without these
  // Google Pay errors out with OR_BIBED_06 before Stripe's onConfirm fires.
  // The wallet preselects the first rate, so the customer's choice goes first.
  const expressShippingRates = useMemo(
    () => [...shippingMethods]
      .sort((a, b) =>
        Number(b._id === selectedShippingMethod?._id) - Number(a._id === selectedShippingMethod?._id)
      )
      .map((m) => ({
        id: m._id,
        displayName: m.name,
        amount: Math.round(getShippingPrice(m) * 100),
        deliveryEstimate: m.estimatedDays || undefined,
      })),
    [shippingMethods, selectedShippingMethod, getShippingPrice]
  );

  // Bumped whenever the PaymentIntent amount changes on the server, so the
  // Stripe elements can reload it.
  const [paymentAmountVersion, setPaymentAmountVersion] = useState<number>(0);
  const lastAmountSyncRef = useRef<{ key: string; finalTotal: number } | null>(null);
  const amountSyncQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  // Set the PaymentIntent amount to cart - coupon + delivery and return the
  // total Stripe will charge. Calls run one at a time, so a slow older request
  // can never overwrite a newer amount.
  const syncPaymentAmount = useCallback(
    (method: ShippingMethod | null, { force = false } = {}): Promise<number> => {
      const run = async (): Promise<number> => {
        const storedPaymentIntentId = localStorage.getItem('paymentIntentId');
        if (!storedPaymentIntentId) {
          throw new Error('Payment session missing. Please refresh the page and try again.');
        }

        const cartData = JSON.parse(localStorage.getItem('cart') || '[]');
        const storedCoupon = JSON.parse(localStorage.getItem('appliedcoupon') || 'null');
        const key = JSON.stringify([
          storedPaymentIntentId,
          cartData.map((item: ProductItem) => [item._id, item.qty, item.salePrice]),
          storedCoupon?.code || null,
          method?._id || null,
        ]);
        const lastSync = lastAmountSyncRef.current;
        if (!force && lastSync?.key === key) return lastSync.finalTotal;

        const response = await api.updatePaymentIntentAmount({
          paymentIntentId: storedPaymentIntentId,
          // The backend only accepts the email the PaymentIntent was tagged with.
          email: localStorage.getItem('paymentIntentEmail') || getPaymentIntentAccessEmail(),
          cartproducts: cartData,
          coupondata: storedCoupon,
          shippingMethod: method ? {
            name: method.name,
            price: getShippingPrice(method),
            estimatedDays: method.estimatedDays,
            methodId: method._id,
          } : null,
        });

        lastAmountSyncRef.current = { key, finalTotal: response.finalTotal };
        if (lastSync?.key !== key) setPaymentAmountVersion((version) => version + 1);
        return response.finalTotal;
      };

      const result = amountSyncQueueRef.current.then(run, run);
      amountSyncQueueRef.current = result.catch(() => undefined);
      return result;
    },
    [getPaymentIntentAccessEmail, getShippingPrice]
  );

  // Last check before taking money: Stripe must be set to charge exactly the
  // total on screen. Returns an error message, or null when it is safe to pay.
  const confirmPaymentAmount = useCallback(
    async (method: ShippingMethod | null): Promise<string | null> => {
      if (!method && (!shippingMethodsConfirmed || shippingMethods.length > 0)) {
        logCheckoutEvent({
          event: 'frontend.amount_check.no_delivery_method',
          paymentIntentId: localStorage.getItem('paymentIntentId'),
          data: { shippingMethodsConfirmed, available: shippingMethods.length },
        });
        return 'We could not load the delivery options. Please refresh the page and try again.';
      }

      const expectedTotal = discountedPrice + (method ? getShippingPrice(method) : 0);
      try {
        const finalTotal = await syncPaymentAmount(method, { force: true });
        // Allow a penny for percentage-coupon rounding.
        if (Math.abs(finalTotal - expectedTotal) < 0.015) return null;
        logCheckoutEvent({
          event: 'frontend.amount_check.mismatch',
          paymentIntentId: localStorage.getItem('paymentIntentId'),
          data: { expectedTotal, finalTotal },
        });
        return 'Your order total has changed. Please refresh the page and try again.';
      } catch (error: any) {
        logCheckoutEvent({
          event: 'frontend.amount_check.failed',
          paymentIntentId: localStorage.getItem('paymentIntentId'),
          data: { expectedTotal, message: error?.message },
        });
        return error?.message || 'We could not confirm your order total. Please try again.';
      }
    },
    [discountedPrice, getShippingPrice, syncPaymentAmount, shippingMethods, shippingMethodsConfirmed]
  );

  // When user picks a shipping rate inside the wallet UI, sync the
  // server-side PaymentIntent amount so it matches what the wallet charges.
  const handleExpressShippingRateChange = useCallback(
    async (rateId: string): Promise<{ success: boolean }> => {
      const method = shippingMethods.find((m) => m._id === rateId);
      if (!method) {
        logCheckoutEvent({
          event: 'frontend.wallet.rate_change.no_match',
          data: { rateId, availableIds: shippingMethods.map((m) => m._id) },
        });
        return { success: false };
      }

      try {
        const finalTotal = await syncPaymentAmount(method);
        setSelectedShippingMethod(method);
        logCheckoutEvent({
          event: 'frontend.wallet.rate_change.updated',
          paymentIntentId: localStorage.getItem('paymentIntentId'),
          data: { rateId, finalTotal },
        });
        return { success: true };
      } catch (error: any) {
        logCheckoutEvent({
          event: 'frontend.wallet.rate_change.threw',
          paymentIntentId: localStorage.getItem('paymentIntentId'),
          data: { rateId, message: error?.message },
        });
        return { success: false };
      }
    },
    [shippingMethods, syncPaymentAmount]
  );

  // Keep the PaymentIntent amount in step with the cart, coupon and delivery.
  // Failures are only logged here: confirmPaymentAmount re-checks before payment.
  useEffect(() => {
    if (!paymentIntentId || !shippingMethodsLoaded || products.length === 0) return;

    syncPaymentAmount(selectedShippingMethod).catch((error) => {
      console.error('Failed to update PaymentIntent amount:', error);
    });
  }, [paymentIntentId, shippingMethodsLoaded, products, appliedCoupon, selectedShippingMethod, syncPaymentAmount]);

  // Create PaymentIntent when cart data is available
  useEffect(() => {
    let isMounted = true;

    const applyStoredPaymentIntent = (): boolean => {
      const storedSecret = localStorage.getItem('clientSecret');
      const storedPaymentIntentId = localStorage.getItem('paymentIntentId');
      const createdTimestamp = localStorage.getItem('paymentIntentCreatedAt');
      const isRecentlyCreated =
        createdTimestamp && Date.now() - parseInt(createdTimestamp, 10) < 300000;

      if (
        storedSecret?.includes('_secret_') &&
        storedPaymentIntentId &&
        isRecentlyCreated
      ) {
        if (isMounted) {
          setClientSecret(storedSecret);
          setPaymentIntentId(storedPaymentIntentId);
          setIsPaymentReady(true);
        }
        return true;
      }
      return false;
    };

    const createInitialPaymentIntent = async () => {
      if (clientSecret || isPaymentReady) return;

      const sessionId =
        sessionStorage.getItem('checkoutSessionId') ||
        `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      if (!sessionStorage.getItem('checkoutSessionId')) {
        sessionStorage.setItem('checkoutSessionId', sessionId);
      }

      if (applyStoredPaymentIntent()) return;

      const creationLock = localStorage.getItem('paymentIntentCreating');
      if (creationLock) {
        const lockTime = parseInt(creationLock, 10);
        if (Date.now() - lockTime < 30000) {
          console.log('⏳ PaymentIntent creation in progress, waiting...');
          for (let attempt = 0; attempt < 6; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, 500));
            if (applyStoredPaymentIntent()) return;
          }
          console.warn('PaymentIntent lock held but no secret found — clearing and retrying');
        }
        localStorage.removeItem('paymentIntentCreating');
      }

      const existingClientSecret = localStorage.getItem('clientSecret');
      const existingPaymentIntentId = localStorage.getItem('paymentIntentId');

      if (existingClientSecret || existingPaymentIntentId) {
        console.log('🧹 Clearing stale PaymentIntent data...');
        localStorage.removeItem('clientSecret');
        localStorage.removeItem('paymentIntentId');
        localStorage.removeItem('paymentIntentEmail');
        localStorage.removeItem('paymentIntentCreatedAt');
        localStorage.removeItem('paymentIntentSessionId');
      }

      const cartData = JSON.parse(localStorage.getItem('cart') || '[]');

      if (localStorage.getItem('bookingData')) {
        console.log('Booking checkout — skipping product PaymentIntent');
        return;
      }

      if (cartData.length === 0) {
        console.log('No products in cart, skipping PaymentIntent creation');
        return;
      }

      console.log('🔒 Setting PaymentIntent creation lock...');
      localStorage.setItem('paymentIntentCreating', Date.now().toString());

      // Get stored coupon
      const storedCoupon = JSON.parse(localStorage.getItem('appliedcoupon') || 'null');

      // Get user info if available
      const userForOrder = JSON.parse(localStorage.getItem('userForOrder') || '{}');
      const userEmail = auth?.user?.email || userForOrder?.email || '';
      // 'express_checkout_user' marks an earlier wallet guest, not a real account.
      const storedUserId = userForOrder?._id === 'express_checkout_user' ? '' : userForOrder?._id;
      const userId = auth?.user?._id || storedUserId || '';
      const paymentIntentEmail = userEmail || 'pending@checkout.local';

      // Create PaymentIntent for embedded payment form
      // Mark as express checkout so backend doesn't set shipping (allows Apple Pay/Google Pay to work)
      try {
        console.log('💳 Creating initial PaymentIntent for embedded form...');
        const paymentIntentData = await api.createPaymentIntent({
          cartproducts: cartData,
          coupondata: storedCoupon,
          shippingInformation: {
            firstName: 'Pending',
            lastName: 'Customer',
            companyName: '',
            address: 'To be provided',
            apartment: '',
            country: 'United Kingdom',
            city: 'London',
            county: '',
            postalCode: 'SW1A 1AA',
            phoneNumber: '00000000000',
          },
          contactInformation: {
            email: paymentIntentEmail,
            userId: userId || 'pending'
          },
          orderNumber: '',
          isExpressCheckout: true, // Don't set shipping on PaymentIntent - allows Apple Pay/Google Pay to work
        });

        // Validate the response
        if (!paymentIntentData || !paymentIntentData.clientSecret) {
          throw new Error('Invalid payment response - missing client secret');
        }

        // Validate clientSecret format (should contain _secret_)
        if (!paymentIntentData.clientSecret.includes('_secret_')) {
          throw new Error('Invalid client secret format received');
        }

        console.log('✅ Initial PaymentIntent created:', paymentIntentData.paymentIntentId);
        console.log('💰 Amount:', paymentIntentData.amount, 'pence');

        // Store in localStorage FIRST (so other renders can pick it up)
        localStorage.setItem('clientSecret', paymentIntentData.clientSecret);
        localStorage.setItem('paymentIntentId', paymentIntentData.paymentIntentId);
        localStorage.setItem('paymentIntentEmail', paymentIntentEmail);
        localStorage.setItem('paymentIntentCreatedAt', Date.now().toString());
        localStorage.setItem('paymentIntentSessionId', sessionId);
        localStorage.removeItem('paymentIntentCreating'); // Release lock

        // Set state only if component is still mounted
        if (isMounted) {
          setClientSecret(paymentIntentData.clientSecret);
          setPaymentIntentId(paymentIntentData.paymentIntentId);
          setIsPaymentReady(true);
        }
      } catch (error: any) {
        console.error('Failed to create initial PaymentIntent:', error);
        localStorage.removeItem('paymentIntentCreating'); // Release lock on error
        if (isMounted) {
          setPaymentError(error.message || 'Failed to initialize payment. Please refresh the page.');
        }
      }
    };

    createInitialPaymentIntent();

    return () => {
      isMounted = false;
    };
  }, [products.length, clientSecret, isPaymentReady]);

  // Load cart and validate stored coupon
  useEffect(() => {
    const cartData = JSON.parse(localStorage.getItem('cart') || '[]');
    setProducts(cartData);

    // Calculate initial prices
    const total = couponService.calculateTotalSalePrice(cartData);
    setTotalSalePrice(total);

    // Validate and restore stored coupon
    if (couponService.validateStoredCoupon()) {
      const storedCoupon = couponService.getStoredCoupon();
      if (storedCoupon) {
        setAppliedCoupon(storedCoupon);
        const discounted = couponService.calculateTotalSalePrice(cartData, storedCoupon);
        setDiscountedPrice(discounted);
      } else {
        setDiscountedPrice(total);
      }
    } else {
      setDiscountedPrice(total);
    }
  }, [couponService]);

  // Update shipping information when user logs in
  useEffect(() => {
    if (auth?.user) {
      setShippingInformation({
        firstName: auth.user.firstname || '',
        lastName: auth.user.lastname || '',
        companyName: auth.user.companyname || '',
        address: auth.user.address?.address || '',
        apartment: auth.user.address?.apartment || '',
        country: auth.user.address?.country || 'United Kingdom',
        city: auth.user.address?.city || '',
        county: auth.user.address?.county || '',
        postalCode: auth.user.address?.postalCode || '',
        phoneNumber: auth.user.phoneNumber || '',
      });
      setContactInfo({
        email: auth.user.email,
        userId: auth.user._id,
      });
      setEmail(auth.user.email);
    }
  }, [auth.user]);

  // Recalculate prices when products or coupon changes
  useEffect(() => {
    const total = couponService.calculateTotalSalePrice(products);
    setTotalSalePrice(total);

    const discounted = couponService.calculateTotalSalePrice(products, appliedCoupon);
    setDiscountedPrice(discounted);
  }, [products, appliedCoupon, couponService]);

  // Handle payment success from URL
  useEffect(() => {
    const handlePaymentSuccess = async () => {
      const { isSuccess, sessionId } = paymentService.getPaymentSuccessFromURL();

      if (isSuccess && sessionId) {
        if (!paymentDetails.paymentIntentId) {
          const paymentData = await paymentService.retrievePaymentDetails(
            sessionId,
            getPaymentIntentAccessEmail()
          );
          if (paymentData) {
            dispatch(setPaymentDetails({
              paymentIntentId: paymentData.paymentIntentId,
              paymentMethodId: paymentData.paymentMethodId ?? null,
              cardDetails: paymentData.cardDetails || { cardNumber: '', expiryDate: '', cvv: '' }
            }));
            setPaymentDetailsFetched(true);
          }
        } else {
          setPaymentDetailsFetched(true);
        }
      }
    };

    handlePaymentSuccess();
  }, [paymentDetails, paymentService, dispatch, getPaymentIntentAccessEmail]);

  const handleLogin = async () => {
    setProgress(50);
    try {
      const validationErrors = ValidationService.validateLoginForm(email, password);
      if (ValidationService.hasValidationErrors(validationErrors)) {
        const cleanErrors = ValidationService.getCleanErrors();
        setErrors({
          ...cleanErrors,
          email: validationErrors.email || cleanErrors.email,
          password: validationErrors.password || cleanErrors.password
        });
        setProgress(100);
        return false;
      }

      setErrors(ValidationService.getCleanErrors());

      const response = await authService.login(email, password);
      if (response && response.user?._id) {
        dispatch(setUser({
          email: response.user.email,
          userId: response.user._id,
        }));

        setContactInfo({
          email: response.user.email,
          userId: response.user._id,
        });

        auth.login(response.user);
        setProgress(100);
        return response.user;
      }

      const failMessage = response && 'message' in response && response.message
        ? String(response.message)
        : 'Invalid email or password';
      const errorMessage = failMessage.toLowerCase();
      if (errorMessage.includes('password') || errorMessage.includes('invalid')) {
        setErrors((prev) => ({
          ...prev,
          password: failMessage,
        }));
      } else {
        setErrors((prev) => ({
          ...prev,
          email: failMessage,
        }));
      }
      toast.error(failMessage);
      setProgress(100);
      return false;
    } catch {
      toast.error('Login failed. Please try again.');
      setProgress(100);
      return false;
    }
  };

  const handleRegister = async () => {
    setProgress(50);
    try {
      const validationErrors = ValidationService.validateRegistrationForm(
        email,
        password,
        confirmPassword,
        shippingInformation
      );

      if (ValidationService.hasValidationErrors(validationErrors)) {
        setErrors(validationErrors);
        setProgress(100);
        return false;
      }

      setErrors(ValidationService.getCleanErrors());

      const response = await authService.register(email, password, confirmPassword, shippingInformation);
      if (response && response.status === 201) {
        setProgress(100);
        return true;
      } else if (response && response.message) {
        // Handle API error (e.g., "Email already exists", "Phone number already exists")
        const errorMessage = response.message.toLowerCase();
        if (errorMessage.includes('phone')) {
          setErrors(prev => ({
            ...prev,
            phoneNumber: response.message
          }));
        } else {
          setErrors(prev => ({
            ...prev,
            email: response.message
          }));
        }
        setProgress(100);
        return false;
      } else {
        setProgress(100);
        return false;
      }
    } catch (error) {
      console.error('Registration failed:', error);
      setProgress(100);
      return false;
    }
  };

  const handleCouponInputChange = (code: string) => {
    setEnteredCoupon(code);
    setCouponError('');
    setIsCouponValid(code.trim().length > 0);
  };

  const handleApplyCoupon = async () => {
    setCouponError('');

    const code = enteredCoupon.trim();
    if (!code) {
      setCouponError('Enter a coupon code');
      setIsCouponValid(false);
      return;
    }

    const cartTotal = couponService.getCartTotal();
    const validation = await couponService.validateCouponWithServer(
      code,
      cartTotal,
      auth?.user?._id
    );

    if (!validation.isValid) {
      setIsCouponValid(false);
      setCouponError(validation.error);
      return;
    }

    if (validation.coupon) {
      setIsCouponValid(true);
      setAppliedCoupon(validation.coupon);
      setCoupons([validation.coupon]);
      couponService.storeAppliedCoupon(validation.coupon);
    }
  };

  const handleShippingChange = (name: string, value: string) => {
    setShippingInformation(prev => ({
      ...prev,
      [name]: value,
    }));
    setErrors(prev => ({
      ...prev,
      [name]: '',
    }));
  };

  const handleTermsCheckboxChange = (checked: boolean) => {
    setIsChecked(checked);
    setShowWarning(false);
  };

  const removeFromCart = (productId: string) => {
    const updatedCart = products.filter(product => product._id !== productId);
    localStorage.setItem('cart', JSON.stringify(updatedCart));
    setProducts(updatedCart);
  };

  const handlePlaceOrder = async () => {
    setProgress(50);
    setIsProcessingPayment(true);
    setPaymentError('');

    try {
      // Clear previous errors
      setGeneralError('');

      // Validate terms
      const termsError = ValidationService.validateTermsAccepted(isChecked);
      if (termsError) {
        setShowWarning(true);
        setGeneralError(termsError);
        setProgress(100);
        setIsProcessingPayment(false);
        return;
      }

      // Validate cart
      const cartData = JSON.parse(localStorage.getItem('cart') || '[]');
      if (!ValidationService.validateCartData(cartData)) {
        setGeneralError('Your cart is empty');
        setProgress(100);
        setIsProcessingPayment(false);
        return;
      }

      // Validate form
      const validationErrors = ValidationService.validateShippingInformation(shippingInformation);
      if (ValidationService.hasValidationErrors(validationErrors)) {
        const cleanErrors = ValidationService.getCleanErrors();
        setErrors({
          ...cleanErrors,
          firstName: validationErrors.firstName || cleanErrors.firstName,
          lastName: validationErrors.lastName || cleanErrors.lastName,
          phoneNumber: validationErrors.phoneNumber || cleanErrors.phoneNumber,
          address: validationErrors.address || cleanErrors.address,
          postalCode: validationErrors.postalCode || cleanErrors.postalCode
        });
        setProgress(100);
        setIsProcessingPayment(false);
        return;
      }

      // Validate contact information
      const validContactInfo = orderService.validateContactInformation(
        userState,
        contactInfo,
        contactInfo
      );

      if (!validContactInfo) {
        throw new Error('Invalid contact information');
      }

      // Create order with "Failed" status first
      const orderData = {
        cart: cartData,
        shippingInformation,
        contactInformation: validContactInfo,
        coupon: appliedCoupon,
        orderNumber: orderService.getStoredOrderNumber(),
        status: 'Failed',
        shippingMethod: selectedShippingMethod ? {
          name: selectedShippingMethod.name,
          price: shippingCost,
          estimatedDays: selectedShippingMethod.estimatedDays,
          methodId: selectedShippingMethod._id,
        } : null,
      };

      const orderResponse = await orderService.createOrder(orderData);
      console.log('📦 Order created response:', orderResponse);

      if (orderResponse) {
        console.log('✅ Order response received. Order number:', orderResponse.orderNumber);

        // Validate order number exists
        if (!orderResponse.orderNumber) {
          console.error('❌ Order number is missing from response!', orderResponse);
          setGeneralError('Order created but order number is missing. Please contact support.');
          setProgress(100);
          setIsProcessingPayment(false);
          return;
        }

        // Store order number
        const orderNum = orderResponse.orderNumber;
        setCurrentOrderNumber(orderNum);
        orderService.storeOrderNumber(orderNum);
        console.log('💾 Order number stored:', orderNum);

        // Store shipping information for retrieval after payment
        localStorage.setItem('shippingInformation', JSON.stringify(shippingInformation));
        localStorage.setItem('cart-old', JSON.stringify(cartData));

        // Store user for order
        orderService.storeUserForOrder({
          email: validContactInfo.email,
          _id: validContactInfo.userId,
        });

        // NOTE: In embedded payment flow, PaymentIntent was already created on page load
        // Do NOT create a new PaymentIntent here as it would invalidate the Elements clientSecret
        // The payment form is already visible and ready to use
        console.log('✅ Order created. Using existing PaymentIntent for embedded checkout.');

        setProgress(100);
        setIsProcessingPayment(false);
      } else {
        setGeneralError('Failed to create order. Please try again.');
        setProgress(100);
        setIsProcessingPayment(false);
      }
    } catch (error: any) {
      console.error('Order creation failed:', error);
      setGeneralError(error.message || 'Failed to create order. Please try again.');
      setProgress(100);
      setIsProcessingPayment(false);
    }
  };

  // Handle successful payment from embedded form — update order to Pending (webhook may not run locally)
  const handlePaymentSuccess = useCallback(async (paymentIntentResult: any) => {
    setProgress(50);
    setIsProcessingPayment(true);

    try {
      const orderNum = currentOrderNumber || orderService.getStoredOrderNumber();

      // Get cart data for thank-you page
      const cartData = JSON.parse(localStorage.getItem('cart') || '[]');
      const appliedCouponData = JSON.parse(localStorage.getItem('appliedcoupon') || 'null');
      const shippingInfo = JSON.parse(localStorage.getItem('shippingInformation') || 'null');

      console.log('💳 Payment successful! Order:', orderNum);

      // Get contact information
      const userForOrder = JSON.parse(localStorage.getItem('userForOrder') || '{}');
      const contactInformation: { email?: string; userId?: string } = {};

      if (userForOrder && userForOrder.email && userForOrder._id) {
        contactInformation.email = userForOrder.email;
        contactInformation.userId = userForOrder._id;
      } else if (auth.user) {
        contactInformation.email = auth.user.email;
        contactInformation.userId = auth.user._id;
      }

      const paymentIntent = paymentIntentResult?.paymentIntent;
      const paymentDetailsPayload = {
        paymentIntentId:
          paymentIntent?.id ||
          paymentIntentId ||
          localStorage.getItem('paymentIntentId') ||
          '',
        paymentMethodId:
          typeof paymentIntent?.payment_method === 'string'
            ? paymentIntent.payment_method
            : paymentIntent?.payment_method?.id || null,
        cardDetails: paymentIntent?.charges?.data?.[0]?.payment_method_details?.card || {},
        amount: paymentIntent?.amount ? paymentIntent.amount / 100 : undefined,
        currency: paymentIntent?.currency,
        status: paymentIntent?.status || 'succeeded',
        paidAt: new Date(),
      };

      const shippingInfoForOrder = shippingInfo || shippingInformation;

      if (orderNum && cartData.length > 0 && shippingInfoForOrder && contactInformation.email) {
        try {
          await api.updateOrderAfterPayment({
            cart: cartData,
            shippingInformation: shippingInfoForOrder,
            contactInformation,
            coupon: appliedCouponData,
            paymentDetails: paymentDetailsPayload,
            orderNumber: orderNum,
            status: 'Pending',
            // Without this the backend prices the order with £0 shipping and
            // rejects the payment as an amount mismatch whenever shipping was paid.
            shippingMethod: selectedShippingMethod ? {
              name: selectedShippingMethod.name,
              price: shippingCost,
              estimatedDays: selectedShippingMethod.estimatedDays,
              methodId: selectedShippingMethod._id,
            } : null,
          });
          console.log('✅ Order updated to Pending');
        } catch (updateError: any) {
          const message =
            updateError?.response?.data?.message ||
            updateError?.message ||
            '';
          if (!String(message).toLowerCase().includes('already pending')) {
            console.error('❌ Failed to update order to Pending:', updateError);
          }
        }
      } else {
        console.warn('⚠️ Skipped order Pending update — missing order data', {
          orderNum,
          hasCart: cartData.length > 0,
          hasShipping: !!shippingInfoForOrder,
          hasEmail: !!contactInformation.email,
        });
      }

      // Calculate total order value for analytics
      let totalOrderValue = cartData
        .reduce((sum: number, item: any) => {
          return sum + parseFloat((item.salePrice * item.qty).toFixed(2));
        }, 0);

      if (appliedCouponData) {
        if (appliedCouponData.discount_type === 'flat') {
          totalOrderValue -= appliedCouponData.discount;
        } else if (appliedCouponData.discount_type === 'percentage') {
          const discountAmount = (totalOrderValue * appliedCouponData.discount) / 100;
          totalOrderValue -= appliedCouponData.upto
            ? Math.min(discountAmount, appliedCouponData.upto)
            : discountAmount;
        }
      }
      totalOrderValue = Math.max(0, totalOrderValue);

      // Store order data for thank-you page
      const orderForThankYou = {
        totalOrderValue,
        orderNumber: orderNum || '',
        cart: cartData.map((item: any) => ({
          productName: item.productName || item.name,
          productId: item.productId || item._id,
          qty: item.qty,
          salePrice: item.salePrice,
        })),
        customerEmail: contactInformation.email || '',
        customerPhone: shippingInfo?.phoneNumber || '',
        customerName: shippingInfo
          ? `${shippingInfo.firstName || ''} ${shippingInfo.lastName || ''}`.trim()
          : '',
      };
      localStorage.setItem('lastOrder', JSON.stringify(orderForThankYou));

      // Clean up localStorage
      localStorage.removeItem('clientSecret');
      localStorage.removeItem('cart');
      localStorage.removeItem('appliedcoupon');
      localStorage.removeItem('paymentIntentId');
      localStorage.removeItem('paymentIntentEmail');
      localStorage.removeItem('paymentIntentCreatedAt');
      localStorage.removeItem('paymentIntentCreating');
      localStorage.removeItem('cart-old');
      localStorage.removeItem('createdOrderNumber');
      localStorage.removeItem('shippingInformation');
      localStorage.removeItem('userForOrder');

      setProgress(100);

      // Navigate to thank-you page
      router.push('/checkout/thank-you');

    } catch (error: any) {
      console.error('❌ Error in payment success handler:', error);
      // Clean up and redirect anyway
      localStorage.removeItem('clientSecret');
      localStorage.removeItem('cart');
      localStorage.removeItem('paymentIntentId');
      localStorage.removeItem('paymentIntentEmail');
      localStorage.removeItem('paymentIntentCreatedAt');
      localStorage.removeItem('paymentIntentCreating');
      router.push('/checkout/thank-you');
    }
  }, [currentOrderNumber, auth.user, router, orderService, paymentIntentId, setCurrentOrderNumber, selectedShippingMethod, shippingCost, shippingInformation]);

  // Unlock the pay button after a declined or failed payment
  const handlePaymentFailed = useCallback(() => setIsProcessingPayment(false), []);

  // Reset payment state (e.g., if user wants to go back and modify order)
  const resetPaymentState = useCallback(() => {
    setIsPaymentReady(false);
    setPaymentIntentId(null);
    setClientSecret('');
    setPaymentError('');
    setCurrentOrderNumber(null);
    paymentService.clearPaymentData();
  }, [paymentService]);

  // Validate and create order before payment (called by PaymentForm)
  const validateAndCreateOrder = useCallback(async (): Promise<{ success: boolean; error?: string }> => {
    setProgress(50);
    setIsProcessingPayment(true);
    setPaymentError('');
    setGeneralError('');

    try {
      // Validate terms
      const termsError = ValidationService.validateTermsAccepted(isChecked);
      if (termsError) {
        setShowWarning(true);
        setProgress(100);
        setIsProcessingPayment(false);
        return { success: false, error: termsError };
      }

      // Validate cart
      const cartData = JSON.parse(localStorage.getItem('cart') || '[]');
      if (!ValidationService.validateCartData(cartData)) {
        setProgress(100);
        setIsProcessingPayment(false);
        return { success: false, error: 'Your cart is empty' };
      }

      // Validate shipping form
      const validationErrors = ValidationService.validateShippingInformation(shippingInformation);
      if (ValidationService.hasValidationErrors(validationErrors)) {
        const cleanErrors = ValidationService.getCleanErrors();
        setErrors({
          ...cleanErrors,
          firstName: validationErrors.firstName || cleanErrors.firstName,
          lastName: validationErrors.lastName || cleanErrors.lastName,
          phoneNumber: validationErrors.phoneNumber || cleanErrors.phoneNumber,
          address: validationErrors.address || cleanErrors.address,
          city: validationErrors.city || cleanErrors.city,
          postalCode: validationErrors.postalCode || cleanErrors.postalCode,
          email: validationErrors.email || cleanErrors.email,
          password: validationErrors.password || cleanErrors.password,
          confirmPassword: validationErrors.confirmPassword || cleanErrors.confirmPassword,
        });
        const firstError =
          Object.values(validationErrors).find((error) => error !== '') ||
          'Please fill in all required shipping fields';
        setProgress(100);
        setIsProcessingPayment(false);
        return { success: false, error: firstError };
      }

      // Check if user is logged in, if not - register them first
      let validContactInfo = orderService.validateContactInformation(
        userState,
        contactInfo,
        contactInfo
      );

      if (!validContactInfo) {
        // User is not logged in - try to register them
        console.log('👤 User not logged in. Attempting registration...');

        const registrationErrors = ValidationService.validateRegistrationForm(
          email,
          password,
          confirmPassword,
          shippingInformation
        );

        if (ValidationService.hasValidationErrors(registrationErrors)) {
          setErrors({
            ...ValidationService.getCleanErrors(),
            ...registrationErrors,
          });
          const firstError =
            Object.values(registrationErrors).find((error) => error !== '') ||
            'Please fill in all required fields';
          setProgress(100);
          setIsProcessingPayment(false);
          return { success: false, error: firstError };
        }

        try {
          // Register the user (or log in if the account already exists)
          const registerResponse = await authService.register(email, password, confirmPassword, shippingInformation);

          if (registerResponse && registerResponse.status === 201 && registerResponse.user) {
            console.log('✅ User registered successfully:', registerResponse.user.email);

            // Store user for order
            orderService.storeUserForOrder({
              email: registerResponse.user.email,
              _id: registerResponse.user._id,
            });

            // Update contact info with new user
            validContactInfo = {
              email: registerResponse.user.email,
              userId: registerResponse.user._id,
            };

            // Update Redux state
            dispatch(setUser({
              email: registerResponse.user.email,
              userId: registerResponse.user._id,
            }));

          } else {
            // Email/phone already registered → try login with the same credentials
            console.log('👤 Registration rejected. Trying login with provided credentials...');
            const loginResponse = await authService.login(email, password);
            const loggedInUser =
              loginResponse && typeof loginResponse === 'object' && loginResponse.user?._id
                ? loginResponse.user
                : null;

            if (loggedInUser) {
              console.log('✅ Existing user logged in:', loggedInUser.email);

              orderService.storeUserForOrder({
                email: loggedInUser.email,
                _id: loggedInUser._id,
              });

              validContactInfo = {
                email: loggedInUser.email,
                userId: loggedInUser._id,
              };

              dispatch(setUser({
                email: loggedInUser.email,
                userId: loggedInUser._id,
              }));

              auth.login(loggedInUser);
            } else {
              const errorMessage =
                (loginResponse && 'message' in loginResponse && loginResponse.message) ||
                (registerResponse && registerResponse.message) ||
                'Unable to complete registration. Please log in with your existing account, or use a different email.';
              setProgress(100);
              setIsProcessingPayment(false);
              setErrors((prev) => ({
                ...prev,
                email: errorMessage,
              }));
              return { success: false, error: errorMessage };
            }
          }
        } catch (regError: any) {
          console.error('Registration error:', regError);
          setProgress(100);
          setIsProcessingPayment(false);
          return { success: false, error: regError.message || 'Registration failed. Please try again.' };
        }
      }

      if (!validContactInfo) {
        setProgress(100);
        setIsProcessingPayment(false);
        return { success: false, error: 'Invalid contact information. Please log in or register.' };
      }

      const amountError = await confirmPaymentAmount(selectedShippingMethod);
      if (amountError) {
        setProgress(100);
        setIsProcessingPayment(false);
        return { success: false, error: amountError };
      }

      // Create order with "Failed" status
      const orderData = {
        cart: cartData,
        shippingInformation,
        contactInformation: validContactInfo,
        coupon: appliedCoupon,
        orderNumber: orderService.getStoredOrderNumber(),
        status: 'Failed',
        shippingMethod: selectedShippingMethod ? {
          name: selectedShippingMethod.name,
          price: shippingCost,
          estimatedDays: selectedShippingMethod.estimatedDays,
          methodId: selectedShippingMethod._id,
        } : null,
      };

      const orderResponse = await orderService.createOrder(orderData);
      console.log('📦 Order created response:', orderResponse);

      if (!orderResponse || !orderResponse.orderNumber) {
        setProgress(100);
        setIsProcessingPayment(false);
        return { success: false, error: 'Failed to create order. Please try again.' };
      }

      // Store order number
      const orderNum = orderResponse.orderNumber;
      setCurrentOrderNumber(orderNum);
      orderService.storeOrderNumber(orderNum);
      console.log('💾 Order number stored:', orderNum);

      // Store shipping information for retrieval after payment
      localStorage.setItem('shippingInformation', JSON.stringify(shippingInformation));
      localStorage.setItem('cart-old', JSON.stringify(cartData));

      // Store user for order
      orderService.storeUserForOrder({
        email: validContactInfo.email,
        _id: validContactInfo.userId,
      });

      // Update PaymentIntent metadata with order number and full details so webhook can find the order
      const storedPaymentIntentId = localStorage.getItem('paymentIntentId');
      if (storedPaymentIntentId) {
        try {
          const customerName = `${shippingInformation.firstName} ${shippingInformation.lastName}`.trim();
          const fullAddress = [
            shippingInformation.address,
            shippingInformation.apartment,
            shippingInformation.city,
            shippingInformation.county,
            shippingInformation.postalCode,
            shippingInformation.country || 'United Kingdom'
          ].filter(Boolean).join(', ');

          await api.updatePaymentIntentMetadata({
            paymentIntentId: storedPaymentIntentId,
            orderNumber: orderNum,
            email: validContactInfo.email,
            phoneNumber: shippingInformation.phoneNumber,
            customerName: customerName,
            shippingAddress: fullAddress,
            shippingInformation: {
              firstName: shippingInformation.firstName,
              lastName: shippingInformation.lastName,
              address: shippingInformation.address,
              apartment: shippingInformation.apartment,
              city: shippingInformation.city,
              county: shippingInformation.county,
              postalCode: shippingInformation.postalCode,
              country: shippingInformation.country,
              phoneNumber: shippingInformation.phoneNumber,
            },
            shippingMethod: selectedShippingMethod ? {
              name: selectedShippingMethod.name,
              price: shippingCost,
              estimatedDays: selectedShippingMethod.estimatedDays,
              methodId: selectedShippingMethod._id,
            } : null,
          });
          localStorage.setItem('paymentIntentEmail', validContactInfo.email);
          console.log('✅ PaymentIntent metadata updated with order number and customer details');
        } catch (error) {
          console.error('⚠️ Failed to update PaymentIntent metadata:', error);
          // Continue anyway - the order is created and payment can proceed
        }
      }

      console.log('✅ Order validated and created. Proceeding with existing PaymentIntent.');

      setProgress(100);
      // Keep isProcessingPayment true while payment processes
      return { success: true };

    } catch (error: any) {
      console.error('Validation failed:', error);
      setProgress(100);
      setIsProcessingPayment(false);
      return { success: false, error: error.message || 'Validation failed. Please try again.' };
    }
  }, [isChecked, shippingInformation, contactInfo, userState, appliedCoupon, orderService, email, password, confirmPassword, authService, auth, dispatch, selectedShippingMethod, shippingCost, confirmPaymentAmount]);

  // Create order + patch PaymentIntent metadata BEFORE stripe.confirmPayment
  // for wallet payments. Without this, Stripe's payment_intent.succeeded event
  // fires with empty metadata and the backend webhook cannot match an order.
  const validateAndCreateOrderFromWallet = useCallback(
    async (expressCheckoutData: any): Promise<{ success: boolean; error?: string }> => {
      const paymentIntentId = typeof window !== 'undefined' ? localStorage.getItem('paymentIntentId') : null;
      logCheckoutEvent({
        event: 'frontend.wallet.validateAndCreate.enter',
        paymentIntentId,
        data: {
          payerEmail: expressCheckoutData?.payerEmail,
          payerName: expressCheckoutData?.payerName,
          hasShipping: !!expressCheckoutData?.shippingAddress,
          hasBilling: !!expressCheckoutData?.billingDetails,
        },
      });
      setProgress(50);
      setIsProcessingPayment(true);
      setPaymentError('');
      setGeneralError('');

      try {
        const cartData = JSON.parse(localStorage.getItem('cart') || '[]');
        logCheckoutEvent({
          event: 'frontend.wallet.cart_read',
          paymentIntentId,
          data: { items: cartData.length },
        });
        if (!ValidationService.validateCartData(cartData)) {
          logCheckoutEvent({ event: 'frontend.wallet.cart_invalid', paymentIntentId });
          setProgress(100);
          setIsProcessingPayment(false);
          return { success: false, error: 'Your cart is empty' };
        }

        const walletShipping = expressCheckoutData?.shippingAddress || {};
        const walletBilling = expressCheckoutData?.billingDetails || {};
        const walletBillingAddress = walletBilling?.address || {};
        const payerName = expressCheckoutData?.payerName || walletBilling?.name || walletShipping?.name || '';
        const payerEmail = expressCheckoutData?.payerEmail || walletBilling?.email || '';
        const payerPhone = expressCheckoutData?.payerPhone || walletBilling?.phone || walletShipping?.phone || '';

        if (!payerEmail) {
          logCheckoutEvent({ event: 'frontend.wallet.no_payer_email', paymentIntentId });
          setProgress(100);
          setIsProcessingPayment(false);
          return { success: false, error: 'Your wallet did not provide an email. Please try a different payment method.' };
        }

        const nameParts = payerName.split(' ');
        const firstName = nameParts[0] || '';
        const lastName = nameParts.slice(1).join(' ') || '';

        const shippingInfoFromWallet = {
          firstName,
          lastName,
          companyName: '',
          address: walletShipping.line1 || walletShipping.address?.line1 || walletBillingAddress.line1 || '',
          apartment: walletShipping.line2 || walletShipping.address?.line2 || walletBillingAddress.line2 || '',
          country: walletShipping.country || walletShipping.address?.country || walletBillingAddress.country || 'United Kingdom',
          city: walletShipping.city || walletShipping.address?.city || walletBillingAddress.city || '',
          county: walletShipping.state || walletShipping.address?.state || walletBillingAddress.state || '',
          postalCode: walletShipping.postal_code || walletShipping.address?.postal_code || walletBillingAddress.postal_code || '',
          phoneNumber: payerPhone,
        };

        localStorage.setItem('shippingInformation', JSON.stringify(shippingInfoFromWallet));
        localStorage.setItem('cart-old', JSON.stringify(cartData));

        orderService.storeUserForOrder({
          email: payerEmail,
          _id: 'express_checkout_user',
        });

        // Prefer wallet-picked rate; fall back to hook's selected method.
        const walletRate = expressCheckoutData?.shippingRate;
        const matchedWalletMethod = walletRate?.id
          ? shippingMethods.find((m) => m._id === walletRate.id)
          : null;
        const shippingMethodForOrder = matchedWalletMethod
          ? {
              name: matchedWalletMethod.name,
              price: typeof walletRate?.amount === 'number' ? walletRate.amount / 100 : matchedWalletMethod.price,
              estimatedDays: matchedWalletMethod.estimatedDays,
              methodId: matchedWalletMethod._id,
            }
          : selectedShippingMethod
            ? {
                name: selectedShippingMethod.name,
                price: shippingCost,
                estimatedDays: selectedShippingMethod.estimatedDays,
                methodId: selectedShippingMethod._id,
              }
            : null;

        const amountError = await confirmPaymentAmount(matchedWalletMethod || selectedShippingMethod);
        if (amountError) {
          setProgress(100);
          setIsProcessingPayment(false);
          return { success: false, error: amountError };
        }

        const orderResponse = await orderService.createOrder({
          cart: cartData,
          shippingInformation: shippingInfoFromWallet,
          contactInformation: { email: payerEmail, userId: 'express_checkout' },
          coupon: appliedCoupon,
          orderNumber: orderService.getStoredOrderNumber(),
          status: 'Failed',
          shippingMethod: shippingMethodForOrder,
        });

        if (!orderResponse || !orderResponse.orderNumber) {
          logCheckoutEvent({
            event: 'frontend.wallet.order_create_failed',
            paymentIntentId,
            data: { response: orderResponse },
          });
          setProgress(100);
          setIsProcessingPayment(false);
          return { success: false, error: 'Failed to create order. Please try again.' };
        }

        const orderNum = orderResponse.orderNumber;
        setCurrentOrderNumber(orderNum);
        orderService.storeOrderNumber(orderNum);

        logCheckoutEvent({
          event: 'frontend.wallet.order_created',
          paymentIntentId,
          orderNumber: orderNum,
        });

        const storedPaymentIntentId = localStorage.getItem('paymentIntentId');
        if (!storedPaymentIntentId) {
          logCheckoutEvent({
            event: 'frontend.wallet.no_payment_intent_id',
            orderNumber: orderNum,
          });
          setProgress(100);
          setIsProcessingPayment(false);
          return { success: false, error: 'Payment session missing. Please refresh and try again.' };
        }

        const fullAddress = [
          shippingInfoFromWallet.address,
          shippingInfoFromWallet.apartment,
          shippingInfoFromWallet.city,
          shippingInfoFromWallet.county,
          shippingInfoFromWallet.postalCode,
          shippingInfoFromWallet.country,
        ].filter(Boolean).join(', ');

        try {
          logCheckoutEvent({
            event: 'frontend.wallet.metadata_patch.calling',
            paymentIntentId: storedPaymentIntentId,
            orderNumber: orderNum,
          });
          await api.updatePaymentIntentMetadata({
            paymentIntentId: storedPaymentIntentId,
            orderNumber: orderNum,
            email: payerEmail,
            phoneNumber: payerPhone,
            customerName: payerName,
            shippingAddress: fullAddress,
            shippingInformation: {
              firstName: shippingInfoFromWallet.firstName,
              lastName: shippingInfoFromWallet.lastName,
              address: shippingInfoFromWallet.address,
              apartment: shippingInfoFromWallet.apartment,
              city: shippingInfoFromWallet.city,
              county: shippingInfoFromWallet.county,
              postalCode: shippingInfoFromWallet.postalCode,
              country: shippingInfoFromWallet.country,
              phoneNumber: shippingInfoFromWallet.phoneNumber,
            },
            shippingMethod: shippingMethodForOrder,
          });
          localStorage.setItem('paymentIntentEmail', payerEmail);
          logCheckoutEvent({
            event: 'frontend.wallet.metadata_patch.success',
            paymentIntentId: storedPaymentIntentId,
            orderNumber: orderNum,
          });
        } catch (metadataError: any) {
          // Metadata patch MUST succeed — otherwise webhook fires without
          // orderNumber and the order can never be marked Pending. Abort.
          logCheckoutEvent({
            event: 'frontend.wallet.metadata_patch.failed',
            paymentIntentId: storedPaymentIntentId,
            orderNumber: orderNum,
            data: { message: metadataError?.message },
          });
          setProgress(100);
          setIsProcessingPayment(false);
          return { success: false, error: 'Failed to prepare payment. Please try again.' };
        }

        logCheckoutEvent({
          event: 'frontend.wallet.validateAndCreate.success',
          paymentIntentId: storedPaymentIntentId,
          orderNumber: orderNum,
        });
        setProgress(100);
        return { success: true };

      } catch (error: any) {
        logCheckoutEvent({
          event: 'frontend.wallet.validateAndCreate.threw',
          paymentIntentId,
          data: { message: error?.message },
        });
        setProgress(100);
        setIsProcessingPayment(false);
        return { success: false, error: error.message || 'Failed to prepare order. Please try again.' };
      }
    },
    [appliedCoupon, orderService, selectedShippingMethod, shippingCost, shippingMethods, confirmPaymentAmount]
  );

  const handleRegisterAndPlaceOrder = async () => {
    try {
      const registerSuccess = await handleRegister();
      if (registerSuccess) {
        const loginSuccess = await handleLogin();
        if (loginSuccess) {
          orderService.storeUserForOrder({
            email: loginSuccess.email,
            _id: loginSuccess._id,
          });

          setContactInfo({
            email: loginSuccess.email,
            userId: loginSuccess._id,
          });

          auth.login(loginSuccess);

          // Delay to ensure state updates
          setTimeout(async () => {
            try {
              await handlePlaceOrder();
            } catch (error) {
              console.error('Error in delayed handlePlaceOrder:', error);
              setGeneralError('Error placing order. Please try again.');
            }
          }, 500);
        }
      }
    } catch (error) {
      console.error('Error during registration and order confirmation:', error);
      setGeneralError('Error during registration and order confirmation. Please try again.');
    }
  };

  return {
    // State
    progress,
    products,
    errors,
    shippingInformation,
    contactInfo,
    coupons,
    appliedCoupon,
    enteredCoupon,
    isCouponValid,
    couponError,
    totalSalePrice,
    discountedPrice,
    stripePromise,
    clientSecret,
    paymentDetailsFetched,
    email,
    password,
    confirmPassword,
    isChecked,
    showWarning,
    generalError,

    // Shipping state
    shippingMethods,
    selectedShippingMethod,
    shippingCost,
    payableTotal,
    paymentAmountVersion,
    freeShippingThreshold,
    freeShippingEnabled,

    // Embedded payment state
    isPaymentReady,
    paymentIntentId,
    isProcessingPayment,
    paymentError,
    currentOrderNumber,

    // Setters
    setProgress,
    setEmail,
    setPassword,
    setConfirmPassword,
    setShippingInformation,

    // Handlers
    handleLogin,
    handleRegister,
    handleCouponInputChange,
    handleApplyCoupon,
    handleShippingChange,
    handleTermsCheckboxChange,
    handleShippingMethodChange,
    removeFromCart,
    handlePlaceOrder,
    handleRegisterAndPlaceOrder,

    // Embedded payment handlers
    handlePaymentSuccess,
    handlePaymentFailed,
    resetPaymentState,
    validateAndCreateOrder,
    validateAndCreateOrderFromWallet,
    handleExpressShippingRateChange,
    expressShippingRates,
  };
};