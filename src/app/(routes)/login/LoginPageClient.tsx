"use client";

import React, { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import LoadingBar from "react-top-loading-bar";
import { useAuth } from "@/app/context/Auth";
import { CountdownCircleTimer } from "react-countdown-circle-timer";
import Image from "next/image";
import Link from "next/link";
import {
  getFetchLoginErrorMessage,
  isFetchLoginSuccess,
} from "@/app/utils/loginResponse";

type LoginPageClientProps = {
  logoSrc: string | null;
  logoAlt: string;
  /** False when the site header already shows the logo above the form. */
  showLogo: boolean;
};

export default function LoginPageClient({
  logoSrc,
  logoAlt,
  showLogo,
}: LoginPageClientProps) {
  const auth = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [otp, setOtp] = useState<string>("");
  const [otpRequired, setOtpRequired] = useState<boolean>(false);
  const [otpExpired, setOtpExpired] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const handleInputChange = useCallback(
    (setter: React.Dispatch<React.SetStateAction<string>>) =>
      (e: React.ChangeEvent<HTMLInputElement>) => {
        setter(e.target.value);
        setFormError("");
      },
    []
  );

  const handleLogin = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setProgress(50);

      if (!email) {
        setFormError("Enter your email address.");
        setProgress(100);
        return;
      }

      if (!password) {
        setFormError("Enter your password.");
        setProgress(100);
        return;
      }

      setSubmitting(true);
      setFormError("");
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email, password }),
        });

        const data = await res.json();

        if (isFetchLoginSuccess(res, data)) {
          toast.success(data.message);

          const user = data.user;
          auth.login(user);
          router.replace("/customer/dashboard");
        } else {
          setFormError(getFetchLoginErrorMessage(res, data));
        }
      } catch (error) {
        console.error("Login error:", error);
        setFormError("Login failed. Please try again.");
      } finally {
        setSubmitting(false);
        setProgress(100);
      }
    },
    [email, password, auth, router]
  );

  const handleOtpSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setProgress(50);

      setSubmitting(true);
      setFormError("");
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email, password, enteredOtp: otp }),
        });

        const data = await res.json();

        if (isFetchLoginSuccess(res, data)) {
          toast.success(data.message);
          const user = data.user;
          auth.login(user);
          router.replace("/customer/dashboard");
        } else {
          setFormError(getFetchLoginErrorMessage(res, data, "OTP verification failed. Please try again."));
        }
      } catch (error) {
        console.error("OTP verification error:", error);
        setFormError("OTP verification failed. Please try again.");
      } finally {
        setSubmitting(false);
        setProgress(100);
      }
    },
    [otp, email, password, auth, router]
  );

  return (
    <>
      <LoadingBar
        color="var(--primary)"
        progress={progress}
        onLoaderFinished={() => setProgress(0)}
      />
      <main className="login-page flex flex-col justify-center px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-10">
          {showLogo && (
            <Link href="/" className="mb-8 block">
              {logoSrc ? (
                <Image
                  className="mx-auto h-20 w-auto"
                  src={logoSrc}
                  alt={logoAlt}
                  width={384}
                  height={195}
                  priority
                  unoptimized={logoSrc.startsWith("http://localhost")}
                />
              ) : (
                <div className="mx-auto h-20 w-48" aria-hidden />
              )}
            </Link>
          )}
          <h1 className="text-center text-2xl font-bold leading-9 tracking-tight text-gray-900 sm:text-3xl">
            {auth.user
              ? "You're already signed in"
              : otpRequired
                ? "Enter OTP"
                : "Sign in to your account"}
          </h1>
          {!auth.user && !otpRequired && (
            <p className="mt-2 text-center text-sm text-gray-600">
              See your orders, returns and messages in one place.
            </p>
          )}
          {auth.user && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => router.push("/customer/dashboard")}
                className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-sm font-semibold text-white shadow-sm hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Go to Dashboard
              </button>
            </div>
          )}
          {formError && (
            <p
              role="alert"
              className="mt-6 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {formError}
            </p>
          )}
          <div className="mt-8">
            {otpRequired ? (
              <form className="space-y-6" onSubmit={handleOtpSubmit}>
                <div>
                  <label
                    htmlFor="otp"
                    className="block text-sm font-medium leading-6 text-gray-900"
                  >
                    OTP {otpExpired && <span className="text-red-600">(Expired)</span>}
                  </label>
                  <div className="mt-2">
                    <input
                      id="otp"
                      name="otp"
                      type="text"
                      autoComplete="one-time-code"
                      className="block w-full rounded-md border border-gray-300 px-3 py-2.5 text-base text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-primary focus:ring-1 focus:ring-primary sm:text-sm"
                      value={otp}
                      onChange={handleInputChange(setOtp)}
                      disabled={otpExpired}
                    />
                  </div>
                </div>
                <div className="flex justify-center">
                  <CountdownCircleTimer
                    isPlaying
                    duration={600}
                    colors={["#046d38", "#F7B801", "#A30000"]}
                    colorsTime={[600, 300, 0]}
                    onComplete={() => {
                      setOtpExpired(true);
                      toast.error("OTP has expired. Please request a new one.");
                      return { shouldRepeat: false };
                    }}
                  >
                    {({ remainingTime }) => {
                      const minutes = Math.floor(remainingTime / 60);
                      const seconds = remainingTime % 60;
                      return (
                        <div className="text-xl">
                          {minutes}:{seconds < 10 ? `0${seconds}` : seconds}
                        </div>
                      );
                    }}
                  </CountdownCircleTimer>
                </div>
                <div>
                  <button
                    type="submit"
                    className="flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-3 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    disabled={otpExpired || submitting}
                  >
                    Verify OTP
                  </button>
                </div>
              </form>
            ) : (
              <form className="space-y-6" onSubmit={handleLogin}>
                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium leading-6 text-gray-900"
                  >
                    Email address
                  </label>
                  <div className="mt-2">
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      className="block w-full rounded-md border border-gray-300 px-3 py-2.5 text-base text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-primary focus:ring-1 focus:ring-primary sm:text-sm"
                      value={email}
                      onChange={handleInputChange(setEmail)}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="password"
                      className="block text-sm font-medium leading-6 text-gray-900"
                    >
                      Password
                    </label>
                    <div className="text-sm">
                      <Link
                        href="/forgot-password"
                        className="font-semibold text-primary hover:underline"
                      >
                        Forgot password?
                      </Link>
                    </div>
                  </div>
                  <div className="mt-2 relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      id="password"
                      name="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={handleInputChange(setPassword)}
                      className="block w-full rounded-md border border-gray-300 py-2.5 pl-3 pr-12 text-base text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-primary focus:ring-1 focus:ring-primary sm:text-sm"
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-md text-gray-500 hover:text-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="h-5 w-5"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
                          />
                        </svg>
                      ) : (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="h-5 w-5"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88"
                          />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <button
                    type="submit"
                    className="flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-3 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    disabled={submitting}
                  >
                    {submitting ? "Signing in..." : "Sign in"}
                  </button>
                </div>
              </form>
            )}
            <p className="mt-8 border-t border-gray-200 pt-6 text-center text-sm text-gray-600">
              Don&apos;t have an account?{" "}
              <Link
                href="/register"
                className="font-semibold text-primary hover:underline"
              >
                Create one
              </Link>
            </p>
          </div>
        </div>
      </main>
    </>
  );
}
