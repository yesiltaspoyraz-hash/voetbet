import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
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
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(() => {
    const stored = localStorage.getItem("auth_user");
    return stored ? JSON.parse(stored) : null;
  });
  
  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem("auth_token");
  });

  // Fetch match data (public, no auth required)
  const { data: matchData, isLoading: isLoadingMatch, refetch: refreshMatch } = useQuery({
    queryKey: ["/api/match"],
  });

  const setAuth = (user: PublicUser, newToken: string) => {
    setCurrentUser(user);
    setToken(newToken);
    localStorage.setItem("auth_user", JSON.stringify(user));
    localStorage.setItem("auth_token", newToken);
  };

  const logout = () => {
    setCurrentUser(null);
    setToken(null);
    localStorage.removeItem("auth_user");
    localStorage.removeItem("auth_token");
  };

  // Update token in queryClient default options when it changes
  useEffect(() => {
    if (token) {
      localStorage.setItem("auth_token", token);
    }
  }, [token]);

  const value: AuthContextValue = {
    currentUser,
    token,
    setAuth,
    logout,
    match: matchData?.match || null,
    markets: matchData?.markets || [],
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
