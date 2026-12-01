import React, { useState, useMemo } from 'react';
import { TrendingUp } from 'lucide-react';
import { isTaskCompleted } from '../../tasks/utils/taskHelpers.js';

function computeBucketsFromTasks(mode, tasks = []) {
  const now = new Date();
  const buckets = [];

  if (mode === 'Daily') {
    for (let i = 6; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
      buckets.push({
        label: start.toLocaleDateString('en-US', { weekday: 'short' }),
        start,
        end,
        completed: 0,
        created: 0,
      });
    }
  } else if (mode === 'Weekly') {
    for (let i = 5; i >= 0; i--) {
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1 - i * 7);
      const start = new Date(end.getTime() - 7 * 86400000);
      buckets.push({
        label: i === 0 ? 'This Wk' : `W-${i}`,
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
        label: start.toLocaleDateString('en-US', { month: 'short' }),
        start,
        end,
        completed: 0,
        created: 0,
      });
    }
  }

  for (const t of tasks) {
    const cr = t.createdAt || t.startDate || t.updatedAt;
    if (cr) {
      const d = new Date(cr);
      if (!Number.isNaN(d.getTime())) {
        const b = buckets.find((bk) => d >= bk.start && d < bk.end);
        if (b) b.created += 1;
      }
    }
    if (isTaskCompleted(t)) {
      const dr = t.updatedAt || t.createdAt || t.dueDate;
      if (dr) {
        const d = new Date(dr);
        if (!Number.isNaN(d.getTime())) {
          const b = buckets.find((bk) => d >= bk.start && d < bk.end);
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
}

/**
 * Feature Component: AdminTaskChart
 * Layer: features/admin/components/
 * Responsibility: Live visual chart representing task completion velocity and throughput.
 */
export const AdminTaskChart = ({ chartData = null, tasks = [] }) => {
  const [activeRange, setActiveRange] = useState('Weekly');

  const currentData = useMemo(() => {
    const serverSeries = chartData?.[activeRange];
    if (Array.isArray(serverSeries) && serverSeries.length > 0) {
      return serverSeries;
    }
    return computeBucketsFromTasks(activeRange, tasks);
  }, [chartData, activeRange, tasks]);

  const totalCompleted = currentData.reduce((sum, d) => sum + (d.completed || 0), 0);
  const totalCreated = currentData.reduce((sum, d) => sum + (d.created || 0), 0);
  const completionRate =
    totalCreated > 0 ? Math.round((totalCompleted / totalCreated) * 100) : 0;

  const maxVal = Math.max(
    1,
    ...currentData.map((d) => Math.max(d.completed || 0, d.created || 0))
  ) * 1.15;

  return (
    <div className="p-6 bg-white rounded-3xl border border-slate-100/90 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Task Velocity &amp; Completion Rate
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 flex items-center gap-0.5">
              <TrendingUp size={11} /> {completionRate}% Done
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Live throughput comparison between created and completed tasks
          </p>
        </div>

        <div className="flex items-center p-1 bg-slate-100 rounded-xl text-xs font-semibold">
          {['Daily', 'Weekly', 'Monthly'].map((range) => (
            <button
              key={range}
              type="button"
              onClick={() => setActiveRange(range)}
              className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                activeRange === range
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {range}
            </button>
          ))}
        </div>
      </div>

      <div className="h-52 w-full flex items-end justify-between gap-3 pt-6 pb-2 px-2">
        {currentData.map((item, idx) => {
          const completedHeight = Math.round(((item.completed || 0) / maxVal) * 100);
          const createdHeight = Math.round(((item.created || 0) / maxVal) * 100);

          return (
            <div
              key={item.label || idx}
              className="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
            >
              <div className="w-full flex items-end justify-center gap-1.5 h-full">
                <div
                  className="w-3 sm:w-4 rounded-t-lg bg-indigo-100 group-hover:bg-indigo-200 transition-all duration-300 relative"
                  style={{ height: `${Math.max(createdHeight, item.created > 0 ? 6 : 2)}%` }}
                >
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-6 left-1/2 -translate-x-1/2 text-[9px] font-bold bg-slate-900 text-white px-1.5 py-0.5 rounded pointer-events-none whitespace-nowrap z-10">
                    Created: {item.created}
                  </span>
                </div>

                <div
                  className="w-3 sm:w-4 rounded-t-lg bg-primary group-hover:bg-primary-hover transition-all duration-300 relative shadow-xs"
                  style={{ height: `${Math.max(completedHeight, item.completed > 0 ? 6 : 2)}%` }}
                >
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-6 left-1/2 -translate-x-1/2 text-[9px] font-bold bg-primary text-white px-1.5 py-0.5 rounded pointer-events-none whitespace-nowrap z-10">
                    Done: {item.completed}
                  </span>
                </div>
              </div>

              <span className="text-[10px] font-semibold text-slate-400 group-hover:text-slate-700 transition-colors">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-4 border-t border-slate-100 text-xs">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
            <span className="font-semibold text-slate-700">Completed ({totalCompleted})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-200" />
            <span className="font-semibold text-slate-500">Created ({totalCreated})</span>
          </div>
        </div>

        <span className="text-[11px] text-slate-400 font-medium">
          Calculated from backend tasks
        </span>
      </div>
    </div>
  );
};
