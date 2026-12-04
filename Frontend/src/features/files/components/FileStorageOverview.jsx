import React, { useRef, useState } from "react";
import { UploadCloud, HardDrive, ShieldCheck, Loader2 } from "lucide-react";
import { Card } from "../../../shared/components/ui/Card.jsx";
import { ProgressBar } from "../../../shared/components/ui/ProgressBar.jsx";

/**
 * Feature Component: FileStorageOverview
 * Layer: features/files/components/
 * Responsibility: Displays live server-aggregated cloud storage quota and interactive file upload dropzone.
 */
export const FileStorageOverview = ({
  onUploadFiles,
  isUploading = false,
  uploadProgress = 0,
  storage = null,
}) => {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const usedFormatted = storage?.usedFormatted || "0 B";
  const quotaFormatted = storage?.quotaFormatted || "50 GB";
  const percentage = Number(storage?.percentageUsed || 0);
  const trackedCount = Number(storage?.totalFilesCount || 0);

  const handleFileChange = (e) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      onUploadFiles?.(files);
      e.target.value = "";
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFiles?.(e.dataTransfer.files);
    }
  };

  return (
    <Card className="flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 tracking-tight">
            Cloud Storage
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {trackedCount} {trackedCount === 1 ? "file" : "files"} stored on server
          </p>
        </div>
        <div className="p-2.5 rounded-2xl bg-indigo-50 text-indigo-600">
          <HardDrive size={18} />
        </div>
      </div>

      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        multiple
        onChange={handleFileChange}
        className="hidden"
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
      />

      {/* Interactive Upload Zone */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => !isUploading && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            !isUploading && fileInputRef.current?.click();
          }
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-3xl p-6 text-center transition-all cursor-pointer group my-2 ${
          isDragging
            ? "border-primary bg-indigo-50/60 scale-[1.01]"
            : "border-indigo-100 hover:border-indigo-300 bg-indigo-50/20 hover:bg-indigo-50/40"
        } ${isUploading ? "opacity-75 pointer-events-none" : ""}`}
      >
        <div className="w-12 h-12 rounded-2xl bg-white shadow-xs text-indigo-600 flex items-center justify-center mx-auto mb-3 group-hover:scale-105 transition-transform">
          {isUploading ? (
            <Loader2 size={24} className="animate-spin text-primary" />
          ) : (
            <UploadCloud size={24} />
          )}
        </div>
        <p className="text-xs font-bold text-slate-800 group-hover:text-indigo-600 transition-colors">
          {isUploading
            ? `Uploading to Cloud Storage... ${uploadProgress ? `${uploadProgress}%` : ""}`
            : isDragging
              ? "Drop files to upload now"
              : "Click to upload or drag & drop"}
        </p>
        <p className="text-[11px] text-slate-500 mt-1 font-medium">
          Images, PDF, Office Docs, TXT or CSV
        </p>
      </div>

      {/* Live Server Quota Progress */}
      <div className="space-y-2 mt-4 pt-4 border-t border-slate-100">
        <div className="flex justify-between text-xs font-bold">
          <span className="text-slate-700">Storage Used</span>
          <span className="text-indigo-600">
            {usedFormatted} / {quotaFormatted} ({percentage}%)
          </span>
        </div>
        <ProgressBar progress={percentage} color="indigo" height="h-2" />
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 pt-1">
          <ShieldCheck size={14} />
          <span>Synced live from workspace asset storage</span>
        </div>
      </div>
    </Card>
  );
};

export default FileStorageOverview;
