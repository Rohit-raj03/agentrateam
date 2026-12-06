import { formatDateForInput } from "../../../shared/utils/formatDate.js";
import {
  getEntityId,
  getPersonalizedDashboardTasks,
  isTaskCompleted,
} from "../../tasks/utils/taskHelpers.js";

/**
 * Determine whether a non-completed task is overdue relative to today's YYYY-MM-DD key.
 */
export const isTaskOverdue = (task, todayStr = formatDateForInput(new Date())) => {
  if (!task || isTaskCompleted(task) || !task.dueDate) return false;
  const dueStr = formatDateForInput(task.dueDate);
  return Boolean(dueStr && dueStr < todayStr);
};

/**
 * Determine whether a non-completed task is due today.
 */
export const isTaskDueToday = (task, todayStr = formatDateForInput(new Date())) => {
  if (!task || isTaskCompleted(task) || !task.dueDate) return false;
  const dueStr = formatDateForInput(task.dueDate);
  return Boolean(dueStr && dueStr === todayStr);
};

/**
 * Safe percentage calculation guarding against division by zero.
 */
export const calcPercent = (part, total) =>
  total === 0 ? 0 : Math.round((part / total) * 100);

/**
 * Compute dynamic project status breakdown for the Total Projects KPI card.
 */
export const computeProjectMetrics = (
  projects = [],
  summary = null,
  todayStr = formatDateForInput(new Date())
) => {
  const list = Array.isArray(projects) ? projects : [];
  if (list.length === 0 && summary) {
    const total = Number(summary.myTotalProjects) || 0;
    const active = Math.min(total, Number(summary.myActiveProjects) || 0);
    const completed = Math.max(0, total - active);
    return {
      totalProjects: total,
      completedProjects: completed,
      activeProjects: active,
      overdueProjects: 0,
      projectDonePercent: calcPercent(completed, total),
    };
  }

  let completedProjects = 0;
  let overdueProjects = 0;
  let activeProjects = 0;

  for (const project of list) {
    const status = (project?.status || "").toUpperCase();
    const isCompletedStatus = status === "COMPLETED" || status === "DONE";
    const isCompletedByTasks =
      Number(project?.tasksCount) > 0 &&
      Number(project?.completedTasksCount) >= Number(project?.tasksCount) &&
      Number(project?.progress) >= 100;

    if (isCompletedStatus || isCompletedByTasks) {
      completedProjects += 1;
      continue;
    }

    const rawDue = project?.dueDate || project?.endDate || project?.end_date;
    const dueStr = rawDue ? formatDateForInput(rawDue) : "";
    if (dueStr && dueStr < todayStr && status !== "ARCHIVED") {
      overdueProjects += 1;
      continue;
    }

    activeProjects += 1;
  }

  const totalProjects = list.length;

  return {
    totalProjects,
    completedProjects,
    activeProjects,
    overdueProjects,
    projectDonePercent: calcPercent(completedProjects, totalProjects),
  };
};

/**
 * Compute dynamic personal task categories and KPI counts from live tasks + summary fallback.
 */
export const computeTaskMetrics = ({
  allTasks = [],
  user = null,
  summary = null,
  tasksLoading = false,
  dueTodayFallback = null,
  overdueFallback = null,
}) => {
  const todayStr = formatDateForInput(new Date());
  const myTasks = getPersonalizedDashboardTasks(allTasks, user);
  const useLiveTasks = myTasks.length > 0 || !tasksLoading;

  if (!useLiveTasks && summary) {
    const totalTasks = Number(summary.myTotalTasks) || 0;
    const completedTasks = Number(summary.myCompletedTasks) || 0;
    const overdueCount = Number(summary.myOverdueTasks) || 0;
    const pendingCount = Number(summary.myPendingTasks) || Math.max(0, totalTasks - completedTasks);
    const inProgressAndTodoCount = Math.max(0, pendingCount - overdueCount);
    const dueTodayCount = Number(summary.tasksDueToday) || 0;

    return {
      todayStr,
      myTasks: [],
      categorized: {
        ALL: [],
        IN_PROGRESS: [],
        OVERDUE: Array.isArray(overdueFallback) ? overdueFallback : [],
        DUE_TODAY: Array.isArray(dueTodayFallback) ? dueTodayFallback : [],
        COMPLETED: [],
      },
      totalTasks,
      completedTasks,
      inProgressAndTodoCount,
      overdueCount,
      dueTodayCount,
      pendingCount,
      taskDonePercent: calcPercent(completedTasks, totalTasks),
    };
  }

  const completedList = [];
  const overdueList = [];
  const inProgressAndTodoList = [];
  const dueTodayList = [];

  for (const task of myTasks) {
    if (isTaskCompleted(task)) {
      completedList.push(task);
      continue;
    }

    if (isTaskOverdue(task, todayStr)) {
      overdueList.push(task);
    } else {
      inProgressAndTodoList.push(task);
      if (isTaskDueToday(task, todayStr)) {
        dueTodayList.push(task);
      }
    }
  }

  const totalTasks = myTasks.length;
  const completedTasks = completedList.length;
  const inProgressAndTodoCount = inProgressAndTodoList.length;
  const overdueCount = overdueList.length;
  const pendingCount = inProgressAndTodoCount + overdueCount;

  return {
    todayStr,
    myTasks,
    categorized: {
      ALL: myTasks,
      IN_PROGRESS: inProgressAndTodoList,
      OVERDUE: overdueList,
      DUE_TODAY: dueTodayList,
      COMPLETED: completedList,
    },
    totalTasks,
    completedTasks,
    inProgressAndTodoCount,
    overdueCount,
    dueTodayCount: dueTodayList.length,
    pendingCount,
    taskDonePercent: calcPercent(completedTasks, totalTasks),
  };
};

/**
 * Filter projects where the logged-in user has write permission to create tasks.
 */
export const getWritableUserProjects = (projects = [], user = null) => {
  const currentUserId = getEntityId(user);
  const isPlatformAdmin = (user?.role || "").toLowerCase() === "admin";

  return (Array.isArray(projects) ? projects : []).filter((p) => {
    if (isPlatformAdmin) return true;
    const member = (p.members || []).find((m) => getEntityId(m) === currentUserId);
    if (!member) return true;
    return (member.role || "").toLowerCase() !== "viewer";
  });
};
