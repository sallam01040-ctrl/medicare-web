import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  apiRequest,
  registerSessionExpiredHandler,
  shouldUseFirebaseBridge,
  tokenStorage,
} from '../api/client';
import { getFirebaseAuth } from '../firebase/firebaseConfig';
import { useI18n } from '../i18n/I18nContext';
import { AuthResponse, UserDto } from '../types/api';

interface AuthContextValue {
  user: UserDto | null;
  loading: boolean;
  unreadCount: number;
  photoVersion: number;
  refreshUnreadCount: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setAuthSession: (auth: AuthResponse) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [photoVersion, setPhotoVersion] = useState(0);
  const { setLang } = useI18n();

  const refreshUnreadCount = useCallback(async () => {
    const firebaseMode = shouldUseFirebaseBridge();
    if (!firebaseMode && !tokenStorage.getAccessToken()) {
      setUnreadCount(0);
      return;
    }
    if (firebaseMode && !getFirebaseAuth().currentUser) {
      setUnreadCount(0);
      return;
    }
    try {
      const data = await apiRequest<{ count: number }>('/api/v1/notifications/unread-count');
      setUnreadCount(data.count);
    } catch {
      setUnreadCount(0);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const firebaseMode = shouldUseFirebaseBridge();
    if (!firebaseMode && !tokenStorage.getAccessToken()) {
      setUser(null);
      setUnreadCount(0);
      return;
    }
    if (firebaseMode && !getFirebaseAuth().currentUser) {
      tokenStorage.clear();
      setUser(null);
      setUnreadCount(0);
      return;
    }
    try {
      const me = await apiRequest<UserDto>('/api/v1/users/me');
      setUser(me);
      setPhotoVersion((v) => v + 1);
      await refreshUnreadCount();
    } catch {
      if (!firebaseMode) {
        tokenStorage.clear();
        setUser(null);
        setUnreadCount(0);
      }
    }
  }, [refreshUnreadCount]);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      setUser(null);
      setUnreadCount(0);
    });

    if (shouldUseFirebaseBridge()) {
      let active = true;
      let unsubscribe: (() => void) | undefined;
      try {
        const auth = getFirebaseAuth();
        unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
          if (!active) return;
          if (!fbUser) {
            tokenStorage.clear();
            setUser(null);
            setUnreadCount(0);
            setLoading(false);
            return;
          }
          try {
            const token = await fbUser.getIdToken();
            tokenStorage.setTokens(token, fbUser.refreshToken);
            let me: UserDto | null = null;
            try {
              me = await apiRequest<UserDto>('/api/v1/users/me');
            } catch {
              // Brief retry in case registration is still writing users/{uid}
              await new Promise((r) => setTimeout(r, 350));
              if (active && getFirebaseAuth().currentUser?.uid === fbUser.uid) {
                me = await apiRequest<UserDto>('/api/v1/users/me');
              }
            }
            if (!active) return;
            if (me) {
              setUser(me);
              await refreshUnreadCount();
            }
          } catch {
            if (!active) return;
            tokenStorage.clear();
            setUser(null);
            setUnreadCount(0);
          } finally {
            if (active) setLoading(false);
          }
        });
      } catch {
        setLoading(false);
      }
      return () => {
        active = false;
        unsubscribe?.();
      };
    }

    (async () => {
      await refreshUser();
      setLoading(false);
    })();
  }, [refreshUser, refreshUnreadCount]);

  const setAuthSession = (auth: AuthResponse) => {
    tokenStorage.setTokens(auth.accessToken, auth.refreshToken);
    setUser(auth.user);
    setPhotoVersion((v) => v + 1);
    if (auth.user.preferredLanguage === 'ar' || auth.user.preferredLanguage === 'en') {
      setLang(auth.user.preferredLanguage);
    }
    void refreshUnreadCount();
  };

  const logout = async () => {
    const rt = tokenStorage.getRefreshToken();
    try {
      if (shouldUseFirebaseBridge() || rt) {
        await apiRequest<void>('/api/v1/auth/logout', {
          method: 'POST',
          body: rt ? { refreshToken: rt } : {},
          auth: false,
        });
      }
    } catch {
      // ignore logout transport errors
    } finally {
      tokenStorage.clear();
      setUser(null);
      setUnreadCount(0);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        unreadCount,
        photoVersion,
        refreshUnreadCount,
        refreshUser,
        setAuthSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
