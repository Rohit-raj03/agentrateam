import React from "react";
import { Loader2 } from "lucide-react";

/**
 * Shared UI Component: PageLoadingFallback
 * Displays a branded skeleton / loading state while lazy-loaded route chunks are fetched.
 */
export const PageLoadingFallback = ({ message = "Loading ZYRA..." }) => {
  return (
    <div
      className="flex-1 w-full min-h-[60vh] flex flex-col items-center justify-center p-6 space-y-6 animate-in fade-in duration-200"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center space-y-3">
        <div className="w-12 h-12 rounded-xl bg-primary-light border border-primary-subtle flex items-center justify-center shadow-xs">
          <Loader2 className="w-6 h-6 text-primary animate-spin" />
        </div>
        <div className="text-center space-y-1">
          <p className="text-xs font-semibold text-slate-600 tracking-wide">
            {message}
          </p>
          <p className="text-[10px] font-medium text-slate-400">
            ZYRA Workspace
          </p>
        </div>
      </div>

      {/* Subtle PageSkeleton preview */}
      <div
        className="w-full max-w-md space-y-3 animate-pulse"
        aria-hidden="true"
      >
        <div className="bg-surface-card border border-border-default rounded-xl p-4 space-y-2.5 shadow-(--shadow-card)">
          <div className="h-3 w-1/3 rounded-lg bg-surface-subtle" />
          <div className="h-2.5 w-full rounded-lg bg-surface-subtle" />
          <div className="h-2.5 w-4/5 rounded-lg bg-surface-subtle" />
        </div>
      </div>
    </div>
  );
};

export default PageLoadingFallback;
