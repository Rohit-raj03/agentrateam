import React from "react";
import {
  FileText,
  Image as ImageIcon,
  Video,
  Code,
  Folder,
} from "lucide-react";
import { Card } from "../../../shared/components/ui/Card.jsx";

const CATEGORY_STYLE_MAP = {
  image: { icon: ImageIcon, color: "bg-indigo-50 text-indigo-600" },
  doc: { icon: FileText, color: "bg-cyan-50 text-cyan-600" },
  video: { icon: Video, color: "bg-purple-50 text-purple-600" },
  code: { icon: Code, color: "bg-emerald-50 text-emerald-600" },
  custom: { icon: Folder, color: "bg-amber-50 text-amber-600" },
};

/**
 * Feature Component: FolderGrid
 * Layer: features/files/components/
 * Responsibility: Displays server-aggregated folder categories and persistent custom folders with live file counts and byte totals.
 */
export const FolderGrid = ({
  selectedFolder = null,
  onSelectFolder,
  folders = [],
  isLoading = false,
}) => {
  if (isLoading && folders.length === 0) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((slot) => (
          <div
            key={slot}
            className="h-32 rounded-3xl bg-white border border-slate-100 animate-pulse p-5"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {folders.map((f) => {
        const style = CATEGORY_STYLE_MAP[f.category] || CATEGORY_STYLE_MAP.custom;
        const Icon = style.icon;
        const isSelected = selectedFolder === f.name || selectedFolder === f.id;

        return (
          <Card
            key={f.id || f.name}
            hover
            role="button"
            tabIndex={0}
            onClick={() => onSelectFolder?.(isSelected ? null : f.name)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectFolder?.(isSelected ? null : f.name);
              }
            }}
            className={`p-5 flex flex-col justify-between group cursor-pointer transition-all ${
              isSelected
                ? "ring-2 ring-primary bg-indigo-50/30 shadow-sm border-primary/40"
                : "border-slate-200/80"
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center ${style.color} transition-transform group-hover:scale-105`}
              >
                <Icon size={20} />
              </div>
              {isSelected && (
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary px-2 py-0.5 rounded-full bg-primary/10">
                  Active
                </span>
              )}
            </div>

            <div>
              <h4
                className={`font-bold text-sm transition-colors ${
                  isSelected
                    ? "text-primary"
                    : "text-slate-800 group-hover:text-primary"
                }`}
              >
                {f.name}
              </h4>
              <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 font-medium">
                <span>
                  {f.filesCount || 0} {(f.filesCount || 0) === 1 ? "file" : "files"}
                </span>
                <span className="font-semibold text-slate-700">
                  {f.size || "0 B"}
                </span>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
};

export default FolderGrid;
