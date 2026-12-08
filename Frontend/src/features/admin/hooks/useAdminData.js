import { useMemo, useEffect, useCallback, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  setUsers,
  setAdminProjects,
  setAdminTasks,
  updateAdminTask as updateAdminTaskAction,
  setStats,
  setAdminOverview,
  setManagerDashboard,
  setOrgSettings,
  setPermissionsMatrix,
  setLoading,
  setError,
  addUser as addUserAction,
  updateUser as updateUserAction,
  toggleUserStatus as toggleUserStatusAction,
  removeUser as removeUserAction,
  updatePermission as updatePermissionAction,
  setActivityLogs,
  addLog as addLogAction,
} from '../store/adminSlice.js';
import { adminService } from '../services/admin.service.js';
import { useProjects } from '../../projects/hooks/useProjects.js';
import { useTasks } from '../../tasks/hooks/useTasks.js';
import { showToast as showAppToast } from '../../../shared/utils/toast.js';
import { formatDateForInput } from '../../../shared/utils/formatDate.js';
import { onSessionReset } from '../../../shared/api/sessionEvents.js';

let inFlightAdminPromise = null;
let lastAdminFetchTimestamp = 0;
const ADMIN_CACHE_TTL_MS = 15000;

export const clearAdminCache = () => {
  inFlightAdminPromise = null;
  lastAdminFetchTimestamp = 0;
};

onSessionReset(clearAdminCache);

const normalizeUser = (u) => {
  if (!u) return null;
  const rawRole = (u.role || '').toLowerCase();
  let displayRole = 'Member';
  if (rawRole === 'admin') displayRole = 'Admin';
  else if (rawRole === 'manager') displayRole = 'Manager';

  const isActive = u.isActive !== undefined ? Boolean(u.isActive) : true;
  const rawStatus = (u.status || u.approvalStatus || '').toLowerCase();
  const status =
    rawStatus === 'revoked'
      ? 'revoked'
      : rawStatus === 'pending'
      ? 'pending'
      : isActive
      ? 'active'
      : 'inactive';

  return {
    id: u._id || u.id,
    _id: u._id || u.id,
    name: u.name || 'Anonymous User',
    email: u.email || '',
    username: u.username || '',
    displayUsername: u.username || (u.email ? u.email.split('@')[0] : 'user'),
    role: displayRole,
    rawRole: u.role,
    jobTitle: u.jobTitle || (displayRole === 'Admin' ? 'Administrator' : 'Contributor'),
    department: u.department || 'engineering',
    responsibility: u.responsibility || '',
    phone: u.phone || '',
    location: u.location || '',
    team: u.department || u.team || 'engineering',
    status,
    isActive,
    avatar: u.avatar || '',
    lastActive: (u.lastActive || u.updatedAt) ? new Date(u.lastActive || u.updatedAt).toLocaleDateString() : '—',
    joinedDate: formatDateForInput(u.createdAt) || '—',
  };
};

/**
 * Feature Hook: useAdminData
 * Layer: features/admin/hooks/
 * Responsibility: Coordinates administrative monitoring datasets strictly via /api/admin/* endpoints
 * (separated from personal workspace hooks).
 */
