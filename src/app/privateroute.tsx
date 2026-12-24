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
  const { user } = useAuth();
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
