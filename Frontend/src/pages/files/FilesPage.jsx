import React from "react";
import { useSearchParams } from "react-router-dom";
import { DriveWorkspace } from "../../features/files/components/DriveWorkspace.jsx";

/**
 * Presentation Layer: FilesPage
 * Layer: pages/files/
 * Responsibility: Complete Google Drive-inspired File & Project Document Management interface.
 */
export const FilesPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialView = searchParams.get("view") || "my-files";
  const initialProjectId = searchParams.get("projectId") || null;
  const initialFolderId = searchParams.get("folderId") || null;

  const handleNavigateState = ({ view, projectId, folderId }) => {
    const next = new URLSearchParams();
    if (view) next.set("view", view);
    if (projectId) next.set("projectId", projectId);
    if (folderId) next.set("folderId", folderId);
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="max-w-7xl mx-auto pb-12">
      <DriveWorkspace
        initialView={initialProjectId ? "projects" : initialView}
        initialFolderId={initialFolderId}
        fixedProjectId={null}
        onNavigateState={handleNavigateState}
      />
    </div>
  );
};

export default FilesPage;
