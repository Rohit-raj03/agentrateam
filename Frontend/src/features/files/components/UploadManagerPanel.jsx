import React, { useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  RotateCcw,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { formatBytes } from "../utils/fileHelpers.js";

export const UploadManagerPanel = ({
  uploadQueue = [],
  onCancel,
  onRetry,
  onClearCompleted,
}) => {
  const [minimized, setMinimized] = useState(false);

  if (!uploadQueue || uploadQueue.length === 0) return null;

  const activeCount = uploadQueue.filter(
    (i) => i.status === "uploading" || i.status === "pending"
  ).length;
  const completedCount = uploadQueue.filter((i) => i.status === "completed").length;
  const failedCount = uploadQueue.filter((i) => i.status === "failed").length;

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[calc(100vw-2rem)] sm:w-96 bg-white rounded-3xl shadow-2xl border border-slate-200/90 overflow-hidden animate-in slide-in-from-bottom-4 duration-200">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-900 text-white">
        <div className="flex items-center gap-2 min-w-0">
          {activeCount > 0 ? (
            <Loader2 size={16} className="animate-spin text-indigo-400 shrink-0" />
          ) : failedCount > 0 ? (
            <AlertCircle size={16} className="text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
          )}
          <span className="text-xs font-bold truncate">
            {activeCount > 0
              ? `Uploading ${activeCount} file${activeCount > 1 ? "s" : ""}...`
              : `${completedCount} uploaded${failedCount > 0 ? `, ${failedCount} failed` : ""}`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            className="p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            title={minimized ? "Expand" : "Minimize"}
          >
            {minimized ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
          {activeCount === 0 && (
            <button
              type="button"
              onClick={onClearCompleted}
              className="p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              title="Close upload panel"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Queue List */}
      {!minimized && (
        <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 p-2">
          {uploadQueue.map((item) => (
            <div key={item.id} className="p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-800 truncate">
                    {item.name}
                  </p>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400">
                    <span>{formatBytes(item.size)}</span>
                    <span>•</span>
                    {item.status === "failed" ? (
                      <span className="text-rose-600 font-semibold truncate">
                        {item.error || "Upload failed"}
                      </span>
                    ) : item.status === "completed" ? (
                      <span className="text-emerald-600 font-semibold">Completed</span>
                    ) : item.status === "skipped" ? (
                      <span className="text-amber-600 font-semibold">Skipped</span>
                    ) : (
                      <span className="text-primary font-semibold">
                        {item.progress}%
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {item.status === "failed" && (
                    <button
                      type="button"
                      onClick={() => onRetry?.(item.id)}
                      className="p-1 rounded-lg text-primary hover:bg-indigo-50 transition-colors cursor-pointer"
                      title="Retry upload"
                    >
                      <RotateCcw size={13} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onCancel?.(item.id)}
                    className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    title={item.status === "uploading" ? "Cancel upload" : "Remove"}
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>

              {(item.status === "uploading" || item.status === "pending") && (
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-200"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default UploadManagerPanel;
