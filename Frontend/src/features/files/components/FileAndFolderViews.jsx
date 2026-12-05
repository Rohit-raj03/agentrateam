import React from "react";
import {
  Folder,
  Star,
  FolderKanban,
  Users,
  Lock,
  History,
  FileText,
} from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { EmptyState } from "../../../shared/components/ui/EmptyState.jsx";
import { FileContextMenu } from "./FileContextMenu.jsx";
import { getFileVisualMeta, formatBytes } from "../utils/fileHelpers.js";
import { formatDate } from "../../../shared/utils/formatDate.js";

export const ProjectWorkspacesGrid = ({ projects = [], onOpenProject }) => {
  if (!projects || projects.length === 0) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="No accessible project workspaces"
        description="You will see shared document workspaces for every project you own or belong to."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {projects.map((proj) => {
        const pid = proj.id || proj._id;
        return (
          <div
            key={pid}
            role="button"
            tabIndex={0}
            onClick={() => onOpenProject(pid)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenProject(pid);
              }
            }}
            className="bg-white rounded-3xl p-5 border border-slate-100 shadow-card hover:border-indigo-200 hover:shadow-card-hover transition-all cursor-pointer group flex flex-col justify-between gap-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-sm shrink-0"
                  style={{ backgroundColor: proj.color || "#4361EE" }}
                >
                  <FolderKanban size={20} />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    {proj.key || proj.category || "PROJECT"}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900 group-hover:text-primary transition-colors truncate">
                    {proj.name}
                  </h4>
                </div>
              </div>
              {proj.projectRole && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-primary text-[10px] font-bold shrink-0">
                  {proj.projectRole}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-xs">
              <div>
                <span className="text-[10px] text-slate-400 block">Folders</span>
                <span className="font-bold text-slate-800">{proj.foldersCount ?? 0}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Files</span>
                <span className="font-bold text-slate-800">{proj.filesCount ?? 0}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Size</span>
                <span className="font-bold text-slate-800">{proj.size || "0 B"}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const DriveGridView = ({
  folders = [],
  files = [],
  selectedIds = new Set(),
  onToggleSelect,
  onOpenFolder,
  onOpenFile,
  menuHandlers,
  isTrashView = false,
}) => {
  return (
    <div className="space-y-6">
      {folders.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
            Folders ({folders.length})
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {folders.map((folder) => {
              const id = folder.id || folder._id;
              const isSelected = selectedIds.has(`folder:${id}`);
              return (
                <div
                  key={id}
                  onClick={() => (!isTrashView ? onOpenFolder?.(folder) : undefined)}
                  className={`bg-white rounded-2xl p-4 border transition-all group flex flex-col justify-between gap-3 ${
                    !isTrashView ? "cursor-pointer hover:border-indigo-200 hover:shadow-md" : ""
                  } ${isSelected ? "ring-2 ring-primary border-primary bg-indigo-50/20" : "border-slate-200/80"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => onToggleSelect?.("folder", id)}
                        className="rounded border-slate-300 text-primary focus:ring-primary cursor-pointer shrink-0"
                        aria-label={`Select folder ${folder.name}`}
                      />
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${folder.color || "#4361EE"}18`,
                          color: folder.color || "#4361EE",
                        }}
                      >
                        <Folder size={20} fill="currentColor" fillOpacity={0.2} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 group-hover:text-primary truncate">
                          {folder.name}
                        </p>
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-0.5">
                          {folder.project?.name && (
                            <span className="truncate font-semibold text-indigo-600">
                              {folder.project.name}
                            </span>
                          )}
                          {folder.visibility === "restricted" && (
                            <Lock size={10} className="text-amber-500 shrink-0" title="Restricted access" />
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {!isTrashView && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            menuHandlers.onToggleStar(folder);
                          }}
                          className="p-1 rounded-lg text-slate-300 hover:text-amber-500 cursor-pointer"
                          title={folder.isStarred ? "Unstar" : "Star"}
                        >
                          <Star
                            size={14}
                            className={folder.isStarred ? "text-amber-500 fill-amber-400" : ""}
                          />
                        </button>
                      )}
                      <FileContextMenu
                        item={folder}
                        isTrashView={isTrashView}
                        {...menuHandlers}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100 font-medium">
                    <span>
                      {folder.filesCount || 0} files
                      {folder.subfoldersCount > 0 ? ` • ${folder.subfoldersCount} folders` : ""}
                    </span>
                    <span className="font-semibold text-slate-700">
                      {folder.size || "0 B"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {files.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
            Files ({files.length})
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {files.map((file) => {
              const id = file.id || file._id;
              const isSelected = selectedIds.has(`file:${id}`);
              const meta = getFileVisualMeta(file);
              const Icon = meta.icon;

              return (
                <div
                  key={id}
                  onClick={() => (!isTrashView ? onOpenFile?.(file) : undefined)}
                  className={`bg-white rounded-2xl p-4 border transition-all group flex flex-col justify-between gap-3 ${
                    !isTrashView ? "cursor-pointer hover:border-indigo-200 hover:shadow-md" : ""
                  } ${isSelected ? "ring-2 ring-primary border-primary bg-indigo-50/20" : "border-slate-200/80"}`}
                >
                  {/* Card Top Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => onToggleSelect?.("file", id)}
                        className="rounded border-slate-300 text-primary focus:ring-primary cursor-pointer shrink-0"
                        aria-label={`Select file ${file.name}`}
                      />
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${meta.badgeClass}`}
                      >
                        {meta.badge}
                      </span>
                      {file.currentVersion > 1 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md">
                          <History size={10} />v{file.currentVersion}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {!isTrashView && file.source !== "task" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            menuHandlers.onToggleStar(file);
                          }}
                          className="p-1 rounded-lg text-slate-300 hover:text-amber-500 cursor-pointer"
                          title={file.isStarred ? "Unstar" : "Star"}
                        >
                          <Star
                            size={14}
                            className={file.isStarred ? "text-amber-500 fill-amber-400" : ""}
                          />
                        </button>
                      )}
                      <FileContextMenu
                        item={file}
                        isTrashView={isTrashView}
                        {...menuHandlers}
                      />
                    </div>
                  </div>

                  {/* Preview Thumb / Icon */}
                  <div className="h-28 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center overflow-hidden relative">
                    {meta.category === "image" && (file.thumbnailUrl || file.url) ? (
                      <img
                        src={file.thumbnailUrl || file.url}
                        alt={file.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className={`w-14 h-14 rounded-2xl border flex items-center justify-center ${meta.bg}`}
                      >
                        <Icon size={26} />
                      </div>
                    )}
                    {file.visibility === "restricted" && (
                      <span
                        className="absolute top-2 right-2 p-1 rounded-lg bg-white/90 text-amber-600 shadow-xs"
                        title="Restricted access"
                      >
                        <Lock size={11} />
                      </span>
                    )}
                  </div>

                  {/* Title & Meta */}
                  <div className="space-y-1">
                    <p
                      className="text-xs font-bold text-slate-800 group-hover:text-primary truncate"
                      title={file.name}
                    >
                      {file.name}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="truncate max-w-[60%]">
                        {file.project?.name || file.folder || "My Files"}
                      </span>
                      <span className="font-semibold text-slate-600">
                        {file.size || formatBytes(file.sizeBytes)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[10px] text-slate-500">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Avatar
                        src={file.authorAvatar || file.uploadedBy?.avatar}
                        name={file.author}
                        size="xxs"
                      />
                      <span className="truncate font-medium">{file.author}</span>
                    </div>
                    <span className="shrink-0">
                      {formatDate(file.lastModifiedAt || file.date)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const DriveListView = ({
  folders = [],
  files = [],
  selectedIds = new Set(),
  onToggleSelect,
  onSelectAll,
  onOpenFolder,
  onOpenFile,
  menuHandlers,
  isTrashView = false,
}) => {
  const totalCount = folders.length + files.length;
  const allSelected = totalCount > 0 && selectedIds.size === totalCount;

  return (
    <div className="bg-white rounded-3xl border border-slate-100 shadow-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-xs text-slate-600">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="py-3 pl-4 pr-2 w-8">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onSelectAll}
                  className="rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                  aria-label="Select all items"
                />
              </th>
              <th className="py-3 px-3">Name</th>
              <th className="py-3 px-3">Location / Project</th>
              <th className="py-3 px-3">Owner</th>
              <th className="py-3 px-3">Modified</th>
              <th className="py-3 px-3">Size</th>
              <th className="py-3 pr-4 pl-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {folders.map((folder) => {
              const id = folder.id || folder._id;
              const isSelected = selectedIds.has(`folder:${id}`);
              return (
                <tr
                  key={`folder-${id}`}
                  onClick={() => (!isTrashView ? onOpenFolder?.(folder) : undefined)}
                  className={`hover:bg-slate-50/80 transition-colors group ${
                    !isTrashView ? "cursor-pointer" : ""
                  } ${isSelected ? "bg-indigo-50/30" : ""}`}
                >
                  <td
                    className="py-3 pl-4 pr-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelect?.("folder", id)}
                      className="rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${folder.color || "#4361EE"}18`,
                          color: folder.color || "#4361EE",
                        }}
                      >
                        <Folder size={16} fill="currentColor" fillOpacity={0.2} />
                      </div>
                      <span className="font-bold text-slate-800 group-hover:text-primary truncate max-w-xs">
                        {folder.name}
                      </span>
                      {folder.visibility === "restricted" && (
                        <Lock size={12} className="text-amber-500 shrink-0" />
                      )}
                      {folder.isStarred && (
                        <Star size={12} className="text-amber-500 fill-amber-400 shrink-0" />
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    {folder.project?.name ? (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                        {folder.project.name}
                      </span>
                    ) : (
                      <span className="text-slate-400">My Files</span>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-medium text-slate-700">{folder.author}</span>
                  </td>
                  <td className="py-3 px-3 text-slate-500">
                    {formatDate(folder.updatedAt)}
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-700">
                    {folder.filesCount || 0} items
                  </td>
                  <td
                    className="py-3 pr-4 pl-2 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <FileContextMenu
                      item={folder}
                      isTrashView={isTrashView}
                      {...menuHandlers}
                    />
                  </td>
                </tr>
              );
            })}

            {files.map((file) => {
              const id = file.id || file._id;
              const isSelected = selectedIds.has(`file:${id}`);
              const meta = getFileVisualMeta(file);
              const Icon = meta.icon;

              return (
                <tr
                  key={`file-${id}`}
                  onClick={() => (!isTrashView ? onOpenFile?.(file) : undefined)}
                  className={`hover:bg-slate-50/80 transition-colors group ${
                    !isTrashView ? "cursor-pointer" : ""
                  } ${isSelected ? "bg-indigo-50/30" : ""}`}
                >
                  <td
                    className="py-3 pl-4 pr-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelect?.("file", id)}
                      className="rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${meta.bg}`}
                      >
                        <Icon size={15} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-800 group-hover:text-primary truncate max-w-xs">
                            {file.name}
                          </span>
                          {file.currentVersion > 1 && (
                            <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.2 rounded">
                              v{file.currentVersion}
                            </span>
                          )}
                          {file.isStarred && (
                            <Star size={12} className="text-amber-500 fill-amber-400 shrink-0" />
                          )}
                          {file.sharedWithCount > 0 && (
                            <Users size={12} className="text-indigo-500 shrink-0" />
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    {file.project?.name ? (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                        {file.project.name}
                      </span>
                    ) : (
                      <span className="text-slate-400">{file.folder || "My Files"}</span>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2">
                      <Avatar
                        src={file.authorAvatar || file.uploadedBy?.avatar}
                        name={file.author}
                        size="xs"
                      />
                      <span className="font-medium text-slate-700 truncate max-w-28">
                        {file.author}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-slate-500">
                    {formatDate(file.lastModifiedAt || file.date)}
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-700">
                    {file.size || formatBytes(file.sizeBytes)}
                  </td>
                  <td
                    className="py-3 pr-4 pl-2 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <FileContextMenu
                      item={file}
                      isTrashView={isTrashView}
                      {...menuHandlers}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const DriveEmptyState = ({
  isTrashView = false,
  hasSearchOrFilter = false,
  onClearFilters,
  onUploadClick,
  canUpload = true,
}) => (
  <EmptyState
    icon={FileText}
    title={
      isTrashView
        ? "Trash is empty"
        : hasSearchOrFilter
        ? "No matching files or folders"
        : "No files or folders here yet"
    }
    description={
      isTrashView
        ? "Deleted files and folders are retained here before permanent cleanup."
        : hasSearchOrFilter
        ? "Try clearing your search or changing your file type filter."
        : "Drag and drop files here, or click Upload Files to add project documents and assets."
    }
    actionText={
      hasSearchOrFilter
        ? "Clear Filters"
        : !isTrashView && canUpload
        ? "Upload Files"
        : undefined
    }
    onAction={hasSearchOrFilter ? onClearFilters : !isTrashView && canUpload ? onUploadClick : undefined}
  />
);
