import React from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { Calendar, Clock } from "lucide-react";
import { useTasks } from "../../tasks/hooks/useTasks.js";
import { useAuth } from "../../auth/hooks/useAuth.js";
import { formatDate, formatDateForInput } from "../../../shared/utils/formatDate.js";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { ROUTES } from "../../../shared/constants/routes.js";
import { openTaskOverview } from "../../tasks/store/taskSlice.js";
import {
  getPersonalizedDashboardTasks,
  isTaskCompleted,
} from "../../tasks/utils/taskHelpers.js";

/**
 * Feature Component: TodayScheduleWidget
 * Displays Tasks Due Today and Upcoming Deadlines strictly for the logged-in user.
 * Clicking a task opens the Task Overview modal; clicking the calendar button opens Schedule.
 */
export const TodayScheduleWidget = ({ dueTodayTasks = null, upcomingDeadlines = null }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user } = useAuth();
  const { allTasks = [] } = useTasks();

  const myTasks = getPersonalizedDashboardTasks(allTasks, user);
  const todayStr = formatDateForInput(new Date());

  const resolvedDueToday =
    myTasks.length > 0
      ? myTasks.filter(
          (t) =>
            !isTaskCompleted(t) &&
            t.dueDate &&
            formatDateForInput(t.dueDate) === todayStr
        )
      : Array.isArray(dueTodayTasks)
      ? dueTodayTasks
      : [];

  const resolvedUpcoming =
    myTasks.length > 0
      ? myTasks
          .filter(
            (t) =>
              !isTaskCompleted(t) &&
              t.dueDate &&
              !isNaN(new Date(t.dueDate).getTime()) &&
              formatDateForInput(t.dueDate) >= todayStr
          )
          .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      : Array.isArray(upcomingDeadlines)
      ? upcomingDeadlines
      : [];

  const primaryTask = resolvedDueToday[0] || resolvedUpcoming[0];
  const primaryTaskId = primaryTask?.id || primaryTask?._id;
  const secondaryUpcoming = resolvedUpcoming
    .filter((t) => (t.id || t._id) !== primaryTaskId)
    .slice(0, 3);

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-lg font-bold text-slate-900 tracking-tight">
            My Schedule
          </h3>
          {resolvedDueToday.length > 0 && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
              {resolvedDueToday.length} due today
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => navigate(ROUTES.TIMELINE)}
          title="Open Schedule Calendar"
          aria-label="Open Schedule Calendar"
          className="flex items-center gap-1.5 p-1 bg-white rounded-xl border border-slate-100 shadow-2xs text-slate-700 hover:text-primary hover:border-indigo-200 transition-colors cursor-pointer"
        >
          <div className="p-1 rounded-lg">
            <Calendar size={15} />
          </div>
        </button>
      </div>

      {primaryTask ? (
        <div className="space-y-3">
          <div
            role="button"
            tabIndex={0}
            onClick={() => primaryTaskId && dispatch(openTaskOverview(primaryTask))}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && primaryTaskId) {
                e.preventDefault();
                dispatch(openTaskOverview(primaryTask));
              }
            }}
            className="space-y-2.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-sky-700 font-bold truncate max-w-[200px]">
                {primaryTask.projectName || "Upcoming Milestone"}
              </span>
              <span className="text-slate-500 font-medium text-[11px]">
                {formatDateForInput(primaryTask.dueDate) === todayStr
                  ? "Due Today"
                  : `Due ${formatDate(primaryTask.dueDate)}`}
              </span>
            </div>

            <h4 className="text-base font-bold text-slate-900 truncate group-hover:text-primary transition-colors">
              {primaryTask.title}
            </h4>

            <div className="p-4 rounded-3xl bg-primary text-white flex items-center justify-between shadow-md shadow-indigo-200 group-hover:bg-primary-hover transition-colors">
              <div className="flex items-center -space-x-2">
                {Array.isArray(primaryTask.assignees) && primaryTask.assignees.length > 0 ? (
                  primaryTask.assignees.slice(0, 3).map((a, i) => (
                    <Avatar
                      key={a.id || a._id || a.email || `assignee-${a.name || i}`}
                      src={a.avatar}
                      name={a.name}
                      email={a.email}
                      size="sm"
                      className="w-8 h-8 border-2 border-primary"
                    />
                  ))
                ) : (
                  <div className="w-8 h-8 rounded-full bg-white text-primary font-bold text-xs flex items-center justify-center border-2 border-primary">
                    {(user?.name || "ME").slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>

              <span className="text-xs font-bold tracking-wider uppercase bg-white/20 px-2.5 py-1 rounded-full">
                {primaryTask.priority || "Normal"}
              </span>
            </div>
          </div>

          {secondaryUpcoming.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Upcoming Deadlines
              </p>
              {secondaryUpcoming.map((item) => {
                const itemId = item.id || item._id;
                return (
                  <button
                    key={itemId}
                    type="button"
                    onClick={() => itemId && dispatch(openTaskOverview(item))}
                    className="w-full text-left px-3 py-2 rounded-2xl bg-white border border-slate-100 hover:border-indigo-200 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-slate-800 truncate">
                      {item.title}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 shrink-0">
                      <Clock size={11} />
                      {formatDate(item.dueDate)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="p-5 rounded-3xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-1">
          <p className="text-xs font-bold text-slate-700">No upcoming deadlines</p>
          <p className="text-[11px] text-slate-400">
            Your tasks with due dates will appear here automatically.
          </p>
        </div>
      )}
    </div>
  );
};

export default TodayScheduleWidget;
