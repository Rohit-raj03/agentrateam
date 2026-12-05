import React, { useState, useEffect } from "react";
import { Activity, Loader2 } from "lucide-react";
import { Modal } from "../../../shared/components/ui/Modal.jsx";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { fileService } from "../services/file.service.js";
import { formatDate } from "../../../shared/utils/formatDate.js";
import { showToast } from "../../../shared/utils/toast.js";

const ACTION_BADGE_MAP = {
  FILE_UPLOADED: "bg-emerald-50 text-emerald-700",
  FILE_VERSION_UPLOADED: "bg-indigo-50 text-indigo-700",
  FILE_VERSION_RESTORED: "bg-amber-50 text-amber-700",
  FILE_RENAMED: "bg-slate-100 text-slate-700",
  FILE_MOVED: "bg-slate-100 text-slate-700",
  FILE_TRASHED: "bg-rose-50 text-rose-700",
  FILE_RESTORED: "bg-emerald-50 text-emerald-700",
  FILE_PERMANENTLY_DELETED: "bg-rose-100 text-rose-800",
  FILE_PREVIEWED: "bg-cyan-50 text-cyan-700",
  FILE_DOWNLOADED: "bg-blue-50 text-blue-700",
  FOLDER_CREATED: "bg-emerald-50 text-emerald-700",
  FOLDER_RENAMED: "bg-slate-100 text-slate-700",
  FOLDER_MOVED: "bg-slate-100 text-slate-700",
  FOLDER_TRASHED: "bg-rose-50 text-rose-700",
  FOLDER_RESTORED: "bg-emerald-50 text-emerald-700",
  PERMISSIONS_CHANGED: "bg-purple-50 text-purple-700",
};

export const FileActivityModal = ({
  resource = null,
  projectId = null,
  projectName = "",
  isOpen,
  onClose,
}) => {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);

  const resourceId = resource?.id || resource?._id;
  const isFolder = resource?.resourceType === "folder";

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    const load = async () => {
      setLoading(true);
      try {
        let res;
        if (resourceId) {
          res = isFolder
            ? await fileService.getFolderActivity(resourceId)
            : await fileService.getFileActivity(resourceId);
        } else {
          res = await fileService.getWorkspaceActivity(
            projectId ? { projectId } : {}
          );
        }
        if (active) {
          setActivities(Array.isArray(res?.activities) ? res.activities : []);
        }
      } catch (err) {
        if (active) showToast.error(err, "Could not load document activity");
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [isOpen, resourceId, isFolder, projectId]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Document Activity & Audit Log"
      subtitle={
        resource?.name || (projectName ? `${projectName} Workspace` : "Workspace Activity")
      }
      icon={
        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-primary flex items-center justify-center">
          <Activity size={18} />
        </div>
      }
      maxWidth="max-w-lg"
    >
      <div className="text-xs">
        {loading ? (
          <div className="py-12 flex flex-col items-center gap-2 text-slate-400">
            <Loader2 size={24} className="animate-spin text-primary" />
            <span>Loading activity timeline...</span>
          </div>
        ) : activities.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            No document activity recorded yet.
          </div>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {activities.map((act) => (
              <div
                key={act.id || act._id}
                className="p-3 rounded-2xl border border-slate-100 bg-slate-50/70 flex items-start gap-3"
              >
                <Avatar
                  src={act.actor?.avatar}
                  name={act.actor?.name || act.actorName}
                  size="sm"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 truncate">
                      {act.actor?.name || act.actorName}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {formatDate(act.timestamp || act.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        ACTION_BADGE_MAP[act.action] || "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {String(act.action || "").replace(/_/g, " ")}
                    </span>
                    <span className="font-semibold text-slate-700 truncate">
                      {act.resourceName}
                    </span>
                  </div>
                  {act.details && (
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {act.details}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default FileActivityModal;
