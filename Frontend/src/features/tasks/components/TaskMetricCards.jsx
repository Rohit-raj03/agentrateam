import React from "react";
import { Star, FileText, ClipboardCheck } from "lucide-react";
import { Card } from "../../../shared/components/ui/Card.jsx";
import { useTasks } from "../hooks/useTasks.js";
import { useProjects } from "../../projects/hooks/useProjects.js";
import { useAuth } from "../../auth/hooks/useAuth.js";
import {
  getPersonalizedDashboardTasks,
  isTaskCompleted,
} from "../utils/taskHelpers.js";
import { formatDateForInput } from "../../../shared/utils/formatDate.js";

/**
 * Feature Component: TaskMetricCards
 * Displays strictly personal KPI metrics for the authenticated user
 * (regardless of whether the user's system role is admin, manager, or member).
 */
export const TaskMetricCards = ({ summary = null }) => {
  const { user } = useAuth();
  const { allTasks = [] } = useTasks();
  const { allProjects = [] } = useProjects();

  const myTasks = getPersonalizedDashboardTasks(allTasks, user);
  const todayStr = formatDateForInput(new Date());

  const fallbackCompleted = myTasks.filter(isTaskCompleted).length;
  const fallbackActive = myTasks.filter((t) => !isTaskCompleted(t)).length;
  const fallbackOverdue = myTasks.filter((t) => {
    if (isTaskCompleted(t) || !t.dueDate) return false;
    return formatDateForInput(t.dueDate) < todayStr;
  }).length;
  const fallbackDueToday = myTasks.filter((t) => {
    if (isTaskCompleted(t) || !t.dueDate) return false;
    return formatDateForInput(t.dueDate) === todayStr;
  }).length;

  const completedTasksCount = summary?.myCompletedTasks ?? fallbackCompleted;
  const totalTasksCount = summary?.myTotalTasks ?? myTasks.length;
  const activeTasksCount = summary?.myPendingTasks ?? fallbackActive;
  const overdueTasksCount = summary?.myOverdueTasks ?? fallbackOverdue;
  const dueTodayCount = summary?.tasksDueToday ?? fallbackDueToday;

  const myProjectsCount = summary?.myTotalProjects ?? allProjects.length;
  const myActiveProjectsCount =
    summary?.myActiveProjects ??
    allProjects.filter((p) => {
      const s = (p.status || "").toUpperCase();
      return s === "ACTIVE" || s === "IN_PROGRESS" || s === "PLANNING";
    }).length;

  const metrics = [
    {
      id: "task-completed",
      title: "Completed",
      value: String(completedTasksCount).padStart(2, "0"),
      growth: `${completedTasksCount} of ${totalTasksCount}`,
      subtext:
        totalTasksCount > 0
          ? `${Math.round((completedTasksCount / totalTasksCount) * 100)}% done`
          : "tasks done",
      icon: Star,
      strokeColor: "#7064F6",
      fillColor: "rgba(112, 100, 246, 0.08)",
      sparklinePoints:
        "M 0 35 C 15 32, 25 36, 40 22 C 55 10, 65 30, 80 18 C 95 6, 110 22, 130 12 L 130 45 L 0 45 Z",
      sparklineLine:
        "M 0 35 C 15 32, 25 36, 40 22 C 55 10, 65 30, 80 18 C 95 6, 110 22, 130 12",
    },
    {
      id: "new-task",
      title: "Active Tasks",
      value: String(activeTasksCount).padStart(2, "0"),
      growth:
        overdueTasksCount > 0
          ? `${overdueTasksCount} overdue`
          : `${dueTodayCount} due today`,
      subtext:
        dueTodayCount > 0 && overdueTasksCount > 0
          ? `${dueTodayCount} due today`
          : "assigned",
      icon: FileText,
      strokeColor: "#00C2FF",
      fillColor: "rgba(0, 194, 255, 0.08)",
      sparklinePoints:
        "M 0 30 C 15 32, 30 18, 45 28 C 60 36, 75 12, 90 20 C 105 28, 115 14, 130 8 L 130 45 L 0 45 Z",
      sparklineLine:
        "M 0 30 C 15 32, 30 18, 45 28 C 60 36, 75 12, 90 20 C 105 28, 115 14, 130 8",
    },
    {
      id: "project-done",
      title: "Active Projects",
      value: String(myActiveProjectsCount).padStart(2, "0"),
      growth: `${myProjectsCount} total`,
      subtext: "in workspace",
      icon: ClipboardCheck,
      strokeColor: "#FF7675",
      fillColor: "rgba(255, 118, 117, 0.08)",
      sparklinePoints:
        "M 0 32 C 15 30, 30 35, 45 22 C 60 10, 75 28, 90 14 C 105 4, 120 18, 130 10 L 130 45 L 0 45 Z",
      sparklineLine:
        "M 0 32 C 15 30, 30 35, 45 22 C 60 10, 75 28, 90 14 C 105 4, 120 18, 130 10",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {metrics.map((m) => {
        const Icon = m.icon;
        return (
          <Card
            key={m.id}
            className="p-5 rounded-3xl flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full border border-slate-200/80 flex items-center justify-center text-slate-400 shrink-0">
                  <Icon size={15} strokeWidth={1.8} />
                </div>
                <span className="text-[13px] font-semibold text-slate-500 truncate">
                  {m.title}
                </span>
              </div>
              <span className="text-2xl font-bold text-slate-900 shrink-0 tabular-nums">
                {m.value}
              </span>
            </div>

            <div className="flex items-end justify-between gap-3 mt-5">
              <div className="w-24 sm:w-28 h-10 shrink-0">
                <svg
                  viewBox="0 0 130 45"
                  className="w-full h-full overflow-visible"
                >
                  <path d={m.sparklinePoints} fill={m.fillColor} />
                  <path
                    d={m.sparklineLine}
                    fill="none"
                    stroke={m.strokeColor}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <div className="text-right min-w-0">
                <span className="text-xs font-bold text-slate-900 block whitespace-nowrap">
                  {m.growth}
                </span>
                <span className="text-[11px] text-slate-400 mt-0.5 block whitespace-nowrap">
                  {m.subtext}
                </span>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
};
