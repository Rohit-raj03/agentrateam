import React, { useState, useMemo } from "react";
import { Card } from "../../../shared/components/ui/Card.jsx";
import { useTasks } from "../hooks/useTasks.js";
import { useAuth } from "../../auth/hooks/useAuth.js";
import {
  getPersonalizedDashboardTasks,
  isTaskCompleted,
} from "../utils/taskHelpers.js";

const SVG_WIDTH = 680;
const SVG_HEIGHT = 240;
const PAD_X = 24;
const PAD_TOP = 16;
const PAD_BOTTOM = 16;

function buildSmoothPath(points) {
  if (!points || points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].cx} ${points[0].cy}`;

  let d = `M ${points[0].cx} ${points[0].cy}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const midX = (p0.cx + p1.cx) / 2;
    d += ` C ${midX} ${p0.cy}, ${midX} ${p1.cy}, ${p1.cx} ${p1.cy}`;
  }
  return d;
}

function buildBuckets(mode, tasks) {
  const now = new Date();
  const buckets = [];

  if (mode === "Daily") {
    for (let i = 6; i >= 0; i--) {
      const start = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - i,
      );
      const end = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - i + 1,
      );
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
      const end = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1 - i * 7,
      );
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

    if (isTaskCompleted(task)) {
      const doneRaw = task.updatedAt || task.createdAt || task.dueDate;
      if (doneRaw) {
        const dd = new Date(doneRaw);
        if (!Number.isNaN(dd.getTime())) {
          const b = buckets.find((bk) => dd >= bk.start && dd < bk.end);
          if (b) b.completed += 1;
        }
      }
    }
  }

  return buckets;
}

/**
 * Feature Component: TaskActivityChart
 * Layer: features/tasks/components/
 * Responsibility: Personal task completion statistics chart computed strictly from the
 * logged-in user's own tasks (server-calculated buckets with client fallback).
 */
