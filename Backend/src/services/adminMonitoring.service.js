import mongoose from "mongoose";
import UserModel from "../models/user.model.js";
import ProjectModel from "../models/project.model.js";
import TaskModel from "../models/task.model.js";
import TaskLogModel from "../models/taskLog.model.js";
import AuditLogModel from "../models/auditLog.model.js";
import SystemAuditLogModel from "../models/systemAuditLog.model.js";
import OrganizationSettingsModel, {
  DEFAULT_ORG_SETTINGS,
} from "../models/organizationSettings.model.js";
import RolePermissionModel, {
  DEFAULT_ROLE_PERMISSIONS_MATRIX,
} from "../models/rolePermission.model.js";
import CommentModel from "../models/comment.model.js";
import Invitation from "../models/invitation.model.js";
import { escapeRegex } from "../utils/regex.util.js";
import { parsePagination } from "../utils/controller.util.js";

const COMPLETED_STATUSES = new Set(["COMPLETED", "DONE"]);
const COMPLETED_STATUS_VALUES = ["COMPLETED", "Done", "DONE"];

export const isCompletedTaskStatus = (status = "") =>
  COMPLETED_STATUSES.has(String(status).trim().toUpperCase());

export const getStartOfToday = () => {
  const now = new Date();
  now.setUTCHours(0, 0, 0, 0);
  return now;
};

export const calculateDaysOverdue = (dueDate, referenceDate = getStartOfToday()) => {
  if (!dueDate) return 0;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return 0;
  const dueDay = new Date(due);
  dueDay.setUTCHours(0, 0, 0, 0);
  const diffMs = referenceDate.getTime() - dueDay.getTime();
  if (diffMs <= 0) return 0;
  return Math.max(1, Math.floor(diffMs / 86400000));
};

/**
 * Build real Daily / Weekly / Monthly completion & created buckets from task documents.
 */
export const buildTaskVelocityBuckets = (tasks = []) => {
  const now = new Date();
  const buildSeries = (mode) => {
    const buckets = [];
    if (mode === "Daily") {
      for (let i = 6; i >= 0; i--) {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
        buckets.push({
          label: start.toLocaleDateString("en-US", { weekday: "short" }),
          start,
          end,
          completed: 0,
          created: 0,
        });
      }
    } else if (mode === "Weekly") {
      for (let i = 5; i >= 0; i--) {
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1 - i * 7);
        const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
        buckets.push({
          label: i === 0 ? "This Wk" : `W-${i}`,
          start,
          end,
          completed: 0,
          created: 0,
        });
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        buckets.push({
          label: start.toLocaleDateString("en-US", { month: "short" }),
          start,
          end,
          completed: 0,
          created: 0,
        });
      }
    }

    for (const task of tasks) {
      const createdRaw = task.createdAt || task.startDate || task.updatedAt;
      if (createdRaw) {
        const cd = new Date(createdRaw);
        if (!Number.isNaN(cd.getTime())) {
          const b = buckets.find((bk) => cd >= bk.start && cd < bk.end);
          if (b) b.created += 1;
        }
      }
      if (isCompletedTaskStatus(task.status)) {
        const doneRaw = task.completedAt || task.updatedAt || task.createdAt || task.dueDate;
        if (doneRaw) {
          const dd = new Date(doneRaw);
          if (!Number.isNaN(dd.getTime())) {
            const b = buckets.find((bk) => dd >= bk.start && dd < bk.end);
            if (b) b.completed += 1;
          }
        }
      }
    }

    return buckets.map(({ label, completed, created }) => ({
      label,
      completed,
      created,
    }));
  };

  return {
    Daily: buildSeries("Daily"),
    Weekly: buildSeries("Weekly"),
    Monthly: buildSeries("Monthly"),
  };
};

/**
 * Resolve accessible projects and task visibility scope for Admin/Manager monitoring endpoints.
 * Inside the Admin/Manager Panel, both Admins and Managers view all organization
 * projects, tasks, analytics, overdue items, and task logs regardless of direct assignment.
 */
export const resolveAccessibleScope = async (user) => {
  const userId = user?._id || user?.id;
  if (!user || user.role === "admin" || user.role === "manager") {
    return {
      isAdmin: true,
      projectQuery: {},
      accessibleProjectIds: null,
      taskScopeCondition: null,
    };
  }

  const projectQuery = {
    $or: [
      { manager: userId },
      { owner: userId },
      { "members.user": userId },
      { members: userId },
    ],
  };

  const accessibleProjects = await ProjectModel.find(projectQuery).select("_id");
  const accessibleProjectIds = accessibleProjects.map((p) => p._id);

  const taskScopeCondition = {
    $or: [
      { project: { $in: accessibleProjectIds } },
      {
        $and: [
          { $or: [{ project: null }, { project: { $exists: false } }] },
          { $or: [{ creator: userId }, { assignees: userId }] },
        ],
      },
    ],
  };

  return {
    isAdmin: false,
    projectQuery,
    accessibleProjectIds,
    taskScopeCondition,
  };
};

/**
 * Compute per-project task counts & progress percentage for a list of projects.
 */
