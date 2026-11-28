import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, getStoredToken, setStoredToken, registerUnauthorizedHandler } from '../services/api';
import { TRANSLATIONS } from '../i18n/translations';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [worker, setWorker] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState(null);
  const [uiLang, setUiLang] = useState(() => {
    const saved = localStorage.getItem('asha_awaaz_lang');
    return saved === 'en' ? 'en' : 'hi';
  });
  const [demoMode, setDemoMode] = useState(() => localStorage.getItem('asha_awaaz_demo') === 'true');

  const changeLang = useCallback((lang) => {
    const normalized = lang === 'en' ? 'en' : 'hi';
    setUiLang(normalized);
    localStorage.setItem('asha_awaaz_lang', normalized);
  }, []);

  const logout = useCallback((expiredReason = null) => {
    setStoredToken(null);
    setWorker(null);
    setDemoMode(false);
    localStorage.removeItem('asha_awaaz_demo');
    if (expiredReason) setSessionExpiredMsg(expiredReason);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler((msg) => {
      logout(msg || 'Session expired. Your local draft is preserved.');
    });
  }, [logout]);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const token = getStoredToken();
      if (!token) {
        if (active) setLoading(false);
        return;
      }
      try {
        const res = await api.me();
        if (active) setWorker(res.worker);
      } catch {
        if (active) {
          setStoredToken(null);
          setWorker(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    hydrate();
    return () => {
      active = false;
    };
  }, []);

  const login = async (phone, password, isDemo = false) => {
    const res = await api.login(phone, password);
    setStoredToken(res.token);
    setWorker(res.worker);
    setSessionExpiredMsg(null);
    setDemoMode(isDemo);
    if (isDemo) localStorage.setItem('asha_awaaz_demo', 'true');
    else localStorage.removeItem('asha_awaaz_demo');
    return res.worker;
  };

  const register = async (payload) => {
    const res = await api.register(payload);
    setStoredToken(res.token);
    setWorker(res.worker);
    setSessionExpiredMsg(null);
    setDemoMode(false);
    return res.worker;
  };

  const t = TRANSLATIONS[uiLang] || TRANSLATIONS.hi;

  return (
    <AuthContext.Provider
      value={{
        worker,
        loading,
        uiLang,
        changeLang,
        t,
        demoMode,
        sessionExpiredMsg,
        clearSessionExpiredMsg: () => setSessionExpiredMsg(null),
        login,
        register,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
