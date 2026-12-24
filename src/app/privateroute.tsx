// src/components/PrivateRoute.tsx
"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSelector } from "react-redux";
import { useAuth } from "@/app/context/Auth";
import type { RootState } from "@/app/lib/store";
 enum UserRoles {
  USER = "user",
  ADMIN = "admin",
}
interface PrivateRouteProps {
  children: React.ReactNode;
  requiredRoles?: UserRoles[];
  redirectTo?: string;
}
const PrivateRoute = ({
  children,
  requiredRoles = [],
  redirectTo = "/login",
}: PrivateRouteProps) => {
  const { user, logout } = useAuth();
  const router = useRouter();
  // The saved sign-in is restored from localStorage just after the first render.
  // Until then `user` is null even for signed-in customers, so don't redirect yet.
  const isSessionRestored = useSelector((state: RootState) =>
    Boolean(state._persist?.rehydrated)
  );

  useEffect(() => {
    if (!isSessionRestored) return;
    if (!user) {
      router.push(redirectTo);
    } else if (requiredRoles.length > 0 && !requiredRoles.includes(user.role)) {
      // Redirect based on role if the user doesn't have the required role
      switch (user.role) {
        case UserRoles.USER:
          router.push("/customer/dashboard");
          break;
        case UserRoles.ADMIN:
          router.push("/admin/dashboard");
          break;
        default:
          router.push("/login");
      }
    }
  }, [isSessionRestored, user, requiredRoles, redirectTo, router]);

  // The saved sign-in can outlive the server session, or name someone else.
  // Sign out then, so nothing is shown or sent under the wrong account.
  const userId = user?._id;
  useEffect(() => {
    if (!isSessionRestored || !userId) return;
    let cancelled = false;

    const checkSession = async () => {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/me`, {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok && res.status !== 401) return;
        const sessionUserId = res.ok ? (await res.json())?.user?._id : null;
        if (!cancelled && sessionUserId !== userId) logout();
      } catch (error) {
        // Server unreachable: keep the customer signed in.
        console.error("Session check failed:", error);
      }
    };

    checkSession();
    return () => {
      cancelled = true;
    };
    // `logout` is a new function on every render; only a new user needs a check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSessionRestored, userId]);

  // If user is not authenticated or doesn't have the required role, don't render the children
  if (
    !user ||
    (requiredRoles.length > 0 && !requiredRoles.includes(user.role))
  ) {
    return null; // You can render a loader here if desired
  }
  return <>{children}</>;
};

export default PrivateRoute;