const buildProjectProgressList = async (projects = []) => {
  if (!projects.length) return [];

  const projectIds = projects.map((p) => p._id);
  const stats = await TaskModel.aggregate([
    { $match: { project: { $in: projectIds } } },
    {
      $group: {
        _id: "$project",
        total: { $sum: 1 },
        completed: {
          $sum: {
            $cond: [{ $in: ["$status", COMPLETED_STATUS_VALUES] }, 1, 0],
          },
        },
      },
    },
  ]);

  const statMap = new Map();
  for (const row of stats) {
    statMap.set(row._id.toString(), {
      total: row.total || 0,
      completed: row.completed || 0,
    });
  }

  return projects.map((p) => {
    const obj = typeof p.toObject === "function" ? p.toObject() : { ...p };
    const counts = statMap.get(obj._id.toString()) || { total: 0, completed: 0 };
    const progress =
      counts.total > 0 ? Math.round((counts.completed / counts.total) * 100) : 0;

    return {
      ...obj,
      id: obj._id,
      tasksCount: counts.total,
      completedTasksCount: counts.completed,
      progress,
    };
  });
};

/**
 * Retrieve read-only scoped task activity logs.
 * Combines explicit TaskLog entries, Task Deletion AuditLogs, and fallback Task lifecycle items.
 */
