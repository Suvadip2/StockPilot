import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService, getStoredAuth, setStoredAuth } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({
    loading: true,
    user: null,
    businesses: [],
    activeBusiness: null,
  });

  const hydrate = useCallback(async () => {
    const stored = getStoredAuth();
    if (!stored?.accessToken) {
      setState({ loading: false, user: null, businesses: [], activeBusiness: null });
      return;
    }
    try {
      const data = await authService.me();
      setState({
        loading: false,
        user: data.user,
        businesses: data.businesses || [],
        activeBusiness: data.activeBusiness || null,
      });
    } catch {
      setStoredAuth(null);
      setState({ loading: false, user: null, businesses: [], activeBusiness: null });
    }
  }, []);

  useEffect(() => {
    hydrate();
    const onUnauth = () => {
      setState({ loading: false, user: null, businesses: [], activeBusiness: null });
    };
    window.addEventListener('stockpilot:unauthorized', onUnauth);
    return () => window.removeEventListener('stockpilot:unauthorized', onUnauth);
  }, [hydrate]);

  const applyAuthResponse = useCallback((data) => {
    setStoredAuth({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      activeBusinessId: data.activeBusiness?.id || null,
    });
    setState({
      loading: false,
      user: data.user,
      businesses: data.businesses || [],
      activeBusiness: data.activeBusiness || null,
    });
    return data;
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await authService.login(credentials);
    return applyAuthResponse(data);
  }, [applyAuthResponse]);

  const register = useCallback(async (payload) => {
    const data = await authService.register(payload);
    return applyAuthResponse(data);
  }, [applyAuthResponse]);

  const logout = useCallback(async () => {
    const stored = getStoredAuth();
    try {
      if (stored?.refreshToken) {
        await authService.logout(stored.refreshToken);
      }
    } catch {
      // Ignore network errors on sign out
    }
    setStoredAuth(null);
    setState({ loading: false, user: null, businesses: [], activeBusiness: null });
  }, []);

  const switchBusiness = useCallback(async (businessId) => {
    const stored = getStoredAuth();
    if (!stored) return;
    setStoredAuth({ ...stored, activeBusinessId: businessId });
    await hydrate();
  }, [hydrate]);

  const hasPermission = useCallback(
    (key) => {
      if (!key) return true;
      const perms = state.activeBusiness?.permissions || [];
      return perms.includes(key);
    },
    [state.activeBusiness]
  );

  return (
    <AuthContext.Provider
      value={{
        ...state,
        login,
        register,
        logout,
        switchBusiness,
        refreshSession: hydrate,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

