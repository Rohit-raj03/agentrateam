import React from "react";
import { Clock, AlertCircle } from "lucide-react";

/**
 * Shared alert banner for Login and Registration forms (amber for pending approval, red for errors).
 */
export const AuthFormAlert = ({ message, isPending = false }) => {
  if (!message) return null;

  return (
    <div
      className={`p-3 rounded-lg text-xs font-medium flex items-start gap-2.5 transition-all text-left ${
        isPending
          ? "bg-amber-50 text-amber-800 border border-amber-200"
          : "bg-rose-50 text-rose-700 border border-rose-200"
      }`}
    >
      {isPending ? (
        <Clock size={16} className="text-amber-600 shrink-0 mt-0.5" />
      ) : (
        <AlertCircle size={16} className="text-rose-500 shrink-0 mt-0.5" />
      )}
      <div className="flex-1 leading-snug">
        <p>{message}</p>
      </div>
    </div>
  );
};