export const getScopedTaskLogs = async (user, queryParams = {}) => {
  const { search = "", action = "ALL", projectId = "ALL", page, limit } = queryParams;
  const scope = await resolveAccessibleScope(user);
  const { pageNum, limitNum } = parsePagination({ page, limit });

  const logFilter = {};
  const auditFilter = {};

  if (!scope.isAdmin) {
    const userId = user._id || user.id;
    // Only return logs for tasks in accessible projects or tasks created/assigned to the manager
    const scopedTasks = await TaskModel.find(scope.taskScopeCondition).select("_id");
    const scopedTaskIds = scopedTasks.map((t) => t._id);

    logFilter.$or = [
      { projectId: { $in: scope.accessibleProjectIds } },
      { taskId: { $in: scopedTaskIds } },
    ];
    auditFilter.$or = [
      { projectId: { $in: scope.accessibleProjectIds } },
      { deletedBy: userId },
    ];
  }

  if (projectId && projectId !== "ALL") {
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return { logs: [], total: 0, page: pageNum, limit: limitNum, totalPages: 1 };
    }
    if (
      !scope.isAdmin &&
      !scope.accessibleProjectIds.some((id) => id.toString() === projectId.toString())
    ) {
      return { logs: [], total: 0, page: pageNum, limit: limitNum, totalPages: 1, forbiddenProject: true };
    }
    logFilter.projectId = projectId;
    auditFilter.projectId = projectId;
  }

  const [taskLogs, auditLogs, recentScopedTasks] = await Promise.all([
    TaskLogModel.find(logFilter)
      .populate("performedBy", "name email avatar username role")
      .sort({ timestamp: -1 })
      .limit(200)
      .lean(),
    AuditLogModel.find(auditFilter)
      .populate("deletedBy", "name email avatar username role")
      .sort({ timestamp: -1 })
      .limit(100)
      .lean(),
    TaskModel.find(
      projectId && projectId !== "ALL"
        ? scope.isAdmin
          ? { project: projectId }
          : { $and: [scope.taskScopeCondition, { project: projectId }] }
        : scope.taskScopeCondition || {}
    )
      .populate("project", "name key color")
      .populate("creator", "name email avatar username")
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean(),
  ]);

  const normalized = [];
  const loggedTaskKeys = new Set();

  for (const log of taskLogs) {
    const key = `${log.taskId?.toString() || ""}:${log.action}:${new Date(log.timestamp).getTime()}`;
    loggedTaskKeys.add(`${log.taskId?.toString() || ""}:${log.action}`);
    normalized.push({
      id: `tlog-${log._id}`,
      _id: log._id,
      action: log.action,
      taskId: log.taskId,
      taskTitle: log.taskTitle,
      projectId: log.projectId,
      projectName: log.projectName || "Individual Task",
      previousStatus: log.previousStatus || "",
      newStatus: log.newStatus || "",
      previousPriority: log.previousPriority || "",
      newPriority: log.newPriority || "",
      details: log.details || "",
      updatedBy: {
        id: log.performedBy?._id || log.performedBy,
        name: log.performedBy?.name || log.performedByName || "Team Member",
        email: log.performedBy?.email || log.performedByEmail || "",
        avatar: log.performedBy?.avatar || "",
      },
      timestamp: log.timestamp || log.createdAt,
      _dedupeKey: key,
    });
  }

  for (const audit of auditLogs) {
    if (loggedTaskKeys.has(`${audit.taskId?.toString() || ""}:TASK_DELETED`)) {
      continue;
    }
    normalized.push({
      id: `audit-${audit._id}`,
      _id: audit._id,
      action: "TASK_DELETED",
      taskId: audit.taskId,
      taskTitle: audit.taskTitle,
      projectId: audit.projectId || null,
      projectName: audit.projectName || "Individual Task",
      previousStatus: "",
      newStatus: "DELETED",
      details: audit.reason ? `Deleted: ${audit.reason}` : "Task deleted",
      updatedBy: {
        id: audit.deletedBy?._id || audit.deletedBy,
        name: audit.deletedBy?.name || audit.deletedByName || "Team Member",
        email: audit.deletedBy?.email || audit.deletedByEmail || "",
        avatar: audit.deletedBy?.avatar || "",
      },
      timestamp: audit.timestamp || audit.createdAt,
    });
  }

  // Fallback synthesis only for existing seeded tasks that have no TaskLog entries yet
  for (const task of recentScopedTasks) {
    const tid = task._id?.toString();
    if (!loggedTaskKeys.has(`${tid}:TASK_CREATED`)) {
      normalized.push({
        id: `tinit-${tid}`,
        taskId: task._id,
        taskTitle: task.title,
        projectId: task.project?._id || task.project || null,
        projectName: task.project?.name || task.projectName || "Individual Task",
        previousStatus: "",
        newStatus: task.status || "TODO",
        details: `Task tracked with status ${task.status || "TODO"} (${task.priority || "MEDIUM"} priority)`,
        action: "TASK_CREATED",
        updatedBy: {
          id: task.creator?._id || task.creator,
          name: task.creator?.name || "Team Member",
          email: task.creator?.email || "",
          avatar: task.creator?.avatar || "",
        },
        timestamp: task.createdAt || task.updatedAt,
      });
    }
  }

  normalized.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  const q = search.trim().toLowerCase();
  const filtered = normalized.filter((item) => {
    const matchesAction = action === "ALL" || item.action === action;
    const matchesSearch =
      !q ||
      (item.taskTitle || "").toLowerCase().includes(q) ||
      (item.projectName || "").toLowerCase().includes(q) ||
      (item.details || "").toLowerCase().includes(q) ||
      (item.updatedBy?.name || "").toLowerCase().includes(q) ||
      (item.action || "").toLowerCase().includes(q);
    return matchesAction && matchesSearch;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const safePage = Math.min(pageNum, totalPages);
  const start = (safePage - 1) * limitNum;
  const logs = filtered.slice(start, start + limitNum);

  return {
    logs,
    total,
    page: safePage,
    limit: limitNum,
    totalPages,
  };
};

/**
 * Retrieve scoped overdue tasks with accurate daysOverdue, filters, and pagination.
 */
export const getScopedOverdueTasks = async (user, queryParams = {}) => {
  const {
    search = "",
    priority = "ALL",
    status = "ALL",
    projectId = "ALL",
    assignee = "ALL",
    page,
    limit,
  } = queryParams;

  const scope = await resolveAccessibleScope(user);
  const { pageNum, limitNum, skip } = parsePagination({ page, limit });
  const todayStart = getStartOfToday();

  const andConditions = [
    { dueDate: { $lt: todayStart, $ne: null } },
    { status: { $nin: COMPLETED_STATUS_VALUES } },
  ];

  if (!scope.isAdmin && scope.taskScopeCondition) {
    andConditions.push(scope.taskScopeCondition);
  }

  if (projectId && projectId !== "ALL") {
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return { tasks: [], total: 0, page: pageNum, limit: limitNum, totalPages: 1 };
    }
    if (
      !scope.isAdmin &&
      !scope.accessibleProjectIds.some((id) => id.toString() === projectId.toString())
    ) {
      return { tasks: [], total: 0, page: pageNum, limit: limitNum, totalPages: 1, forbiddenProject: true };
    }
    andConditions.push({ project: projectId });
  }

  if (priority && priority !== "ALL") {
    andConditions.push({
      priority: { $regex: new RegExp(`^${escapeRegex(priority.trim())}$`, "i") },
    });
  }

  if (status && status !== "ALL" && status !== "OVERDUE") {
    andConditions.push({
      status: { $regex: new RegExp(`^${escapeRegex(status.trim())}$`, "i") },
    });
  }

  if (assignee && assignee !== "ALL" && mongoose.Types.ObjectId.isValid(assignee)) {
    andConditions.push({ assignees: assignee });
  }

  if (search && search.trim()) {
    const s = escapeRegex(search.trim());
    andConditions.push({
      $or: [
        { title: { $regex: s, $options: "i" } },
        { description: { $regex: s, $options: "i" } },
        { projectName: { $regex: s, $options: "i" } },
        { assignedTo: { $regex: s, $options: "i" } },
      ],
    });
  }

  const finalQuery = { $and: andConditions };

  const [total, rawTasks] = await Promise.all([
    TaskModel.countDocuments(finalQuery),
    TaskModel.find(finalQuery)
      .populate("project", "name key color status")
      .populate("creator", "name email avatar username")
      .populate("assignees", "name email avatar username jobTitle role")
      .sort({ dueDate: 1 })
      .skip(skip)
      .limit(limitNum),
  ]);

  const tasks = rawTasks.map((t) => {
    const obj = typeof t.toJSON === "function" ? t.toJSON() : { ...t };
    obj.daysOverdue = calculateDaysOverdue(obj.dueDate, todayStart);
    return obj;
  });

  return {
    tasks,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.max(1, Math.ceil(total / limitNum)),
  };
};

/**
 * Build complete Manager Dashboard payload from real database data within permitted scope.
 */
