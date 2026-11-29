import axios from 'axios';
import { env } from '../../config/env.js';
import { storage } from '../utils/localStorage.js';
import { store } from '../../app/store.js';
import { logout, setCredentials } from '../../features/auth/store/authSlice.js';
import { clearTeamCache } from '../../features/team/hooks/useTeam.js';
import { clearNotificationsCache } from '../../features/notifications/hooks/useNotifications.js';
import { clearTasksCache } from '../../features/tasks/hooks/useTasks.js';
import { clearProjectsCache } from '../../features/projects/hooks/useProjects.js';
import { clearAdminCache } from '../../features/admin/hooks/useAdminData.js';

const axiosInstance = axios.create({
  baseURL: env.API_BASE_URL,
  withCredentials: true,
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

const handleSessionTermination = () => {
  storage.remove('auth_token');
  storage.remove('auth_user');
  storage.remove('auth_refresh_token');
  storage.remove('agentrazira');
  storage.remove('user_settings_notifications');
  if (axiosInstance.defaults?.headers?.common) {
    delete axiosInstance.defaults.headers.common['Authorization'];
    delete axiosInstance.defaults.headers.common['authorization'];
  }
  try {
    store.dispatch(logout());
    clearTeamCache();
    clearNotificationsCache();
    clearTasksCache();
    clearProjectsCache();
    clearAdminCache();
  } catch (e) {
    console.error('Failed to dispatch logout on 401:', e);
  }
  if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
    window.location.replace('/login');
  }
};

axiosInstance.interceptors.request.use(
  (config) => {
    const token = store.getState()?.auth?.token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Ensure FormData payloads do not inherit an explicit application/json Content-Type,
    // allowing Axios and the browser to set 'multipart/form-data; boundary=...'
    if (config.data instanceof FormData) {
      if (config.headers?.delete) {
        config.headers.delete('Content-Type');
      } else if (config.headers) {
        delete config.headers['Content-Type'];
        delete config.headers['content-type'];
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

axiosInstance.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalRequest = error.config;
    const isAuthAttempt =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/google') ||
      originalRequest?.url?.includes('/auth/register') ||
      originalRequest?.url?.includes('/auth/refresh-token') ||
      originalRequest?.url?.includes('/auth/refresh');

    // Silent token refresh interceptor with queueing and session rotation
    if (
      error.response?.status === 401 &&
      !isAuthAttempt &&
      !originalRequest?._retry
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return axiosInstance(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const res = await axios.post(
          `${env.API_BASE_URL}/auth/refresh-token`,
          {},
          { withCredentials: true }
        );
        const data = res.data?.data || res.data;
        const newAccessToken = data?.accessToken || data?.token;
        if (!newAccessToken) {
          throw new Error('Missing access token in refresh response');
        }

        // Sync Redux state in-memory only (no localStorage for token/refreshToken)
        store.dispatch(
          setCredentials({
            accessToken: newAccessToken,
            user: data?.user,
          })
        );

        // Remove stale default headers
        if (axiosInstance.defaults?.headers?.common) {
          delete axiosInstance.defaults.headers.common['Authorization'];
          delete axiosInstance.defaults.headers.common['authorization'];
        }

        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        processQueue(null, newAccessToken);
        return axiosInstance(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        handleSessionTermination();
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    } else if (error.response?.status === 401 && !isAuthAttempt) {
      handleSessionTermination();
    }

    const message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'An unexpected error occurred. Please try again.';

    const customError = new Error(message);
    customError.status = error.response?.status;
    customError.data = error.response?.data;
    customError.code = error.response?.data?.code;

    return Promise.reject(customError);
  }
);

export default axiosInstance;
