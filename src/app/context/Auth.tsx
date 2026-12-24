"use client";
import { createContext, useContext, useEffect, ReactNode } from "react";
import { useDispatch, useSelector } from "react-redux";
import { login, logout, setIp } from "@/app/lib/features/auth/authSlice";
import { RootState } from "@/app/lib/store"; // Path to your store
import { User } from "../../../types";

interface AuthContextType {
  user: User | null;
  ip: string;
  login: (user: User) => void;
  /** Forgets the customer in this browser tab's store only. */
  logout: () => void;
  /** Ends the session on the server too. Rejects, still signed in, if that fails. */
  signOut: () => Promise<void>;
}

// Create context with a default value
const AuthContext = createContext<AuthContextType | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const dispatch = useDispatch();
  const user = useSelector(
    (state: RootState) => state.auth.user
  ) as User | null; // Typed selector with assertion
  const ip = useSelector((state: RootState) => state.auth.ip); // Typed selector

  // Set the initial IP address (customize based on your needs)
  useEffect(() => {
    dispatch(setIp(`${process.env.NEXT_PUBLIC_API_URL}/`));
  }, [dispatch]);

  const loginHandler = (user: User) => {
    dispatch(login(user));
  };

  const logoutHandler = () => {
    dispatch(logout());
  };

  const signOutHandler = async () => {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/logout`, {
      method: "POST",
      credentials: "include",
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    if (!res.ok || !data?.success) throw new Error("Sign out failed");
    dispatch(logout());
  };

  return (
    <AuthContext.Provider
      value={{ user, ip, login: loginHandler, logout: logoutHandler, signOut: signOutHandler }}
    >
      {children}
    </AuthContext.Provider>
  );
};
// Custom hook to use Auth context
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