export const buildManagerDashboardData = async (user) => {
  const scope = await resolveAccessibleScope(user);
  const todayStart = getStartOfToday();

  const employeeBaseQuery = {
    role: { $ne: "admin" },
    approvalStatus: { $ne: "revoked" },
  };

  const [
    totalEmployees,
    activeEmployees,
    inactiveEmployees,
    projects,
    tasks,
    recentLogsResult,
    recentEmployees,
    recentComments,
    invitationsList,
  ] = await Promise.all([
    UserModel.countDocuments(employeeBaseQuery),
    UserModel.countDocuments({ ...employeeBaseQuery, isActive: true }),
    UserModel.countDocuments({ ...employeeBaseQuery, isActive: false }),
    ProjectModel.find(scope.projectQuery)
      .populate("manager", "name email avatar username")
      .populate("owner", "name email avatar username")
      .sort({ updatedAt: -1 })
      .lean(),
    TaskModel.find(scope.taskScopeCondition || {})
      .populate("project", "name key color status")
      .populate("assignees", "name email avatar username department jobTitle")
      .populate("creator", "name email avatar username")
      .sort({ updatedAt: -1 })
      .lean(),
    getScopedTaskLogs(user, { page: 1, limit: 8 }),
    UserModel.find(employeeBaseQuery)
      .select("name email avatar username role department jobTitle isActive approvalStatus updatedAt createdAt")
      .sort({ updatedAt: -1 })
      .limit(8)
      .lean(),
    CommentModel.find(
      scope.isAdmin
        ? {}
        : {
            $or: [
              { project: { $in: scope.accessibleProjectIds } },
              { author: user._id || user.id },
            ],
          }
    )
      .populate("author", "name email avatar username")
      .populate("task", "title")
      .sort({ createdAt: -1 })
      .limit(6)
      .lean(),
    Invitation.find(user?.role === "admin" ? {} : { role: { $ne: "admin" } })
      .select("status")
      .lean(),
  ]);

  const projectProgress = await buildProjectProgressList(projects);

  let completedTasks = 0;
  let pendingTasks = 0;
  let overdueTasks = 0;
  const workloadMap = new Map();
  const upcomingDeadlines = [];

  for (const task of tasks) {
    const done = isCompletedTaskStatus(task.status);
    if (done) {
      completedTasks += 1;
    } else {
      pendingTasks += 1;
    }

    const daysOverdue = !done ? calculateDaysOverdue(task.dueDate, todayStart) : 0;
    if (daysOverdue > 0) {
      overdueTasks += 1;
    } else if (!done && task.dueDate) {
      const due = new Date(task.dueDate);
      if (!Number.isNaN(due.getTime()) && due >= todayStart) {
        upcomingDeadlines.push({
          id: task._id,
          _id: task._id,
          title: task.title,
          status: task.status,
          priority: task.priority,
          dueDate: task.dueDate,
          projectName: task.project?.name || task.projectName || "Individual Task",
          assignees: (task.assignees || []).map((a) => ({
            id: a._id || a,
            name: a.name || "",
            avatar: a.avatar || "",
          })),
        });
      }
    }

    for (const assignee of task.assignees || []) {
      const aId = (assignee?._id || assignee)?.toString();
      if (!aId) continue;
      if (!workloadMap.has(aId)) {
        workloadMap.set(aId, {
          userId: aId,
          name: assignee.name || "Employee",
          email: assignee.email || "",
          avatar: assignee.avatar || "",
          department: assignee.department || "",
          jobTitle: assignee.jobTitle || "",
          totalTasks: 0,
          completedTasks: 0,
          pendingTasks: 0,
          overdueTasks: 0,
        });
      }
      const entry = workloadMap.get(aId);
      entry.totalTasks += 1;
      if (done) {
        entry.completedTasks += 1;
      } else {
        entry.pendingTasks += 1;
        if (daysOverdue > 0) entry.overdueTasks += 1;
      }
    }
  }

  upcomingDeadlines.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
  const employeeWorkload = Array.from(workloadMap.values()).sort(
    (a, b) => b.pendingTasks - a.pendingTasks || b.totalTasks - a.totalTasks
  );

  // Build real Recent Employee Activities from employee updates, task comments, and task logs
  const employeeActivities = [];

  for (const log of recentLogsResult.logs) {
    employeeActivities.push({
      id: `emp-log-${log.id}`,
      type: "task",
      actorName: log.updatedBy?.name || "Team Member",
      actorAvatar: log.updatedBy?.avatar || "",
      action: log.action === "TASK_CREATED"
        ? "created task"
        : log.action === "TASK_STATUS_CHANGED"
        ? `moved "${log.taskTitle}" to ${log.newStatus}`
        : log.action === "TASK_DELETED"
        ? "deleted task"
        : "updated task",
      target: log.taskTitle,
      projectName: log.projectName,
      details: log.details,
      timestamp: log.timestamp,
    });
  }

  for (const c of recentComments) {
    employeeActivities.push({
      id: `emp-comment-${c._id}`,
      type: "comment",
      actorName: c.author?.name || "Team Member",
      actorAvatar: c.author?.avatar || "",
      action: "commented on",
      target: c.task?.title || "Task",
      details: (c.content || "").slice(0, 90),
      timestamp: c.createdAt,
    });
  }

  for (const emp of recentEmployees) {
    employeeActivities.push({
      id: `emp-account-${emp._id}`,
      type: "account",
      actorName: emp.name || emp.username || "Employee",
      actorAvatar: emp.avatar || "",
      action: emp.isActive ? "account active" : "account inactive",
      target: emp.jobTitle || emp.department || "Employee",
      details: `${emp.department || "General"} • ${emp.role}`,
      timestamp: emp.updatedAt || emp.createdAt,
    });
  }

  employeeActivities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  const activeProjectsCount = projectProgress.filter((p) => {
    const s = (p.status || "").toUpperCase();
    return s === "ACTIVE" || s === "IN_PROGRESS";
  }).length;

  const invitationStats = {
    total: invitationsList.length,
    pending: invitationsList.filter((i) => i.status === "pending").length,
    accepted: invitationsList.filter((i) => i.status === "accepted").length,
    revoked: invitationsList.filter((i) => i.status === "revoked" || i.status === "expired").length,
  };

  const orgSettings = await getOrganizationSettingsData();

  return {
    summary: {
      totalEmployees,
      activeEmployees,
      inactiveEmployees,
      totalProjects: projectProgress.length,
      activeProjects: activeProjectsCount,
      totalTasks: tasks.length,
      completedTasks,
      pendingTasks,
      overdueTasks,
      invitationStats,
    },
    orgSettings,
    invitationStats,
    taskVelocityChart: buildTaskVelocityBuckets(tasks),
    recentEmployeeActivities: employeeActivities.slice(0, 8),
    recentTaskActivities: recentLogsResult.logs,
    projectProgress: projectProgress.slice(0, 8),
    employeeWorkload: employeeWorkload.slice(0, 10),
    upcomingDeadlines: upcomingDeadlines.slice(0, 8),
  };
};

