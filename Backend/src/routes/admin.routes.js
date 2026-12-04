import express from "express";
import {
  getAdminStats,
  getAdminOverview,
  getAdminProjects,
  getAdminTasks,
  getManagerDashboardStats,
  getAllAdminUsers,
  getUserWorkOverview,
  createAdminUser,
  updateUserRole,
  updateUserDetails,
  toggleUserStatus,
  deleteUser,
  getTaskLogs,
  getOverdueTasks,
  getAuditLogs,
  getPermissionsMatrix,
  updatePermissionsMatrix,
  updateAdminPanelTask,
  getOrganizationSettings,
  updateOrganizationSettings,
  exportWorkspaceArchive,
} from "../controllers/admin.controller.js";
import {
  protect,
  requireAdmin,
  requireManagerOrAdmin,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

// All routes require an authenticated session
router.use(protect);

// Shared Admin & Manager Monitoring / Employee Management routes (role boundaries enforced in controller)
router.get("/stats", requireManagerOrAdmin, getAdminStats);
router.get("/overview", requireManagerOrAdmin, getAdminOverview);
router.get("/projects", requireManagerOrAdmin, getAdminProjects);
router.get("/tasks", requireManagerOrAdmin, getAdminTasks);
router.patch("/tasks/:taskId", requireManagerOrAdmin, updateAdminPanelTask);
router.get("/manager-dashboard", requireManagerOrAdmin, getManagerDashboardStats);
router.get("/users", requireManagerOrAdmin, getAllAdminUsers);
router.get("/users/:id/work", requireManagerOrAdmin, getUserWorkOverview);
router.patch("/users/:id", requireManagerOrAdmin, updateUserDetails);
router.patch("/users/:id/status", requireManagerOrAdmin, toggleUserStatus);
router.get("/task-logs", requireManagerOrAdmin, getTaskLogs);
router.get("/overdue-tasks", requireManagerOrAdmin, getOverdueTasks);

// Strict Admin-only management & system routes
router.post("/users", requireAdmin, createAdminUser);
router.patch("/users/:id/role", requireAdmin, updateUserRole);
router.delete("/users/:id", requireAdmin, deleteUser);
router.get("/audit-logs", requireAdmin, getAuditLogs);
router.get("/permissions", requireAdmin, getPermissionsMatrix);
router.patch("/permissions", requireAdmin, updatePermissionsMatrix);
router.get("/settings", requireManagerOrAdmin, getOrganizationSettings);
router.patch("/settings", requireAdmin, updateOrganizationSettings);
router.get("/export", requireAdmin, exportWorkspaceArchive);

export default router;

