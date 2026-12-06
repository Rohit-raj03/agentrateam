import React from "react";
import {
  FolderKanban,
  ClipboardList,
  Clock3,
  AlertTriangle,
} from "lucide-react";
import { calcPercent } from "../utils/dashboardMetrics.js";

/**
 * Renders the segmented proportional status bar and color-coded dot legend
 * shared by Total Projects and Total Assigned KPI cards.
 */
const SegmentedStatusFooter = ({
  total = 0,
  doneCount = 0,
  activeCount = 0,
  overdueCount = 0,
  ariaLabel,
}) => {
  const segments = [
    {
      key: "done",
      label: "done",
      count: doneCount,
      width: calcPercent(doneCount, total),
      colorClass: "bg-accent-emerald",
    },
    {
      key: "active",
      label: "active",
      count: activeCount,
      width: calcPercent(activeCount, total),
      colorClass: "bg-primary",
    },
    {
      key: "overdue",
      label: "overdue",
      count: overdueCount,
      width: calcPercent(overdueCount, total),
      colorClass: "bg-accent-rose",
    },
  ];

  return (
    <div className="space-y-2.5 w-full">
      <div
        className="h-2.5 w-full rounded-full bg-surface-subtle flex gap-1 overflow-hidden"
        aria-label={ariaLabel}
      >
        {segments.map((seg) =>
          seg.count > 0 ? (
            <div
              key={seg.key}
              className={`${seg.colorClass} h-full rounded-full transition-all duration-300`}
              style={{ width: `${seg.width}%` }}
              title={`${seg.count} ${seg.label}`}
            />
          ) : null
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500 tabular-nums">
        {segments.map((seg) => (
          <span key={seg.key} className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${seg.colorClass}`}
              aria-hidden="true"
            />
            <span>
              {seg.count} {seg.label}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
};

/**
 * Modular KPI Strip (4-card serial):
 * 1. Total Projects
 * 2. Total Assigned
 * 3. In Progress & Todo
 * 4. Overdue Tasks
 */
export const StatsOverviewCards = ({
  projectMetrics,
  taskMetrics,
  activeTaskFilter = "ALL",
  onSelectFilter,
  loading = false,
}) => {
  const {
    totalProjects = 0,
    completedProjects = 0,
    activeProjects = 0,
    overdueProjects = 0,
    projectDonePercent = 0,
  } = projectMetrics || {};

  const {
    totalTasks = 0,
    completedTasks = 0,
    inProgressAndTodoCount = 0,
    overdueCount = 0,
    dueTodayCount = 0,
    taskDonePercent = 0,
  } = taskMetrics || {};

  if (loading && totalProjects === 0 && totalTasks === 0) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-surface-card border border-border-default rounded-2xl p-5 shadow-[var(--shadow-card)] animate-pulse space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 rounded bg-surface-subtle" />
              <div className="h-10 w-10 rounded-xl bg-surface-subtle" />
            </div>
            <div className="h-8 w-16 rounded bg-surface-subtle" />
            <div className="h-2.5 w-full rounded-full bg-surface-subtle" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Card 1 — Total Projects */}
      <div className="bg-surface-card border border-border-default rounded-2xl p-5 shadow-[var(--shadow-card)] flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-slate-500">
            Total Projects
          </span>
          <span className="t-icon-badge h-10 w-10 rounded-xl text-primary flex items-center justify-center shrink-0">
            <FolderKanban size={18} strokeWidth={1.9} />
          </span>
        </div>

        <div className="flex items-end justify-between gap-3">
          <span className="text-3xl font-bold text-slate-900 tabular-nums tracking-tight leading-none">
            {String(totalProjects).padStart(2, "0")}
          </span>
          <div className="flex flex-col items-end gap-1">
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {completedProjects}/{totalProjects}
            </span>
            <span className="bg-primary-light border border-primary-subtle text-primary-hover rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums">
              {projectDonePercent}% done
            </span>
          </div>
        </div>

        <SegmentedStatusFooter
          total={totalProjects}
          doneCount={completedProjects}
          activeCount={activeProjects}
          overdueCount={overdueProjects}
          ariaLabel="Project status distribution"
        />
      </div>

      {/* Card 2 — Total Assigned */}
      <button
        type="button"
        onClick={() => onSelectFilter?.("ALL")}
        className={`text-left bg-surface-card border rounded-2xl p-5 shadow-[var(--shadow-card)] flex flex-col justify-between gap-4 transition-all duration-150 ease-out cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
          activeTaskFilter === "ALL"
            ? "border-primary/50 ring-1 ring-primary/15"
            : "border-border-default hover:border-border-highlight"
        }`}
      >
        <div className="flex items-center justify-between gap-3 w-full">
          <span className="text-xs font-semibold text-slate-500">
            Total Assigned
          </span>
          <span className="t-icon-badge h-10 w-10 rounded-xl text-primary flex items-center justify-center shrink-0">
            <ClipboardList size={18} strokeWidth={1.9} />
          </span>
        </div>

        <div className="flex items-end justify-between gap-3 w-full">
          <span className="text-3xl font-bold text-slate-900 tabular-nums tracking-tight leading-none">
            {String(totalTasks).padStart(2, "0")}
          </span>
          <div className="flex flex-col items-end gap-1">
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {completedTasks}/{totalTasks}
            </span>
            <span className="bg-primary-light border border-primary-subtle text-primary-hover rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums">
              {taskDonePercent}% done
            </span>
          </div>
        </div>

        <SegmentedStatusFooter
          total={totalTasks}
          doneCount={completedTasks}
          activeCount={inProgressAndTodoCount}
          overdueCount={overdueCount}
          ariaLabel="Assigned tasks status distribution"
        />
      </button>

      {/* Card 3 — In Progress & Todo */}
      <button
        type="button"
        onClick={() => onSelectFilter?.("IN_PROGRESS")}
        className={`text-left bg-surface-card border rounded-2xl p-5 shadow-[var(--shadow-card)] flex flex-col justify-between gap-4 transition-all duration-150 ease-out cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
          activeTaskFilter === "IN_PROGRESS"
            ? "border-primary/50 ring-1 ring-primary/15"
            : "border-border-default hover:border-border-highlight"
        }`}
      >
        <div className="flex items-center justify-between gap-3 w-full">
          <span className="text-xs font-semibold text-slate-500">
            In Progress &amp; Todo
          </span>
          <span className="t-icon-badge h-10 w-10 rounded-xl text-primary flex items-center justify-center shrink-0">
            <Clock3 size={18} strokeWidth={1.9} />
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 w-full">
          <span className="text-3xl font-bold text-slate-900 tabular-nums tracking-tight leading-none">
            {String(inProgressAndTodoCount).padStart(2, "0")}
          </span>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary-light text-primary-hover border border-primary-subtle">
            On track
          </span>
        </div>

        <p className="text-xs font-medium text-slate-500 truncate tabular-nums">
          {dueTodayCount > 0
            ? `${dueTodayCount} due today · View active`
            : "Active non-overdue tasks"}
        </p>
      </button>

      {/* Card 4 — Overdue Tasks */}
      <button
        type="button"
        onClick={() => onSelectFilter?.("OVERDUE")}
        className={`text-left bg-surface-card border rounded-2xl p-5 shadow-[var(--shadow-card)] flex flex-col justify-between gap-4 transition-all duration-150 ease-out cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
          activeTaskFilter === "OVERDUE"
            ? "border-accent-rose/60 ring-1 ring-accent-rose/20"
            : "border-border-default hover:border-border-highlight"
        }`}
      >
        <div className="flex items-center justify-between gap-3 w-full">
          <span className="text-xs font-semibold text-slate-500">
            Overdue Tasks
          </span>
          <span className="t-icon-badge-rose h-10 w-10 rounded-xl text-accent-rose flex items-center justify-center shrink-0">
            <AlertTriangle size={18} strokeWidth={1.9} />
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 w-full">
          <span className="text-3xl font-bold text-slate-900 tabular-nums tracking-tight leading-none">
            {String(overdueCount).padStart(2, "0")}
          </span>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-accent-rose border border-rose-200/80">
            Action needed
          </span>
        </div>

        <p className="text-xs font-medium text-slate-500 truncate">
          {overdueCount > 0
            ? "Past due date · Filter overdue"
            : "All deadlines on schedule"}
        </p>
      </button>
    </div>
  );
};

export default StatsOverviewCards;
