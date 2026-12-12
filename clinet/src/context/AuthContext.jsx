import { createContext, useCallback, useEffect, useState } from 'react';
import { authService } from '../services/authService';
import api, { setAuthToken } from '../services/api';
import { calculateAge } from '../utils/formatDate';
import Modal from '../components/common/Modal';
import Button from '../components/common/Button';

export const AuthContext = createContext(null);

const ONE_HOUR_MS = 60 * 60 * 1000;

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const cached = localStorage.getItem('synq_user');
    return cached ? JSON.parse(cached) : null;
  });
  const [loading, setLoading] = useState(true);
  const [showBreakReminder, setShowBreakReminder] = useState(false);
  const [hoursSpent, setHoursSpent] = useState(1);

  const clearLocalSession = useCallback(() => {
    setUser((prev) => {
      if (prev?._id) {
        localStorage.removeItem(`synq_session_start_${prev._id}`);
      }
      return null;
    });
    localStorage.removeItem('synq_token');
    localStorage.removeItem('token');
    localStorage.removeItem('synq_user');
    // Remove the saved Bearer token used by api.js and socket.js
    setAuthToken(null);
  }, []);

  // Verify session and load fresh user profile on initial mount
  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        const res = await authService.getCurrentUser();
        if (isMounted && res.success && res.data?.user) {
          if (res.data?.token) {
            setAuthToken(res.data.token);
          }
          setUser(res.data.user);
          localStorage.setItem('synq_user', JSON.stringify(res.data.user));
        }
      } catch (error) {
        // Keep cached user when offline; clear session only on explicit 401 unauthorized
        if (isMounted && error.response?.status === 401) {
          clearLocalSession();
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    initAuth();

    return () => {
      isMounted = false;
    };
  }, [clearLocalSession]);

  // Under-18 continuous usage reminder
  useEffect(() => {
    if (!user?.dateOfBirth) return;

    const age = calculateAge(user.dateOfBirth);
    if (age >= 18) return;

    const storageKey = `synq_session_start_${user._id}`;
    let sessionStart = Number(localStorage.getItem(storageKey));

    if (!sessionStart || Number.isNaN(sessionStart)) {
      sessionStart = Date.now();
      localStorage.setItem(storageKey, String(sessionStart));
    }

    let lastNotifiedHour = Math.floor((Date.now() - sessionStart) / ONE_HOUR_MS);

    const interval = setInterval(() => {
      const elapsedMs = Date.now() - sessionStart;
      const completedHours = Math.floor(elapsedMs / ONE_HOUR_MS);

      if (completedHours >= 1 && completedHours > lastNotifiedHour) {
        lastNotifiedHour = completedHours;
        setHoursSpent(completedHours);
        setShowBreakReminder(true);
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [user]);

  const login = async (credentials) => {
    const res = await authService.login(credentials);
    if (res.success && res.data?.user) {
      const token = res.data?.token || res.token;
      if (token) {
        setAuthToken(token);
      }
      localStorage.setItem('synq_user', JSON.stringify(res.data.user));
      setUser(res.data.user);
    }
    return res;
  };

  const register = async (payload) => {
    const res = await authService.register(payload);
    if (res.success && res.data?.user) {
      const token = res.data?.token || res.token;
      if (token) {
        setAuthToken(token);
      }
      localStorage.setItem('synq_user', JSON.stringify(res.data.user));
      setUser(res.data.user);
    }
    return res;
  };

  const updateUserState = (updatedFields) => {
    setUser((prev) => {
      const merged = { ...prev, ...updatedFields };
      localStorage.setItem('synq_user', JSON.stringify(merged));
      return merged;
    });
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network failure during logout and clear local session state
    } finally {
      clearLocalSession();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        updateUserState,
      }}
    >
      {children}

      {/* Under-18 Hourly Screen-Time Wellness Reminder */}
      <Modal
        isOpen={showBreakReminder}
        onClose={() => setShowBreakReminder(false)}
        title="Time for a Quick Rest"
      >
        <p style={{ color: 'var(--text-secondary)', marginBottom: '18px', fontSize: '0.94rem' }}>
          You have been using Synq continuously for <strong>{hoursSpent} hour{hoursSpent > 1 ? 's' : ''}</strong>. Taking a short break helps your eyes and mind stay fresh!
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="primary" onClick={() => setShowBreakReminder(false)}>
            Got it, thanks
          </Button>
        </div>
      </Modal>
    </AuthContext.Provider>
  );
};
