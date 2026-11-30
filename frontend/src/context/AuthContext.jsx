import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, tenant: null, plan: null });

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get("/auth/me");
      setState({ loading: false, ...data });
      return data;
    } catch {
      setState({ loading: false, user: null, tenant: null, plan: null });
      return null;
    }
  }, []);

  useEffect(() => {
    // Skip /me while returning from OAuth; AuthCallback establishes the session first.
    if (window.location.hash?.includes("session_id=")) {
      setState((s) => ({ ...s, loading: false }));
      return;
    }
    refresh();
  }, [refresh]);

  const logout = async () => {
    await api.post("/auth/logout").catch(() => {});
    setState({ loading: false, user: null, tenant: null, plan: null });
  };

  const value = { ...state, setSession: (d) => setState({ loading: false, ...d }), refresh, logout, isOwner: state.user?.role === "owner" };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