/**
 * Build organization-wide Admin Dashboard payload (Admin role only).
 */
export const buildAdminOrganizationDashboard = async (adminUser) => {
  const managerBase = await buildManagerDashboardData(adminUser);

  const [
    totalUsers,
    activeUsers,
    inactiveUsers,
    totalAdmins,
    totalManagers,
    totalMembers,
    systemActivitiesResult,
  ] = await Promise.all([
    UserModel.countDocuments({ approvalStatus: { $ne: "revoked" } }),
    UserModel.countDocuments({ isActive: true, approvalStatus: { $ne: "revoked" } }),
    UserModel.countDocuments({ isActive: false, approvalStatus: { $ne: "revoked" } }),
    UserModel.countDocuments({ role: "admin" }),
    UserModel.countDocuments({ role: "manager" }),
    UserModel.countDocuments({ role: "member" }),
    getAdminSystemActivityLogs({ page: 1, limit: 10 }),
  ]);

  return {
    ...managerBase,
    summary: {
      ...managerBase.summary,
      totalUsers,
      activeUsers,
      inactiveUsers,
      totalAdmins,
      totalManagers,
      totalMembers,
    },
    recentSystemActivities: systemActivitiesResult.logs || [],
  };
};

/**
 * Retrieve projects for Admin/Manager monitoring console strictly within requester scope.
 */
export const getScopedAdminProjects = async (user, queryParams = {}) => {
  const { search = "", status = "ALL", page, limit } = queryParams;
  const scope = await resolveAccessibleScope(user);
  const { pageNum, limitNum, skip } = parsePagination({ page, limit });

  const andConditions = [];
  if (!scope.isAdmin && scope.projectQuery) {
    andConditions.push(scope.projectQuery);
  }
  if (status && status !== "ALL") {
    andConditions.push({
      status: { $regex: new RegExp(`^${escapeRegex(status.trim())}$`, "i") },
    });
  }
  if (search && search.trim()) {
    const s = escapeRegex(search.trim());
    andConditions.push({
      $or: [
        { name: { $regex: s, $options: "i" } },
        { category: { $regex: s, $options: "i" } },
        { description: { $regex: s, $options: "i" } },
      ],
    });
  }

  const query = andConditions.length > 0 ? { $and: andConditions } : {};

  const [total, rawProjects] = await Promise.all([
    ProjectModel.countDocuments(query),
    ProjectModel.find(query)
      .populate("manager", "name email avatar username jobTitle")
      .populate("owner", "name email avatar username jobTitle")
      .populate("members.user", "name email avatar username jobTitle")
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limitNum),
  ]);

  const enriched = await buildProjectProgressList(rawProjects.map((p) => (p.toJSON ? p.toJSON() : p)));

  return {
    projects: enriched,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.max(1, Math.ceil(total / limitNum)),
  };
};

/**
 * Retrieve tasks for Admin/Manager monitoring console strictly within requester scope.
 */
export const getScopedAdminTasks = async (user, queryParams = {}) => {
  const { search = "", status = "ALL", priority = "ALL", page, limit } = queryParams;
  const scope = await resolveAccessibleScope(user);
  const { pageNum, limitNum, skip } = parsePagination({ page, limit });

  const andConditions = [];
  if (!scope.isAdmin && scope.taskScopeCondition) {
    andConditions.push(scope.taskScopeCondition);
  }
  if (status && status !== "ALL" && status !== "OVERDUE") {
    andConditions.push({
      status: { $regex: new RegExp(`^${escapeRegex(status.trim())}$`, "i") },
    });
  }
  if (priority && priority !== "ALL") {
    andConditions.push({
      priority: { $regex: new RegExp(`^${escapeRegex(priority.trim())}$`, "i") },
    });
  }
  if (search && search.trim()) {
    const s = escapeRegex(search.trim());
    andConditions.push({
      $or: [
        { title: { $regex: s, $options: "i" } },
        { description: { $regex: s, $options: "i" } },
        { projectName: { $regex: s, $options: "i" } },
        { assignedTo: { $regex: s, $options: "i" } },
      ],
    });
  }

  const query = andConditions.length > 0 ? { $and: andConditions } : {};

  const [total, tasks] = await Promise.all([
    TaskModel.countDocuments(query),
    TaskModel.find(query)
      .populate("project", "name key color status manager owner members")
      .populate("creator", "name email avatar username jobTitle")
      .populate("assignees", "name email avatar username jobTitle role")
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limitNum),
  ]);

  return {
    tasks,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.max(1, Math.ceil(total / limitNum)),
  };
};

