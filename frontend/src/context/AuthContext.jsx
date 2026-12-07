import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchCurrentSession,
  loginAccount,
  logoutAccount,
  registerAccount,
} from '../services/authService';
import { onboardBusiness as onboardBusinessApi } from '../services/businessService';

export const AuthContext = createContext(null);

const EMPTY_AUTH = {
  user: null,
  businessId: null,
  role: null,
  membershipId: null,
  business: null,
};

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(EMPTY_AUTH);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const data = await fetchCurrentSession();
      setAuth({
        user: data.user ?? null,
        businessId: data.businessId ?? null,
        role: data.role ?? null,
        membershipId: data.membershipId ?? null,
        business: data.business ?? null,
      });
      return data;
    } catch {
      setAuth(EMPTY_AUTH);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const register = useCallback(async (payload) => {
    const data = await registerAccount(payload);
    setAuth({
      user: data.user,
      businessId: data.businessId ?? null,
      role: data.role ?? null,
      membershipId: data.membershipId ?? null,
      business: data.business ?? null,
    });
    return data;
  }, []);

  const login = useCallback(async (payload) => {
    const data = await loginAccount(payload);
    setAuth({
      user: data.user,
      businessId: data.businessId ?? null,
      role: data.role ?? null,
      membershipId: data.membershipId ?? null,
      business: data.business ?? null,
    });
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutAccount();
    } finally {
      setAuth(EMPTY_AUTH);
    }
  }, []);

  const onboardBusiness = useCallback(async (payload) => {
    const data = await onboardBusinessApi(payload);
    setAuth((prev) => ({
      ...prev,
      businessId: data.business.id,
      role: data.membership.role,
      membershipId: data.membership.id,
      business: data.business,
    }));
    return data;
  }, []);

  const setBusinessProfile = useCallback((updatedBusiness) => {
    setAuth((prev) => ({
      ...prev,
      business: updatedBusiness,
    }));
  }, []);

  const value = useMemo(
    () => ({
      ...auth,
      loading,
      isAuthenticated: Boolean(auth.user),
      isPlatformAdmin: Boolean(auth.user?.isPlatformAdmin),
      needsOnboarding: Boolean(
        auth.user && !auth.businessId && !auth.user?.isPlatformAdmin,
      ),
      refreshSession,
      register,
      login,
      logout,
      onboardBusiness,
      setBusinessProfile,
    }),
    [auth, loading, refreshSession, register, login, logout, onboardBusiness, setBusinessProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
