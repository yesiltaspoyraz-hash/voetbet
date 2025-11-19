import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryClient } from "./queryClient";
import type { PublicUser, Match, Market } from "@shared/schema";

interface AuthContextValue {
  currentUser: PublicUser | null;
  token: string | null;
  setAuth: (user: PublicUser, token: string) => void;
  logout: () => void;
  match: Match | null;
  markets: Market[];
  isLoadingMatch: boolean;
  refreshMatch: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem("auth_token");
  });

  const [currentUserState, setCurrentUserState] = useState<any>(() => {
    const stored = localStorage.getItem("auth_user");
    return stored ? JSON.parse(stored) : null;
  });

  // Fetch current user info
  const { data: userData, refetch: refreshUser } = useQuery({
    queryKey: ["/api/me"],
    enabled: !!token,
    // Periodically refresh user to reflect admin-approved changes like deposits
    refetchInterval: 5000,
    refetchOnWindowFocus: true,
  });

  // Fetch match data (public, no auth required)
  const { data: matchData, isLoading: isLoadingMatch, refetch: refreshMatch } = useQuery({
    queryKey: ["/api/match"],
  });

  const setAuth = (user: PublicUser, newToken: string) => {
    setToken(newToken);
    setCurrentUserState(user);
    localStorage.setItem("auth_user", JSON.stringify(user));
    localStorage.setItem("auth_token", newToken);
    refreshUser();
  };

  const logout = () => {
    setToken(null);
    setCurrentUserState(null);
    localStorage.removeItem("auth_user");
    localStorage.removeItem("auth_token");
    // Clear cached profile query so UI doesn't fallback to stale data
    queryClient.removeQueries({ queryKey: ["/api/me"], exact: true });
  };

  // Update token in queryClient default options when it changes
  useEffect(() => {
    if (token) {
      localStorage.setItem("auth_token", token);
      refreshUser();
    }
  }, [token]);

  // Sync userData from /api/me into local state when it becomes available
  useEffect(() => {
    if (userData?.user) {
      setCurrentUserState(userData.user);
      localStorage.setItem("auth_user", JSON.stringify(userData.user));
    }
  }, [userData]);

  const value: AuthContextValue = {
    currentUser: token ? (currentUserState || (userData?.user || null)) : null,
    token,
    setAuth,
    logout,
    match: (matchData as any)?.match || null,
    markets: (matchData as any)?.markets || [],
    isLoadingMatch,
    refreshMatch,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