const isDbConnected = () => mongoose.connection?.readyState === 1;

const cloneDefaultMatrix = () =>
  JSON.parse(JSON.stringify(DEFAULT_ROLE_PERMISSIONS_MATRIX));

let unitTestFallbackPermissions = cloneDefaultMatrix();

/**
 * Record an immutable persistent audit trail event in SystemAuditLogModel.
 */
export const recordSystemAuditLog = async ({
  actor = null,
  action,
  resource,
  category = "General",
  details = "",
  metadata = {},
}) => {
  try {
    if (!isDbConnected() || !action || !resource) return null;
    return await SystemAuditLogModel.create({
      actor: actor?._id || actor?.id || null,
      actorName: actor?.name || actor?.username || "System",
      actorAvatar: actor?.avatar || "",
      action,
      resource,
      category,
      details,
      metadata,
      timestamp: new Date(),
    });
  } catch (err) {
    console.error("Failed to record system audit log:", err.message);
    return null;
  }
};

/**
 * Retrieve persistent Organization & System settings (auto-initializing singleton doc when DB connected).
 */
export const getOrganizationSettingsData = async () => {
  if (!isDbConnected()) {
    return JSON.parse(JSON.stringify(DEFAULT_ORG_SETTINGS));
  }

  let doc = await OrganizationSettingsModel.findOne({ key: "default" }).lean();
  if (!doc) {
    doc = await OrganizationSettingsModel.create({ key: "default" });
    doc = doc.toObject();
  }
  return {
    orgName: doc.orgName || DEFAULT_ORG_SETTINGS.orgName,
    domain: doc.domain || DEFAULT_ORG_SETTINGS.domain,
    timezone: doc.timezone || DEFAULT_ORG_SETTINGS.timezone,
    enforce2FA:
      doc.enforce2FA !== undefined ? Boolean(doc.enforce2FA) : DEFAULT_ORG_SETTINGS.enforce2FA,
    sessionTimeout: doc.sessionTimeout || DEFAULT_ORG_SETTINGS.sessionTimeout,
    retentionDays: doc.retentionDays || DEFAULT_ORG_SETTINGS.retentionDays,
    storageQuotaBytes:
      Number(doc.storageQuotaBytes) || DEFAULT_ORG_SETTINGS.storageQuotaBytes,
    departments:
      Array.isArray(doc.departments) && doc.departments.length > 0
        ? doc.departments
        : DEFAULT_ORG_SETTINGS.departments,
    updatedAt: doc.updatedAt || null,
  };
};

/**
 * Persist Organization & System settings into MongoDB.
 */
export const updateOrganizationSettingsData = async (adminUser, updates = {}) => {
  const allowedFields = {};
  if (typeof updates.orgName === "string" && updates.orgName.trim()) {
    allowedFields.orgName = updates.orgName.trim();
  }
  if (typeof updates.domain === "string" && updates.domain.trim()) {
    allowedFields.domain = updates.domain.trim();
  }
  if (typeof updates.timezone === "string" && updates.timezone.trim()) {
    allowedFields.timezone = updates.timezone.trim();
  }
  if (updates.enforce2FA !== undefined) {
    allowedFields.enforce2FA = Boolean(updates.enforce2FA);
  }
  if (typeof updates.sessionTimeout === "string" && updates.sessionTimeout.trim()) {
    allowedFields.sessionTimeout = updates.sessionTimeout.trim();
  }
  if (typeof updates.retentionDays === "string" && updates.retentionDays.trim()) {
    allowedFields.retentionDays = updates.retentionDays.trim();
  }
  if (updates.storageQuotaBytes !== undefined && Number(updates.storageQuotaBytes) > 0) {
    allowedFields.storageQuotaBytes = Number(updates.storageQuotaBytes);
  }
  if (Array.isArray(updates.departments) && updates.departments.length > 0) {
    allowedFields.departments = updates.departments;
  }
  if (adminUser?._id || adminUser?.id) {
    allowedFields.updatedBy = adminUser._id || adminUser.id;
  }

  if (!isDbConnected()) {
    return {
      ...DEFAULT_ORG_SETTINGS,
      ...allowedFields,
    };
  }

  const doc = await OrganizationSettingsModel.findOneAndUpdate(
    { key: "default" },
    { $set: allowedFields, $setOnInsert: { key: "default" } },
    { new: true, upsert: true }
  ).lean();

  await recordSystemAuditLog({
    actor: adminUser,
    action: "updated organization settings",
    resource: doc.orgName || DEFAULT_ORG_SETTINGS.orgName,
    category: "Settings",
    metadata: { fields: Object.keys(allowedFields) },
  });

  return getOrganizationSettingsData();
};

/**
 * Export full sanitized workspace archive JSON snapshot.
 */
