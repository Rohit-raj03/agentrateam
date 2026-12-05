import React, { useState, useEffect } from "react";
import { FolderInput, Folder, Home, Loader2 } from "lucide-react";
import { Modal } from "../../../shared/components/ui/Modal.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { fileService } from "../services/file.service.js";
import { showToast } from "../../../shared/utils/toast.js";

export const MoveResourceModal = ({ resource, onClose, onMoved }) => {
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [moving, setMoving] = useState(false);
  const [targetId, setTargetId] = useState(null); // null = workspace/project root

  const resourceId = resource?.id || resource?._id;
  const isFolder = resource?.resourceType === "folder";
  const projectId = resource?.projectId || resource?.project?.id || resource?.project?._id || null;

  useEffect(() => {
    if (!resourceId) return;
    let active = true;

    const load = async () => {
      setLoading(true);
      setTargetId(null);
      try {
        const res = await fileService.getFolderTree({
          projectId: projectId || "personal",
        });
        if (!active) return;
        const list = Array.isArray(res?.folders) ? res.folders : [];
        // Exclude self and descendants when moving a folder
        const validTargets = isFolder
          ? list.filter(
              (f) =>
                f.id !== resourceId &&
                !(f.ancestors || []).includes(resourceId)
            )
          : list;
        setFolders(validTargets);
      } catch (err) {
        if (active) showToast.error(err, "Could not load folders");
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [resourceId, isFolder, projectId]);

  if (!resource) return null;

  const handleConfirmMove = async () => {
    setMoving(true);
    try {
      if (isFolder) {
        await fileService.moveFolder(resourceId, targetId);
      } else {
        await fileService.moveFile(resourceId, targetId);
      }
      showToast.success(`Moved "${resource.name}" successfully`);
      onMoved?.();
      onClose?.();
    } catch (err) {
      showToast.error(err, "Failed to move item");
    } finally {
      setMoving(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(resource)}
      onClose={onClose}
      title={`Move ${isFolder ? "Folder" : "File"}`}
      subtitle={`Select destination for "${resource.name}"`}
      icon={
        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-primary flex items-center justify-center">
          <FolderInput size={18} />
        </div>
      }
      maxWidth="max-w-md"
    >
      <div className="space-y-4 text-xs">
        {loading ? (
          <div className="py-10 flex flex-col items-center gap-2 text-slate-400">
            <Loader2 size={24} className="animate-spin text-primary" />
            <span>Loading destination folders...</span>
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-2xl divide-y divide-slate-100">
            <button
              type="button"
              onClick={() => setTargetId(null)}
              className={`w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left cursor-pointer transition-colors ${
                targetId === null
                  ? "bg-indigo-50 text-primary font-bold"
                  : "hover:bg-slate-50 text-slate-700 font-medium"
              }`}
            >
              <Home size={15} />
              <span>{projectId ? "Project Workspace Root" : "My Files Root"}</span>
            </button>

            {folders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTargetId(f.id)}
                style={{ paddingLeft: `${14 + f.depth * 18}px` }}
                className={`w-full pr-3.5 py-2.5 flex items-center gap-2 text-left cursor-pointer transition-colors ${
                  targetId === f.id
                    ? "bg-indigo-50 text-primary font-bold"
                    : "hover:bg-slate-50 text-slate-700 font-medium"
                }`}
              >
                <Folder size={14} className="text-indigo-500 shrink-0" />
                <span className="truncate">{f.name}</span>
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={loading || moving}
            onClick={handleConfirmMove}
          >
            {moving ? "Moving..." : "Move Here"}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default MoveResourceModal;
