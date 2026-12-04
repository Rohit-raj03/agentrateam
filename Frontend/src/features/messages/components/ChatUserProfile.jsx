import React from "react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { Mail, Clock, FileText, Bell, X } from "lucide-react";
import { isSafeHttpUrl } from "../../../shared/utils/isSafeHttpUrl.js";

/**
 * Feature Component: ChatUserProfile
 * Layer: features/messages/components/
 * Responsibility: Displays real active participant/channel info, server shared files, and persisted mute toggle.
 */
export const ChatUserProfile = ({
  user,
  sharedFiles = [],
  muted = false,
  onToggleMute,
  onClose,
}) => {
  if (!user) return null;

  const isChannel = user.type === "channel";

  return (
    <div className="w-80 bg-white rounded-3xl border border-slate-100 flex flex-col h-full overflow-y-auto p-6 shadow-2xs relative">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label="Close details"
        >
          <X size={16} />
        </button>
      )}

      <div className="text-center pb-6 border-b border-slate-100">
        <div className="relative inline-block mb-3">
          <Avatar
            src={user.avatar}
            name={user.name}
            size="lg"
            className="w-20 h-20 text-xl mx-auto shadow-md"
          />
        </div>
        <h4 className="font-bold text-base text-slate-900">
          {isChannel ? `#${user.name}` : user.name}
        </h4>
        <p className="text-xs font-medium text-slate-400 mt-0.5">
          {user.description || user.role || (isChannel ? "Workspace Channel" : "Team Member")}
        </p>
      </div>

      {!isChannel && (
        <div className="py-5 border-b border-slate-100 space-y-3">
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <Mail size={16} className="text-slate-400" />
            <span className="truncate">{user.email || "—"}</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <Clock size={16} className="text-slate-400" />
            <span>{user.timezone || "Timezone not specified"}</span>
          </div>
        </div>
      )}

      <div className="py-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800">Shared Files</span>
          <span className="text-[11px] font-semibold text-slate-400">
            {sharedFiles.length}
          </span>
        </div>
        {sharedFiles.length > 0 ? (
          <div className="space-y-2">
            {sharedFiles.map((f, idx) => (
              <div
                key={f.id || f.name || idx}
                className="p-2.5 rounded-2xl bg-[#F8FAFC] border border-slate-100 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2 truncate">
                  <FileText size={15} className="text-indigo-600 shrink-0" />
                  {f.url && isSafeHttpUrl(f.url) ? (
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-slate-700 font-medium hover:text-indigo-600"
                    >
                      {f.name}
                    </a>
                  ) : (
                    <span className="truncate text-slate-700 font-medium">
                      {f.name}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-slate-400 font-semibold shrink-0 pl-2">
                  {f.size || "—"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">No shared files in this thread.</p>
        )}
      </div>

      <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-700">
        <div className="flex items-center gap-2">
          <Bell size={16} className="text-slate-400" />
          <span className="font-semibold">Mute Notifications</span>
        </div>
        <input
          type="checkbox"
          checked={Boolean(muted)}
          onChange={(e) => onToggleMute?.(e.target.checked)}
          className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
        />
      </div>
    </div>
  );
};

export default ChatUserProfile;