export function useAdminData(options = {}) {
  const { autoFetch = true } = options;
  const dispatch = useDispatch();
  const currentUser = useSelector((state) => state.auth?.user);
  const currentUserName =
    currentUser?.name || currentUser?.username || 'Administrator';

  const {
    users,
    adminProjects,
    adminTasks,
    adminOverview,
    permissions,
    activityLogs,
    managerDashboard,
    orgSettings,
    loading,
    error,
  } = useSelector((state) => state.admin);

  const { deleteProject } = useProjects({ autoFetch: false });
  const { updateTask, deleteTask } = useTasks({ autoFetch: false });

  const usersRef = useRef(users);
  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  const showToast = useCallback((message, type = 'success') => {
    if (type === 'error') {
      showAppToast.error(message);
    } else {
      showAppToast.success(message);
    }
  }, []);

  const addLog = useCallback(
    (user, action, resource, category = 'General') => {
      const resolvedUser =
        user && user !== 'Admin' ? user : currentUserName;
      dispatch(
        addLogAction({
          user: resolvedUser,
          userAvatar: currentUser?.avatar || null,
          action,
          resource,
          category,
        })
      );
    },
    [dispatch, currentUserName, currentUser?.avatar]
  );

  const fetchAdminData = useCallback(async (force = false) => {
    const isCacheValid =
      usersRef.current.length > 0 &&
      Date.now() - lastAdminFetchTimestamp < ADMIN_CACHE_TTL_MS;

    if (!force && isCacheValid) {
      return { users: usersRef.current };
    }

    if (inFlightAdminPromise) {
      return inFlightAdminPromise;
    }

    inFlightAdminPromise = (async () => {
      try {
        if (usersRef.current.length === 0) {
          dispatch(setLoading(true));
        }

        const isAdminRole = currentUser?.role === 'admin';
        const requests = [
          adminService.getUsers(),
          adminService.getOverview(),
          adminService.getAdminProjects({ limit: 100 }),
          adminService.getAdminTasks({ limit: 100 }),
          adminService.getOrganizationSettings(),
          ...(isAdminRole
            ? [adminService.getAuditLogs({ limit: 50 }), adminService.getPermissions()]
            : []),
        ];

        const [
          usersRes,
          overviewRes,
          projectsRes,
          tasksRes,
          settingsRes,
          auditLogsRes,
          permissionsRes,
        ] = await Promise.allSettled(requests);

        if (usersRes.status === 'fulfilled' && usersRes.value?.users) {
          const normalized = usersRes.value.users
            .map(normalizeUser)
            .filter(Boolean);
          dispatch(setUsers(normalized));
          lastAdminFetchTimestamp = Date.now();
        }

        if (overviewRes.status === 'fulfilled' && overviewRes.value?.dashboard) {
          dispatch(setAdminOverview(overviewRes.value.dashboard));
          dispatch(setStats(overviewRes.value.stats));
          if (overviewRes.value.dashboard.orgSettings) {
            dispatch(setOrgSettings(overviewRes.value.dashboard.orgSettings));
          }
          if (!isAdminRole) {
            dispatch(setManagerDashboard(overviewRes.value.dashboard));
          }
        }

        if (settingsRes?.status === 'fulfilled' && settingsRes.value?.settings) {
          dispatch(setOrgSettings(settingsRes.value.settings));
        }

        if (projectsRes.status === 'fulfilled' && Array.isArray(projectsRes.value?.projects)) {
          dispatch(setAdminProjects(projectsRes.value.projects));
        }

        if (tasksRes.status === 'fulfilled' && Array.isArray(tasksRes.value?.tasks)) {
          dispatch(setAdminTasks(tasksRes.value.tasks));
        }

        if (auditLogsRes?.status === 'fulfilled' && Array.isArray(auditLogsRes.value?.logs)) {
          dispatch(setActivityLogs(auditLogsRes.value.logs));
        }

        if (permissionsRes?.status === 'fulfilled' && permissionsRes.value?.permissions) {
          dispatch(setPermissionsMatrix(permissionsRes.value.permissions));
        }

        if (usersRes.status === 'rejected' && overviewRes.status === 'rejected') {
          const rejectErr = usersRes.reason || overviewRes.reason;
          dispatch(setError(rejectErr?.message || 'Failed to load admin data'));
        }

        return { users: usersRef.current };
      } catch (err) {
        console.error('Failed to load admin telemetry/users:', err.message);
        dispatch(setError(err.message));
        throw err;
      } finally {
        dispatch(setLoading(false));
        inFlightAdminPromise = null;
      }
    })();

    return inFlightAdminPromise;
  }, [dispatch, currentUser?.role]);

  useEffect(() => {
    if (autoFetch) {
      fetchAdminData().catch(() => {});
    }
  }, [autoFetch, fetchAdminData]);

  const addUser = useCallback(async (userData) => {
    try {
      const payload = {
        name: userData.name,
        email: userData.email,
        ...(userData.username?.trim() && { username: userData.username.trim() }),
        role:
          userData.role === 'Admin'
            ? 'admin'
            : userData.role === 'Project Manager' || userData.role === 'Manager'
            ? 'manager'
            : 'member',
        jobTitle: userData.jobTitle,
        department: userData.department || '',
        responsibility: userData.responsibility || '',
        phone: userData.phone || userData.phoneNumber || '',
        location: userData.location || 'Remote',
      };

      const res = await adminService.createUser(payload);
      const created = normalizeUser(res?.user || payload);
      dispatch(addUserAction(created));
      addLog(currentUserName, 'created a new user account', created.name, 'Users');
      showToast(`User "${created.name}" has been successfully added.`);
      return created;
    } catch (err) {
      const msg =
        err?.message || err?.response?.data?.message || 'Failed to create user';
      showToast(msg, 'error');
      throw err;
    }
  }, [dispatch, currentUserName, addLog, showToast]);

  const updateUser = useCallback(async (userId, updatedFields) => {
    try {
      const isManager = currentUser?.role === 'manager';
      let normalizedRole = updatedFields.role;
      if (normalizedRole === 'Admin') normalizedRole = 'admin';
      else if (normalizedRole === 'Manager' || normalizedRole === 'Project Manager') normalizedRole = 'manager';
      else if (normalizedRole === 'Member' || normalizedRole === 'Team Member' || normalizedRole === 'User') normalizedRole = 'member';

      const payload = { ...updatedFields };
      if (isManager) {
        delete payload.role;
        delete payload.permissions;
        delete payload.approvalStatus;
      } else if (normalizedRole) {
        payload.role = normalizedRole;
      }

      await adminService.updateUser(userId, payload);
      const localUpdates = isManager
        ? (({ role: _r, ...rest }) => rest)(updatedFields)
        : updatedFields;
      dispatch(updateUserAction({ id: userId, fields: localUpdates }));
      addLog(
        currentUserName,
        'updated user profile & credentials',
        updatedFields.name || 'User',
        'Users'
      );
      showToast('User details updated and notification email sent.');
    } catch (err) {
      const msg =
        err?.message || err?.response?.data?.message || 'Failed to update user';
      showToast(msg, 'error');
      throw err;
    }
  }, [dispatch, currentUser?.role, currentUserName, addLog, showToast]);

  const toggleUserStatus = useCallback(async (userId) => {
    const targetUser = usersRef.current.find(
      (u) => u.id === userId || u._id === userId
    );
    if (!targetUser) return;
    const isPending = targetUser.status === 'pending';
    const newStatus = isPending || targetUser.status === 'inactive' ? 'active' : 'inactive';
    const newActiveState = newStatus === 'active';

    try {
      await adminService.toggleUserStatus(userId, newActiveState);
      dispatch(toggleUserStatusAction(userId));
      addLog(
        currentUserName,
        isPending
          ? 'approved and activated user account'
          : newStatus === 'active'
          ? 'activated user account'
          : 'deactivated user account',
        targetUser.name,
        'Users'
      );
      showToast(
        isPending
          ? `User "${targetUser.name}" has been approved and activated.`
          : `User "${targetUser.name}" marked as ${
              newStatus === 'active' ? 'Active' : 'Deactivated'
            }.`,
        newStatus === 'active' ? 'success' : 'info'
      );
    } catch (err) {
      const msg =
        err?.message ||
        err?.response?.data?.message ||
        'Failed to change user status';
      showToast(msg, 'error');
    }
  }, [dispatch, currentUserName, addLog, showToast]);

  const removeUser = useCallback(async (userId) => {
    const target = usersRef.current.find(
      (u) => u.id === userId || u._id === userId
    );
    try {
      await adminService.deleteUser(userId);
      dispatch(removeUserAction(userId));
      if (target) {
        addLog(currentUserName, 'removed user account', target.name, 'Users');
      }
      showToast('User account deleted permanently.', 'info');
    } catch (err) {
      const msg =
        err?.message || err?.response?.data?.message || 'Failed to delete user';
      showToast(msg, 'error');
    }
  }, [dispatch, currentUserName, addLog, showToast]);

  const updatePermission = useCallback(async (role, permissionKey, value) => {
    dispatch(updatePermissionAction({ role, permissionKey, value }));
    try {
      const res = await adminService.updatePermission(role, permissionKey, value);
      if (res?.permissions) {
        dispatch(setPermissionsMatrix(res.permissions));
      }
      addLog(
        currentUserName,
        `updated permissions for ${role}`,
        permissionKey,
        'Security'
      );
      showToast(`Permissions updated for role: ${role}`);
    } catch (err) {
      showToast(
        err?.message || err?.response?.data?.message || 'Failed to update permission',
        'error'
      );
    }
  }, [dispatch, currentUserName, addLog, showToast]);

  const updateAdminTask = useCallback(async (taskOrId, maybeFields) => {
    const isObj = taskOrId && typeof taskOrId === 'object';
    const taskId = isObj ? (taskOrId.id || taskOrId._id) : taskOrId;
    const fields = isObj
      ? {
          ...(taskOrId.title !== undefined && { title: taskOrId.title }),
          ...(taskOrId.description !== undefined && { description: taskOrId.description }),
          ...(taskOrId.status !== undefined && { status: taskOrId.status }),
          ...(taskOrId.priority !== undefined && { priority: taskOrId.priority }),
          ...(taskOrId.startDate !== undefined && { startDate: taskOrId.startDate }),
          ...(taskOrId.dueDate !== undefined && { dueDate: taskOrId.dueDate }),
          ...(taskOrId.estimatedTime !== undefined && { estimatedTime: taskOrId.estimatedTime }),
          ...(taskOrId.tags !== undefined && { tags: taskOrId.tags }),
        }
      : (maybeFields || {});

    if (!taskId) return;
    try {
      const res = await adminService.updateAdminTask(taskId, fields);
      const updated = res?.task || { id: taskId, _id: taskId, ...fields };
      dispatch(updateAdminTaskAction(updated));
      addLog(
        currentUserName,
        'updated task status or details',
        updated.title || fields.title || 'Task',
        'Tasks'
      );
      showToast('Task updated successfully.');
      fetchAdminData(true).catch(() => {});
      return updated;
    } catch (err) {
      const msg =
        err?.message || err?.response?.data?.message || 'Failed to update task';
      showToast(msg, 'error');
      throw err;
    }
  }, [dispatch, currentUserName, addLog, showToast, fetchAdminData]);

  const updateOrgSettings = useCallback(async (settingsData) => {
    try {
      const res = await adminService.updateOrganizationSettings(settingsData);
      if (res?.settings) {
        dispatch(setOrgSettings(res.settings));
      }
      showToast('Organization settings saved to server.');
      fetchAdminData(true).catch(() => {});
      return res?.settings;
    } catch (err) {
      const msg =
        err?.message || err?.response?.data?.message || 'Failed to save organization settings';
      showToast(msg, 'error');
      throw err;
    }
  }, [dispatch, showToast, fetchAdminData]);

  const exportWorkspace = useCallback(async () => {
    try {
      const res = await adminService.exportWorkspaceArchive();
      const snapshot = res?.snapshot || res;
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `workspace-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast('Workspace archive snapshot exported.');
      fetchAdminData(true).catch(() => {});
      return snapshot;
    } catch (err) {
      const msg =
        err?.message || err?.response?.data?.message || 'Failed to export workspace data';
      showToast(msg, 'error');
      throw err;
    }
  }, [showToast, fetchAdminData]);

  const metrics = useMemo(() => {
    const summary = adminOverview?.summary;
    if (summary) {
      return {
        totalUsers: summary.totalUsers ?? summary.totalEmployees ?? users.length,
        activeUsers: summary.activeUsers ?? summary.activeEmployees ?? 0,
        inactiveUsers: summary.inactiveUsers ?? summary.inactiveEmployees ?? 0,
        totalProjects: summary.totalProjects ?? adminProjects.length,
        activeProjects: summary.activeProjects ?? 0,
        totalTasks: summary.totalTasks ?? adminTasks.length,
        completedTasks: summary.completedTasks ?? 0,
        pendingTasks: summary.pendingTasks ?? 0,
        overdueTasks: summary.overdueTasks ?? 0,
        invitationStats: summary.invitationStats || adminOverview?.invitationStats || null,
      };
    }

    return {
      totalUsers: Array.isArray(users) ? users.length : 0,
      activeUsers: Array.isArray(users) ? users.filter((u) => u.status === 'active').length : 0,
      inactiveUsers: Array.isArray(users) ? users.filter((u) => u.status !== 'active').length : 0,
      totalProjects: Array.isArray(adminProjects) ? adminProjects.length : 0,
      activeProjects: 0,
      totalTasks: Array.isArray(adminTasks) ? adminTasks.length : 0,
      completedTasks: 0,
      pendingTasks: 0,
      overdueTasks: 0,
      invitationStats: null,
    };
  }, [adminOverview, users, adminProjects, adminTasks]);

  return {
    users,
    adminProjects,
    adminTasks,
    adminOverview,
    permissions,
    activityLogs,
    managerDashboard,
    orgSettings,
    metrics,
    loading,
    error,
    showToast,
    refetch: fetchAdminData,
    addUser,
    updateUser,
    toggleUserStatus,
    removeUser,
    updatePermission,
    updateOrgSettings,
    exportWorkspace,
    deleteProject,
    updateTask,
    updateAdminTask,
    deleteTask,
    addLog,
  };
}

export default useAdminData;