export const TaskActivityChart = ({
  serverStats = null,
  completionRate = null,
}) => {
  const [activeTab, setActiveTab] = useState("Monthly");
  const { user } = useAuth();
  const { allTasks = [] } = useTasks();

  const myTasks = useMemo(
    () => getPersonalizedDashboardTasks(allTasks, user),
    [allTasks, user],
  );

  const completedCount = myTasks.filter(isTaskCompleted).length;
  const computedRate =
    completionRate ??
    (myTasks.length > 0
      ? Math.round((completedCount / myTasks.length) * 100)
      : 0);
  const tabs = ["Daily", "Weekly", "Monthly"];

  const { buckets, maxScale, yTicks, completedPoints, createdPoints } =
    useMemo(() => {
      const serverSeries = serverStats?.[activeTab];
      const computedBuckets =
        Array.isArray(serverSeries) && serverSeries.length > 0
          ? serverSeries.map((b) => ({
              label: b.label,
              completed: b.completed || 0,
              created: b.created ?? b.active ?? 0,
            }))
          : buildBuckets(activeTab, myTasks);

      const highest = computedBuckets.reduce(
        (max, b) => Math.max(max, b.completed, b.created),
        0,
      );
      const scaleTop = Math.max(4, Math.ceil(highest / 4) * 4);
      const step = scaleTop / 4;
      const ticks = [scaleTop, step * 3, step * 2, step, 0];

      const usableW = SVG_WIDTH - PAD_X * 2;
      const usableH = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;
      const count = computedBuckets.length;

      const toPoint = (idx, value) => {
        const cx =
          count > 1 ? PAD_X + (idx / (count - 1)) * usableW : SVG_WIDTH / 2;
        const ratio = scaleTop > 0 ? value / scaleTop : 0;
        const cy = PAD_TOP + usableH - ratio * usableH;
        return { cx, cy, value, label: computedBuckets[idx].label };
      };

      return {
        buckets: computedBuckets,
        maxScale: scaleTop,
        yTicks: ticks,
        completedPoints: computedBuckets.map((b, idx) =>
          toPoint(idx, b.completed),
        ),
        createdPoints: computedBuckets.map((b, idx) => toPoint(idx, b.created)),
      };
    }, [activeTab, serverStats, myTasks]);

  const completedLine = buildSmoothPath(completedPoints);
  const completedArea =
    completedPoints.length > 0
      ? `${completedLine} L ${completedPoints[completedPoints.length - 1].cx} ${
          SVG_HEIGHT - PAD_BOTTOM
        } L ${completedPoints[0].cx} ${SVG_HEIGHT - PAD_BOTTOM} Z`
      : "";

  const createdLine = buildSmoothPath(createdPoints);
  const createdArea =
    createdPoints.length > 0
      ? `${createdLine} L ${createdPoints[createdPoints.length - 1].cx} ${
          SVG_HEIGHT - PAD_BOTTOM
        } L ${createdPoints[0].cx} ${SVG_HEIGHT - PAD_BOTTOM} Z`
      : "";

  return (
    <Card className="p-6 md:p-8 rounded-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <h3 className="text-xl font-bold text-slate-900 tracking-tight">
            My Task Completion Statistics
          </h3>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100">
            {computedRate}% Done
          </span>
        </div>

        <div className="flex items-center gap-5 text-sm font-semibold">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`transition-all pb-1 focus:outline-none cursor-pointer ${
                activeTab === tab
                  ? "text-primary border-b-2 border-primary font-bold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-5 text-[11px] font-semibold text-slate-500 mb-4">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-accent-purple" />
          Completed ({completedCount})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-accent-cyan" />
          Total Tracked ({myTasks.length})
        </span>
      </div>

      <div className="relative w-full h-56 md:h-64">
        <div className="absolute left-0 top-0 bottom-7 w-7 flex flex-col justify-between text-[11px] font-medium text-slate-400 select-none text-right pr-1">
          {yTicks.map((tick, idx) => (
            <span key={`${maxScale}-${idx}`}>{tick}</span>
          ))}
        </div>

        <div className="ml-9 h-full flex flex-col justify-between">
          <div className="relative flex-1">
            <svg
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              className="w-full h-full overflow-visible"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="purpleArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7064F6" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#7064F6" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="cyanArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#00C2FF" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#00C2FF" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                const y = PAD_TOP + ratio * (SVG_HEIGHT - PAD_TOP - PAD_BOTTOM);
                return (
                  <line
                    key={idx}
                    x1="0"
                    y1={y}
                    x2={SVG_WIDTH}
                    y2={y}
                    stroke="#F1F5F9"
                  />
                );
              })}

              {createdArea && <path d={createdArea} fill="url(#cyanArea)" />}
              {createdLine && (
                <path
                  d={createdLine}
                  fill="none"
                  stroke="#00C2FF"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              )}
              {createdPoints.map((pt, idx) => (
                <circle
                  key={`a-${idx}`}
                  cx={pt.cx}
                  cy={pt.cy}
                  r="4"
                  fill="#00C2FF"
                >
                  <title>{`${pt.label}: ${pt.value} tasks`}</title>
                </circle>
              ))}

              {completedArea && (
                <path d={completedArea} fill="url(#purpleArea)" />
              )}
              {completedLine && (
                <path
                  d={completedLine}
                  fill="none"
                  stroke="#7064F6"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              )}
              {completedPoints.map((pt, idx) => (
                <circle
                  key={`c-${idx}`}
                  cx={pt.cx}
                  cy={pt.cy}
                  r="4"
                  fill="#7064F6"
                >
                  <title>{`${pt.label}: ${pt.value} completed`}</title>
                </circle>
              ))}
            </svg>
          </div>

          <div className="flex justify-between items-center text-[11px] font-medium text-slate-500 pt-2 px-1">
            {buckets.map((b, idx) => (
              <span key={idx}>{b.label}</span>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
};

export default TaskActivityChart;
