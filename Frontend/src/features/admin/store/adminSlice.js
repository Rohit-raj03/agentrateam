import { createSlice } from '@reduxjs/toolkit';
import { logout } from '../../auth/store/authSlice.js';

const INITIAL_ROLE_PERMISSIONS = {
  Admin: {
    manage_users: true,
    manage_projects: true,
    manage_tasks: true,
    manage_teams: true,
    view_analytics: true,
    manage_settings: true,
  },
  'Project Manager': {
    manage_users: false,
    manage_projects: true,
    manage_tasks: true,
    manage_teams: true,
    view_analytics: true,
    manage_settings: false,
  },
  Member: {
    manage_users: false,
    manage_projects: true,
    manage_tasks: true,
    manage_teams: false,
    view_analytics: false,
    manage_settings: false,
  },
};

const adminSlice = createSlice({
  name: 'admin',
  initialState: {
    users: [],
    adminProjects: [],
    adminTasks: [],
    stats: null,
    adminOverview: null,
    managerDashboard: null,
    orgSettings: null,
    permissions: INITIAL_ROLE_PERMISSIONS,
    activityLogs: [],
    loading: false,
    error: null,
  },
  reducers: {
    setUsers(state, action) {
      state.users = action.payload || [];
    },
    setAdminProjects(state, action) {
      state.adminProjects = Array.isArray(action.payload) ? action.payload : [];
    },
    setAdminTasks(state, action) {
      state.adminTasks = Array.isArray(action.payload) ? action.payload : [];
    },
    updateAdminTask(state, action) {
      const updated = action.payload;
      const targetId = updated?.id || updated?._id;
      if (!targetId) return;
      const idx = state.adminTasks.findIndex(
        (t) => (t.id || t._id) === targetId
      );
      if (idx !== -1) {
        state.adminTasks[idx] = { ...state.adminTasks[idx], ...updated };
      }
    },
    setStats(state, action) {
      state.stats = action.payload;
    },
    setAdminOverview(state, action) {
      state.adminOverview = action.payload;
    },
    setManagerDashboard(state, action) {
      state.managerDashboard = action.payload;
    },
    setOrgSettings(state, action) {
      if (action.payload && typeof action.payload === 'object') {
        state.orgSettings = action.payload;
      }
    },
    setPermissionsMatrix(state, action) {
      if (action.payload && typeof action.payload === 'object') {
        state.permissions = action.payload;
      }
    },
    setLoading(state, action) {
      state.loading = action.payload;
    },
    setError(state, action) {
      state.error = action.payload;
    },
    addUser(state, action) {
      state.users.unshift(action.payload);
    },
    updateUser(state, action) {
      const { id, fields } = action.payload;
      const idx = state.users.findIndex((u) => (u.id || u._id) === id);
      if (idx !== -1) {
        state.users[idx] = { ...state.users[idx], ...fields };
      }
    },
    toggleUserStatus(state, action) {
      const userId = action.payload;
      const user = state.users.find((u) => (u.id || u._id) === userId);
      if (user) {
        if (user.status === 'pending') {
          user.isActive = true;
          user.status = 'active';
        } else {
          const currentActive = user.isActive !== undefined ? user.isActive : user.status === 'active';
          user.isActive = !currentActive;
          user.status = !currentActive ? 'active' : 'inactive';
        }
      }
    },
    removeUser(state, action) {
      state.users = state.users.filter((u) => (u.id || u._id) !== action.payload);
    },
    updatePermission(state, action) {
      const { role, permissionKey, value } = action.payload;
      if (state.permissions[role]) {
        state.permissions[role][permissionKey] = value;
      }
    },
    setActivityLogs(state, action) {
      state.activityLogs = Array.isArray(action.payload) ? action.payload : [];
    },
    addLog(state, action) {
      state.activityLogs.unshift({
        id: `log-${Date.now()}`,
        timestamp: 'Just now',
        ...action.payload,
      });
    },
  },
  extraReducers: (builder) => {
    builder.addCase(logout, () => ({
      users: [],
      adminProjects: [],
      adminTasks: [],
      stats: null,
      adminOverview: null,
      managerDashboard: null,
      orgSettings: null,
      permissions: INITIAL_ROLE_PERMISSIONS,
      activityLogs: [],
      loading: false,
      error: null,
    }));
  },
});

export const {
  setUsers,
  setAdminProjects,
  setAdminTasks,
  updateAdminTask,
  setStats,
  setAdminOverview,
  setManagerDashboard,
  setOrgSettings,
  setPermissionsMatrix,
  setLoading,
  setError,
  addUser,
  updateUser,
  toggleUserStatus,
  removeUser,
  updatePermission,
  setActivityLogs,
  addLog,
} = adminSlice.actions;

export default adminSlice.reducer;
