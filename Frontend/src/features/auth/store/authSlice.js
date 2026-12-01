import { createSlice } from '@reduxjs/toolkit';
import { storage } from '../../../shared/utils/localStorage.js';

const initialUser = storage.get('auth_user', null);

const initialState = {
  token: null,
  user: initialUser,
  isAuthenticated: Boolean(initialUser),
  authChecked: false,
  loading: false,
  error: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    loginStart(state) {
      state.loading = true;
      state.error = null;
    },
    loginSuccess(state, action) {
      state.loading = false;
      state.token = action.payload.token || action.payload.accessToken;
      const rawUser = action.payload.user;
      state.user = rawUser
        ? { ...rawUser, id: rawUser.id || rawUser._id }
        : null;
      state.isAuthenticated = true;
      state.authChecked = true;
      state.error = null;
      storage.set('auth_user', state.user);
    },
    loginFailure(state, action) {
      state.loading = false;
      state.error = action.payload;
    },
    registerSuccess(state, action) {
      state.loading = false;
      const resolvedToken = action.payload?.token || action.payload?.accessToken || null;
      const rawUser = action.payload?.user;
      if (resolvedToken && rawUser) {
        state.token = resolvedToken;
        state.user = { ...rawUser, id: rawUser.id || rawUser._id };
        state.isAuthenticated = true;
        state.authChecked = true;
        storage.set('auth_user', state.user);
      } else {
        state.token = null;
        state.user = null;
        state.isAuthenticated = false;
        state.authChecked = true;
      }
      state.error = null;
    },
    updateUserProfile(state, action) {
      const updated = { ...state.user, ...action.payload };
      if (updated._id && !updated.id) updated.id = updated._id;
      state.user = updated;
      storage.set('auth_user', state.user);
    },
    clearError(state) {
      state.error = null;
    },
    setCredentials(state, action) {
      const accessToken = action.payload?.token || action.payload?.accessToken;
      if (accessToken) {
        state.token = accessToken;
      }
      if (action.payload?.user) {
        const rawUser = action.payload.user;
        state.user = { ...rawUser, id: rawUser.id || rawUser._id };
        storage.set('auth_user', state.user);
      }
      state.isAuthenticated = Boolean(state.user);
      state.authChecked = true;
    },
    setAuthChecked(state) {
      state.authChecked = true;
    },
    logout(state) {
      state.token = null;
      state.user = null;
      state.isAuthenticated = false;
      state.authChecked = true;
      state.error = null;
      storage.remove('auth_user');
      storage.remove('agentrazira');
      storage.remove('user_settings_notifications');
      storage.remove('auth_token');
      storage.remove('auth_refresh_token');
    },
  },
});

export const {
  loginStart,
  loginSuccess,
  loginFailure,
  registerSuccess,
  updateUserProfile,
  clearError,
  setCredentials,
  setAuthChecked,
  logout,
} = authSlice.actions;

export default authSlice.reducer;
