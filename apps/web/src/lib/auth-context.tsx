import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiFetch, setAccessToken } from './api-client.js';

export interface UserState {
  id: string;
  name: string;
  email: string | null;
  phoneE164: string | null;
  role: 'PATIENT' | 'DOCTOR' | 'RECEPTIONIST' | 'ADMIN';
  patientProfileId?: string | null;
  doctorProfileId?: string | null;
}

interface AuthContextType {
  user: UserState | null;
  isLoading: boolean;
  mfaToken: string | null;
  login: (credential: string, password: string) => Promise<void>;
  verifyMfa: (mfaToken: string, totp: string) => Promise<void>;
  registerPatient: (data: any) => Promise<void>;
  logout: () => Promise<void>;
  clearMfa: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mfaToken, setMfaToken] = useState<string | null>(null);

  const fetchUserAndSetState = async (token: string) => {
    setAccessToken(token);
    const meRes = await apiFetch<{ user: UserState }>('/auth/me');
    setUser(meRes.user);
    setMfaToken(null);
  };

  // Restore session on mount via silent token refresh
  useEffect(() => {
    async function restoreSession() {
      try {
        const data = await apiFetch('/auth/refresh', { method: 'POST', skipAuth: true });
        if (data.accessToken) {
          await fetchUserAndSetState(data.accessToken);
        }
      } catch {
        // No active session
      } finally {
        setIsLoading(false);
      }
    }
    restoreSession();
  }, []);

  const login = async (credential: string, password: string) => {
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ credential, password }),
        skipAuth: true,
      });

      if (data.accessToken) {
        await fetchUserAndSetState(data.accessToken);
        return;
      }
    } catch (err: any) {
      if (err.code === 'MFA_REQUIRED' && err.mfaToken) {
        setMfaToken(err.mfaToken);
        return;
      }
      throw err;
    }
  };

  const verifyMfa = async (token: string, totp: string) => {
    const data = await apiFetch('/auth/mfa/verify', {
      method: 'POST',
      body: JSON.stringify({ mfaToken: token, totp }),
      skipAuth: true,
    });

    if (data.accessToken) {
      await fetchUserAndSetState(data.accessToken);
    }
  };

  const registerPatient = async (registerData: any) => {
    const data = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify(registerData),
      skipAuth: true,
    });

    if (data.accessToken) {
      await fetchUserAndSetState(data.accessToken);
    }
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    } finally {
      setAccessToken(null);
      setUser(null);
      setMfaToken(null);
    }
  };

  const clearMfa = () => setMfaToken(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        mfaToken,
        login,
        verifyMfa,
        registerPatient,
        logout,
        clearMfa,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