export const buildWorkspaceArchiveExport = async () => {
  const [settings, permissions, users, projects, tasks, invitations, systemLogs, taskLogs, auditLogs] =
    await Promise.all([
      getOrganizationSettingsData(),
      getRolePermissionsMatrix(),
      UserModel.find().select("-password -refreshToken -resetPasswordToken -resetPasswordExpires").lean(),
      ProjectModel.find().lean(),
      TaskModel.find().lean(),
      Invitation.find().select("-tokenHash").lean(),
      SystemAuditLogModel.find().sort({ timestamp: -1 }).limit(500).lean(),
      TaskLogModel.find().sort({ timestamp: -1 }).limit(500).lean(),
      AuditLogModel.find().sort({ timestamp: -1 }).limit(500).lean(),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    settings,
    permissions,
    counts: {
      users: users.length,
      projects: projects.length,
      tasks: tasks.length,
      invitations: invitations.length,
      systemLogs: systemLogs.length,
      taskLogs: taskLogs.length,
      deletionAuditLogs: auditLogs.length,
    },
    data: {
      users,
      projects,
      tasks,
      invitations,
      systemLogs,
      taskLogs,
      deletionAuditLogs: auditLogs,
    },
  };
};

/**
 * Retrieve persistent Role Permissions Matrix from MongoDB.
 */
export const getRolePermissionsMatrix = async () => {
  if (!isDbConnected()) {
    return JSON.parse(JSON.stringify(unitTestFallbackPermissions));
  }

  const existing = await RolePermissionModel.find().lean();
  const matrix = cloneDefaultMatrix();

  if (existing.length === 0) {
    await RolePermissionModel.insertMany(
      Object.entries(matrix).map(([role, permissions]) => ({ role, permissions }))
    ).catch(() => null);
    return matrix;
  }

  for (const row of existing) {
    if (row.role && row.permissions && matrix[row.role]) {
      matrix[row.role] = {
        ...matrix[row.role],
        ...row.permissions,
      };
    }
  }
  return matrix;
};

/**
 * Persist a role permission update into MongoDB and record a Security audit event.
 */
export const updateRolePermissionMatrix = async (
  role,
  permissionKey,
  value,
  actor = null
) => {
  const matrix = await getRolePermissionsMatrix();
  if (!matrix[role]) {
    const err = new Error(`Invalid role '${role}'`);
    err.statusCode = 400;
    throw err;
  }
  if (role === "Admin") {
    const err = new Error("Admin permissions cannot be modified.");
    err.statusCode = 400;
    throw err;
  }
  if (!(permissionKey in matrix[role])) {
    const err = new Error(`Invalid permission key '${permissionKey}'`);
    err.statusCode = 400;
    throw err;
  }

  const boolVal = Boolean(value);
  matrix[role][permissionKey] = boolVal;

  if (!isDbConnected()) {
    unitTestFallbackPermissions[role][permissionKey] = boolVal;
    return JSON.parse(JSON.stringify(unitTestFallbackPermissions));
  }

  await RolePermissionModel.findOneAndUpdate(
    { role },
    {
      $set: {
        role,
        [`permissions.${permissionKey}`]: boolVal,
        updatedBy: actor?._id || actor?.id || null,
      },
    },
    { new: true, upsert: true }
  );

  await recordSystemAuditLog({
    actor,
    action: `${boolVal ? "enabled" : "disabled"} ${permissionKey} for ${role}`,
    resource: permissionKey,
    category: "Security",
    metadata: { role, permissionKey, value: boolVal },
  });

  return matrix;
};

/**
 * Retrieve permitted projects and tasks assigned to / created by a specific employee.
 * Respects requester scope so Managers only see shared/permitted projects & tasks.
 */
export const getScopedEmployeeWorkOverview = async (targetUserId, requester) => {
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    return { projects: [], tasks: [] };
  }

  const scope = await resolveAccessibleScope(requester);
  const memberMatch = {
    $or: [
      { manager: targetUserId },
      { owner: targetUserId },
      { "members.user": targetUserId },
      { members: targetUserId },
    ],
  };

  const projectQuery = scope.isAdmin
    ? memberMatch
    : { $and: [scope.projectQuery, memberMatch] };

  const taskParticipantMatch = {
    $or: [{ assignees: targetUserId }, { creator: targetUserId }],
  };

  const taskQuery = scope.isAdmin
    ? taskParticipantMatch
    : { $and: [scope.taskScopeCondition, taskParticipantMatch] };

  const [projects, tasks] = await Promise.all([
    ProjectModel.find(projectQuery)
      .select("name key status color category dueDate")
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean(),
    TaskModel.find(taskQuery)
      .populate("project", "name key color")
      .select("title status priority dueDate project projectName updatedAt")
      .sort({ updatedAt: -1 })
      .limit(30)
      .lean(),
  ]);

  const todayStart = getStartOfToday();
  const projectsWithStats = await buildProjectProgressList(projects);
  const formattedTasks = tasks.map((t) => ({
    id: t._id,
    _id: t._id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    dueDate: t.dueDate,
    projectName: t.project?.name || t.projectName || "Individual Task",
    isOverdue: !isCompletedTaskStatus(t.status) && calculateDaysOverdue(t.dueDate, todayStart) > 0,
  }));

  return {
    projects: projectsWithStats,
    tasks: formattedTasks,
  };
};

/**
 * Safely record a non-blocking task activity log without failing primary mutations.
 */
