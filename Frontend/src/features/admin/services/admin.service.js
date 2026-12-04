import { apiClient } from '../../../shared/api/apiClient.js';

/**
 * Service: Admin API Service
 * Layer: features/admin/services/
 * Responsibility: Live communications with backend administrative endpoints.
 */
export const adminService = {
  getStats: async () => {
    const res = await apiClient.get('/admin/stats');
    return res;
  },

  getOverview: async () => {
    const res = await apiClient.get('/admin/overview');
    return res;
  },

  getAdminProjects: async (params = {}) => {
    const res = await apiClient.get('/admin/projects', params);
    return res;
  },

  getAdminTasks: async (params = {}) => {
    const res = await apiClient.get('/admin/tasks', params);
    return res;
  },

  updateAdminTask: async (taskId, data) => {
    const res = await apiClient.patch(`/admin/tasks/${taskId}`, data);
    return res;
  },

  getPermissions: async () => {
    const res = await apiClient.get('/admin/permissions');
    return res;
  },

  updatePermission: async (role, permissionKey, value) => {
    const res = await apiClient.patch('/admin/permissions', {
      role,
      permissionKey,
      value,
    });
    return res;
  },

  getUsers: async (params = {}) => {
    const res = await apiClient.get('/admin/users', params);
    return res;
  },

  createUser: async (userData) => {
    const res = await apiClient.post('/admin/users', userData);
    return res;
  },

  updateUser: async (id, data) => {
    const res = await apiClient.patch(`/admin/users/${id}`, data);
    return res;
  },

  updateUserRole: async (id, role) => {
    const res = await apiClient.patch(`/admin/users/${id}/role`, { role });
    return res;
  },

  toggleUserStatus: async (id, isActive) => {
    const res = await apiClient.patch(`/admin/users/${id}/status`, { isActive });
    return res;
  },

  deleteUser: async (id) => {
    const res = await apiClient.delete(`/admin/users/${id}`);
    return res;
  },

  getManagerDashboard: async () => {
    const res = await apiClient.get('/admin/manager-dashboard');
    return res;
  },

  getUserWork: async (id) => {
    const res = await apiClient.get(`/admin/users/${id}/work`);
    return res;
  },

  getTaskLogs: async (params = {}) => {
    const res = await apiClient.get('/admin/task-logs', params);
    return res;
  },

  getOverdueTasks: async (params = {}) => {
    const res = await apiClient.get('/admin/overdue-tasks', params);
    return res;
  },

  getAuditLogs: async (params = {}) => {
    const res = await apiClient.get('/admin/audit-logs', params);
    return res;
  },

  getOrganizationSettings: async () => {
    const res = await apiClient.get('/admin/settings');
    return res;
  },

  updateOrganizationSettings: async (settingsData) => {
    const res = await apiClient.patch('/admin/settings', settingsData);
    return res;
  },

  exportWorkspaceArchive: async () => {
    const res = await apiClient.get('/admin/export');
    return res;
  },
};

export default adminService;
