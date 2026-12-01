import React, { useState, useMemo } from "react";
import { useDispatch } from "react-redux";
import {
  Clock,
  FolderKanban,
  ListChecks,
  CheckCircle2,
  AlertCircle,
  CircleDot,
  ChevronRight,
} from "lucide-react";
import { Card } from "../../../shared/components/ui/Card.jsx";
import { Badge } from "../../../shared/components/ui/Badge.jsx";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { useTasks } from "../hooks/useTasks.js";
import { useAuth } from "../../auth/hooks/useAuth.js";
import { formatDate, formatDateForInput } from "../../../shared/utils/formatDate.js";
import { openTaskOverview } from "../store/taskSlice.js";
import {
  getPersonalizedDashboardTasks,
  isTaskCompleted,
} from "../utils/taskHelpers.js";

/**
 * Feature Component: TaskRecentList
 * Minimal, compact feed of personalized tasks for the logged-in user with live counts
 * across All Mine, Due Today, Overdue, and Completed. Clicking any task opens Task Overview.
 */
export const TaskRecentList = ({ dueTodayTasks = null, overdueTasks = null }) => {
  const dispatch = useDispatch();
  const { user } = useAuth();
  const { allTasks = [], loading } = useTasks();
  const [activeFilter, setActiveFilter] = useState("ALL");

  const myTasks = useMemo(
    () => getPersonalizedDashboardTasks(allTasks, user),
    [allTasks, user]
  );

  const todayStr = formatDateForInput(new Date());

  const categorized = useMemo(() => {
    const dueTodayFromRedux = myTasks.filter(
      (t) => !isTaskCompleted(t) && t.dueDate && formatDateForInput(t.dueDate) === todayStr
    );
    const overdueFromRedux = myTasks.filter(
      (t) => !isTaskCompleted(t) && t.dueDate && formatDateForInput(t.dueDate) < todayStr
    );
    const completed = myTasks.filter(isTaskCompleted);

    const dueToday =
      myTasks.length > 0
        ? dueTodayFromRedux
        : Array.isArray(dueTodayTasks)
        ? dueTodayTasks
        : [];
    const overdue =
      myTasks.length > 0
        ? overdueFromRedux
        : Array.isArray(overdueTasks)
        ? overdueTasks
        : [];

    return {
      ALL: myTasks,
      DUE_TODAY: dueToday,
      OVERDUE: overdue,
      COMPLETED: completed,
    };
  }, [myTasks, dueTodayTasks, overdueTasks, todayStr]);

  const tabs = [
    { id: "ALL", label: "All Mine", count: categorized.ALL.length },
    { id: "DUE_TODAY", label: "Due Today", count: categorized.DUE_TODAY.length },
    { id: "OVERDUE", label: "Overdue", count: categorized.OVERDUE.length },
    { id: "COMPLETED", label: "Completed", count: categorized.COMPLETED.length },
  ];

  const displayedTasks = categorized[activeFilter] || categorized.ALL;
  const recentTasks = displayedTasks.slice(0, 6);

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-bold text-slate-900 tracking-tight">
            Assigned &amp; Recent Tasks
          </h3>
          <span className="text-xs font-semibold text-slate-400">
            ({displayedTasks.length})
          </span>
        </div>

        <div className="flex items-center gap-1 bg-slate-100/80 p-0.5 rounded-xl text-[11px] font-semibold overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                activeFilter === tab.id
                  ? "bg-white text-slate-900 shadow-2xs font-bold"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] tabular-nums ${
                  activeFilter === tab.id ? "text-primary" : "text-slate-400"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {loading && myTasks.length === 0 ? (
        <Card className="p-5 text-center text-xs text-slate-400 rounded-2xl">
          Loading your tasks from server...
        </Card>
      ) : recentTasks.length > 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100/90 shadow-2xs divide-y divide-slate-100 overflow-hidden">
          {recentTasks.map((t) => {
            const taskId = t.id || t._id;
            const isDone = isTaskCompleted(t);
            const isOverdue =
              !isDone && t.dueDate && formatDateForInput(t.dueDate) < todayStr;
            const subtasks = Array.isArray(t.subtasks) ? t.subtasks : [];
            const completedSubtasks = subtasks.filter((s) => s.completed).length;
            const progress =
              t.progress !== undefined
                ? t.progress
                : isDone
                ? 100
                : subtasks.length > 0
                ? Math.round((completedSubtasks / subtasks.length) * 100)
                : 0;

            const statusLabel = isDone
              ? "Done"
              : isOverdue
              ? "Overdue"
              : (t.status || "In Progress").replace(/_/g, " ");

            const statusIconBg = isDone
              ? "bg-emerald-50 text-emerald-600"
              : isOverdue
              ? "bg-rose-50 text-rose-600"
              : "bg-indigo-50 text-primary";

            const progressBarColor = isDone
              ? "bg-emerald-500"
              : isOverdue
              ? "bg-rose-500"
              : "bg-primary";

            return (
              <div
                key={taskId}
                role="button"
                tabIndex={0}
                onClick={() => taskId && dispatch(openTaskOverview(t))}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && taskId) {
                    e.preventDefault();
                    dispatch(openTaskOverview(t));
                  }
                }}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${statusIconBg}`}
                    title={statusLabel}
                  >
                    {isDone ? (
                      <CheckCircle2 size={15} strokeWidth={2.2} />
                    ) : isOverdue ? (
                      <AlertCircle size={15} strokeWidth={2.2} />
                    ) : (
                      <CircleDot size={15} strokeWidth={2.2} />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <h4 className="text-[13px] font-semibold text-slate-900 truncate group-hover:text-primary transition-colors">
                        {t.title}
                      </h4>
                      {t.priority && (
                        <Badge
                          variant={
                            t.priority === "URGENT" || t.priority === "HIGH"
                              ? "danger"
                              : "default"
                          }
                        >
                          {t.priority}
                        </Badge>
                      )}
                      <span
                        className={`hidden sm:inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-md capitalize shrink-0 ${
                          isDone
                            ? "bg-emerald-50 text-emerald-700"
                            : isOverdue
                            ? "bg-rose-50 text-rose-600"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {statusLabel.toLowerCase()}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400 mt-0.5">
                      <span className="inline-flex items-center gap-1 text-slate-500 font-medium truncate max-w-44">
                        <FolderKanban size={11} className="text-primary shrink-0" />
                        <span className="truncate">
                          {t.projectName ||
                            (typeof t.project === "object"
                              ? t.project?.name
                              : "Individual Task")}
                        </span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 shrink-0 ${
                          isOverdue ? "text-rose-500 font-semibold" : ""
                        }`}
                      >
                        <Clock size={11} />
                        {t.dueDate
                          ? formatDate(t.dueDate)
                          : t.startDate
                          ? formatDate(t.startDate)
                          : "No due date"}
                      </span>
                      {subtasks.length > 0 && (
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <ListChecks size={11} />
                          {completedSubtasks}/{subtasks.length}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="hidden md:flex flex-col items-end gap-1 w-20">
                    <span className="text-[10px] font-bold text-slate-600 tabular-nums">
                      {progress}%
                    </span>
                    <div className="w-full bg-slate-100 rounded-full h-1 overflow-hidden">
                      <div
                        className={`${progressBarColor} h-1 rounded-full transition-all duration-300`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  {Array.isArray(t.assignees) && t.assignees.length > 0 && (
                    <div className="hidden sm:flex -space-x-1.5 overflow-hidden">
                      {t.assignees.slice(0, 2).map((a, i) => (
                        <Avatar
                          key={a.id || a._id || a.email || `assignee-${a.name || i}`}
                          src={a.avatar}
                          name={a.name}
                          email={a.email}
                          size="xs"
                          className="ring-2 ring-white"
                        />
                      ))}
                    </div>
                  )}

                  <ChevronRight
                    size={14}
                    className="text-slate-300 group-hover:text-primary transition-colors"
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="p-6 text-center text-xs text-slate-400 rounded-2xl border border-dashed border-slate-200">
          <p className="font-medium text-slate-500">
            {activeFilter === "DUE_TODAY"
              ? "No personal tasks due today."
              : activeFilter === "OVERDUE"
              ? "Great job! You have no overdue tasks."
              : activeFilter === "COMPLETED"
              ? "No completed personal tasks yet."
              : "No tasks assigned to or created by you yet."}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Create a personal task from the panel on the right or get assigned in a project.
          </p>
        </Card>
      )}
    </div>
  );
};

export default TaskRecentList;