export const recordTaskActivityLog = async ({
  action,
  task,
  project = null,
  previousStatus = "",
  newStatus = "",
  previousPriority = "",
  newPriority = "",
  details = "",
  user,
}) => {
  try {
    if (!task?._id || !user?._id) return null;
    const isCustomMock = TaskLogModel.create !== mongoose.Model.create;
    if (mongoose.connection?.readyState !== 1 && !isCustomMock) {
      return null;
    }

    return await TaskLogModel.create({
      action,
      taskId: task._id,
      taskTitle: task.title || "Untitled Task",
      projectId: project?._id || task.project?._id || task.project || null,
      projectName: project?.name || task.project?.name || task.projectName || "Individual Task",
      previousStatus,
      newStatus,
      previousPriority,
      newPriority,
      details,
      performedBy: user._id,
      performedByName: user.name || user.username || "Team Member",
      performedByEmail: user.email || "",
      timestamp: new Date(),
    });
  } catch (err) {
    console.error("recordTaskActivityLog non-fatal error:", err.message);
    return null;
  }
};

/**
 * Retrieve consolidated system activity & audit logs for Administrators.
 * Combines immutable SystemAuditLogModel, AuditLogModel, and TaskLogModel entries,
 * with server-side category & search filtering.
 */
export const getAdminSystemActivityLogs = async (queryParams = {}) => {
  const { search = "", category = "ALL", page, limit } = queryParams;
  const { pageNum, limitNum } = parsePagination({ page, limit });

  const formatNormalizedAudit = (a) => {
    const ts = a.timestamp || a.createdAt || new Date();
    return {
      ...a,
      id: `audit-${a._id}`,
      user: a.deletedBy?.name || a.deletedByName || "Administrator",
      userAvatar: a.deletedBy?.avatar || "",
      action: a.reason ? `deleted task (${a.reason})` : "deleted task",
      resource: a.taskTitle || a.action || "Task",
      category: "Tasks",
      rawTimestamp: ts,
      timestamp: new Date(ts).toISOString(),
    };
  };

  if (!isDbConnected()) {
    const [auditCount, auditLogs] = await Promise.all([
      AuditLogModel.countDocuments(),
      AuditLogModel.find()
        .populate("deletedBy", "name email avatar username")
        .sort({ timestamp: -1 })
        .limit(limitNum)
        .lean(),
    ]);
    return {
      logs: auditLogs.map(formatNormalizedAudit),
      total: auditCount,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(auditCount / limitNum)),
    };
  }

  const [systemLogsRes, auditLogsRes, taskLogsRes] = await Promise.allSettled([
    SystemAuditLogModel.find()
      .populate("actor", "name email avatar username")
      .sort({ timestamp: -1 })
      .limit(100)
      .lean(),
    AuditLogModel.find()
      .populate("deletedBy", "name email avatar username")
      .sort({ timestamp: -1 })
      .limit(100)
      .lean(),
    TaskLogModel.find()
      .populate("performedBy", "name email avatar username")
      .sort({ timestamp: -1 })
      .limit(100)
      .lean(),
  ]);

  const combined = [];

  if (systemLogsRes.status === "fulfilled") {
    for (const sl of systemLogsRes.value) {
      const ts = sl.timestamp || sl.createdAt || new Date();
      combined.push({
        id: `syslog-${sl._id}`,
        user: sl.actor?.name || sl.actorName || "Administrator",
        userAvatar: sl.actor?.avatar || sl.actorAvatar || "",
        action: sl.action,
        resource: sl.resource,
        category: sl.category || "General",
        details: sl.details || "",
        rawTimestamp: ts,
        timestamp: new Date(ts).toISOString(),
      });
    }
  }

  if (auditLogsRes.status === "fulfilled") {
    for (const a of auditLogsRes.value) {
      combined.push(formatNormalizedAudit(a));
    }
  }

  if (taskLogsRes.status === "fulfilled") {
    for (const tl of taskLogsRes.value) {
      const ts = tl.timestamp || tl.createdAt || new Date();
      let actionLabel = "updated task";
      if (tl.action === "TASK_CREATED") actionLabel = "created task";
      else if (tl.action === "TASK_STATUS_CHANGED") {
        actionLabel = tl.newStatus
          ? `moved task to ${tl.newStatus}`
          : "changed task status";
      } else if (tl.action === "TASK_PRIORITY_CHANGED") {
        actionLabel = "changed task priority";
      } else if (tl.action === "TASK_ASSIGNED") {
        actionLabel = "reassigned task";
      } else if (tl.action === "SUBTASK_TOGGLED") {
        actionLabel = "updated subtask in";
      } else if (tl.action === "TASK_DELETED") {
        actionLabel = "deleted task";
      }

      combined.push({
        id: `tlog-${tl._id}`,
        user: tl.performedBy?.name || tl.performedByName || "Team Member",
        userAvatar: tl.performedBy?.avatar || "",
        action: actionLabel,
        resource: tl.taskTitle || "Task",
        category: "Tasks",
        rawTimestamp: ts,
        timestamp: new Date(ts).toISOString(),
      });
    }
  }

  let filtered = combined;
  if (category && category !== "ALL") {
    const targetCat = String(category).toLowerCase();
    filtered = filtered.filter((item) => String(item.category || "").toLowerCase() === targetCat);
  }
  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    filtered = filtered.filter(
      (item) =>
        String(item.user || "").toLowerCase().includes(q) ||
        String(item.action || "").toLowerCase().includes(q) ||
        String(item.resource || "").toLowerCase().includes(q)
    );
  }

  filtered.sort((a, b) => new Date(b.rawTimestamp) - new Date(a.rawTimestamp));

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const safePage = Math.min(pageNum, totalPages);
  const start = (safePage - 1) * limitNum;

  return {
    logs: filtered.slice(start, start + limitNum),
    total,
    page: safePage,
    limit: limitNum,
    totalPages,
  };
};


