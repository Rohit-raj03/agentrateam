import React, { useState, useRef, useEffect } from "react";
import {
  Activity,
  Bell,
  Check,
  CheckCheck,
  FileText,
  Plus,
  RefreshCw,
  History,
  AtSign,
  UserPlus,
  MessageSquare,
  CheckCircle2,
  FolderPlus,
  Trash2,
  Clock,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { useNotifications } from "../hooks/useNotifications.js";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { openTaskOverview } from "../../tasks/store/taskSlice.js";

const TYPE_META = {
  assignment: {
    label: "Assigned",
    icon: UserPlus,
    badgeClass: "bg-[var(--color-primary)]/10 text-[var(--color-primary)]",
    miniIcon: UserPlus,
    miniBgClass: "bg-[var(--color-primary)] text-white",
    systemIcon: FileText,
  },
  mention: {
    label: "Mention",
    icon: AtSign,
    badgeClass: "bg-amber-50 text-amber-700",
    miniIcon: Activity,
    miniBgClass: "bg-slate-700 text-white",
    systemIcon: FileText,
  },
  comment: {
    label: "Comment",
    icon: MessageSquare,
    badgeClass: "bg-sky-50 text-sky-700",
    miniIcon: Activity,
    miniBgClass: "bg-slate-700 text-white",
    systemIcon: FileText,
  },
  status_change: {
    label: "Status",
    icon: CheckCircle2,
    badgeClass: "bg-emerald-50 text-emerald-700",
    miniIcon: Check,
    miniBgClass: "bg-emerald-500 text-white",
    systemIcon: CheckCircle2,
  },
  project_invite: {
    label: "Project",
    icon: FolderPlus,
    badgeClass: "bg-[var(--color-primary)]/10 text-[var(--color-primary)]",
    miniIcon: Plus,
    miniBgClass: "bg-emerald-500 text-white",
    systemIcon: FileText,
  },
  task_created: {
    label: "Created",
    icon: CheckCircle2,
    badgeClass: "bg-[var(--color-primary)]/10 text-[var(--color-primary)]",
    miniIcon: Plus,
    miniBgClass: "bg-emerald-500 text-white",
    systemIcon: CheckCircle2,
  },
  task_assigned: {
    label: "Task",
    icon: UserPlus,
    badgeClass: "bg-slate-100 text-slate-600",
    miniIcon: UserPlus,
    miniBgClass: "bg-[var(--color-primary)] text-white",
    systemIcon: FileText,
  },
  task_deleted: {
    label: "Deleted",
    icon: Trash2,
    badgeClass: "bg-rose-50 text-rose-700",
    miniIcon: Activity,
    miniBgClass: "bg-slate-700 text-white",
    systemIcon: FileText,
  },
  general: {
    label: "Task",
    icon: Bell,
    badgeClass: "bg-slate-100 text-slate-600",
    miniIcon: Activity,
    miniBgClass: "bg-slate-700 text-white",
    systemIcon: FileText,
  },
};

function normalizeInlineText(text) {
  if (typeof text !== "string") return "";
  return text.replace(/\s+/g, " ").trim();
}

const NotificationAvatarBadge = ({ actor, meta }) => {
  const MiniIcon = meta.miniIcon || Activity;
  const SystemIcon = meta.systemIcon || FileText;

  return (
    <div className="relative w-10 h-10 shrink-0 mt-0.5">
      {actor ? (
        <Avatar
          src={actor.avatar}
          name={actor.name}
          email={actor.email}
          size="md"
          className="w-10 h-10"
        />
      ) : (
        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
          <SystemIcon className="w-4 h-4" aria-hidden="true" />
        </div>
      )}
      <span
        className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full ring-2 ring-white flex items-center justify-center ${meta.miniBgClass}`}
        aria-hidden="true"
      >
        <MiniIcon className="w-2.5 h-2.5" />
      </span>
    </div>
  );
};

function formatRelativeTime(dateInput) {
  if (!dateInput) return "";
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return "";

  const diffSeconds = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 1000),
  );
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function isSafeInternalRoute(link) {
  return (
    typeof link === "string" && link.startsWith("/") && !link.startsWith("//")
  );
}

function extractTaskIdFromLink(link) {
  if (typeof link !== "string") return null;
  const match = link.match(/^\/tasks\/([a-fA-F0-9]{24})/);
  return match ? match[1] : null;
}

/**
 * Feature Component: NotificationDropdown
 * Layer: features/notifications/components/
 * Responsibility: Interactive Navbar notification bell popover displaying real-time
 * member notifications and personalized member activity logs.
 */
export const NotificationDropdown = ({ onOpen }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const {
    notifications = [],
    unreadCount = 0,
    logs = [],
    loading,
    logsLoading,
    markAsRead,
    markAllAsRead,
    refreshNotifications,
    fetchLogs,
  } = useNotifications();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("notifications");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleClickOutside, true);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handleClickOutside, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        onOpen?.();
        refreshNotifications(true).catch(() => {});
        fetchLogs(true).catch(() => {});
      }
      return next;
    });
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.allSettled([refreshNotifications(true), fetchLogs(true)]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleNotificationClick = (item) => {
    const id = item.id || item._id;
    const isUnread = !item.read && !item.isRead;
    if (isUnread && id) {
      markAsRead(id);
    }
    setIsOpen(false);
    const taskId =
      extractTaskIdFromLink(item.link) ||
      item.relatedTask?._id ||
      item.relatedTask?.id;
    if (taskId) {
      dispatch(openTaskOverview(taskId));
      return;
    }
    if (isSafeInternalRoute(item.link)) {
      navigate(item.link);
    }
  };

  const handleLogClick = (log) => {
    if (
      log.source === "notification" &&
      !log.isRead &&
      log.id?.startsWith("notif-")
    ) {
      markAsRead(log.id.replace("notif-", ""));
    }
    const taskId = extractTaskIdFromLink(log.link);
    if (taskId) {
      setIsOpen(false);
      dispatch(openTaskOverview(taskId));
      return;
    }
    if (isSafeInternalRoute(log.link)) {
      setIsOpen(false);
      navigate(log.link);
    }
  };

  const visibleNotifications = onlyUnread
    ? notifications.filter((n) => !n.read && !n.isRead)
    : notifications;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifications"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className="t-surface-neutral w-9 h-9 rounded-lg border-0 flex items-center justify-center text-slate-600 hover:text-primary transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
      >
        <Bell className="w-4.5 h-4.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-4.5 h-4.5 px-1 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-surface-input">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Notifications and personalized member logs"
          className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-100 z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/12 text-primary">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {activeTab === "notifications" && unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary-hover px-2 py-1 rounded-lg hover:bg-primary/10 transition-colors cursor-pointer"
                >
                  <CheckCheck size={13} />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRefresh}
                title="Refresh notifications and logs"
                aria-label="Refresh notifications and logs"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <RefreshCw
                  size={14}
                  className={isRefreshing ? "animate-spin text-primary" : ""}
                />
              </button>
            </div>
          </div>

          {/* Mode Tabs: Notifications vs Member Personalized Logs */}
          <div className="px-3 pt-2.5 pb-2 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab("notifications")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] transition-colors cursor-pointer ${
                  activeTab === "notifications"
                    ? "bg-white text-slate-900 font-semibold shadow-sm"
                    : "font-medium text-slate-500 hover:text-slate-800"
                }`}
              >
                <Bell size={12} />
                <span>Updates</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("logs");
                  fetchLogs().catch(() => {});
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] transition-colors cursor-pointer ${
                  activeTab === "logs"
                    ? "bg-white text-slate-900 font-semibold shadow-sm"
                    : "font-medium text-slate-500 hover:text-slate-800"
                }`}
              >
                <History size={12} />
                <span>My Logs</span>
              </button>
            </div>

            {activeTab === "notifications" && (
              <button
                type="button"
                onClick={() => setOnlyUnread((prev) => !prev)}
                aria-pressed={onlyUnread}
                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-xs font-medium cursor-pointer transition-colors ${
                  onlyUnread
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full transition-colors ${
                    onlyUnread ? "bg-primary" : "bg-slate-300"
                  }`}
                  aria-hidden="true"
                />
                <span>Unread</span>
              </button>
            )}
          </div>

          {/* Body List */}
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 notification-scrollbar">
            {activeTab === "notifications" ? (
              loading && visibleNotifications.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Loading notifications...
                </div>
              ) : visibleNotifications.length === 0 ? (
                <div className="py-10 px-4 text-center">
                  <Bell size={22} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-xs font-semibold text-slate-600">
                    {onlyUnread
                      ? "No unread notifications"
                      : "You're all caught up"}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Task assignments, mentions, comments, and status updates
                    appear here.
                  </p>
                </div>
              ) : (
                visibleNotifications.map((item) => {
                  const id = item.id || item._id;
                  const isUnread = !item.read && !item.isRead;
                  const meta = TYPE_META[item.type] || TYPE_META.general;
                  const TypeIcon = meta.icon;

                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleNotificationClick(item)}
                      className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                        isUnread
                          ? "bg-primary/4 hover:bg-primary/8"
                          : "bg-white hover:bg-slate-50/90"
                      }`}
                    >
                      <NotificationAvatarBadge
                        actor={item.sender}
                        meta={meta}
                      />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {item.title || "Notification"}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 leading-snug line-clamp-2 mt-0.5">
                          {normalizeInlineText(item.message)}
                        </p>
                        <div className="flex items-center gap-2 mt-1.5">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${meta.badgeClass}`}
                          >
                            <TypeIcon size={10} />
                            {meta.label}
                          </span>
                          {item.relatedProject?.name && (
                            <span className="text-[10px] text-slate-400 truncate">
                              {item.relatedProject.name}
                            </span>
                          )}
                        </div>
                      </div>

                      {isUnread && (
                        <span
                          className="w-2 h-2 rounded-full bg-primary shrink-0 mt-2"
                          title="Unread"
                        />
                      )}
                    </button>
                  );
                })
              )
            ) : logsLoading && logs.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Loading your personalized logs...
              </div>
            ) : logs.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <History size={22} className="mx-auto text-slate-300 mb-2" />
                <p className="text-xs font-semibold text-slate-600">
                  No personal activity logs yet
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Your task updates, comments, mentions, and assignments will
                  appear here.
                </p>
              </div>
            ) : (
              logs.map((log) => {
                const meta = TYPE_META[log.category] || TYPE_META.general;
                const LogIcon = meta.icon;
                const clickable = isSafeInternalRoute(log.link);
                const actor = log.actor || log.sender || log.user || null;
                const isUnreadLog =
                  log.source === "notification" && !log.isRead;

                return (
                  <div
                    key={log.id}
                    role={clickable ? "button" : undefined}
                    tabIndex={clickable ? 0 : undefined}
                    onClick={() => clickable && handleLogClick(log)}
                    onKeyDown={(e) => {
                      if (clickable && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        handleLogClick(log);
                      }
                    }}
                    className={`px-4 py-3 flex items-start gap-3 transition-colors ${
                      isUnreadLog
                        ? "bg-primary/4 hover:bg-primary/8"
                        : "bg-white hover:bg-slate-50/90"
                    } ${clickable ? "cursor-pointer" : ""}`}
                  >
                    <NotificationAvatarBadge actor={actor} meta={meta} />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {log.title}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 shrink-0">
                          <Clock size={10} />
                          {formatRelativeTime(log.timestamp)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 leading-snug line-clamp-2 mt-0.5">
                        {normalizeInlineText(log.message)}
                      </p>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${meta.badgeClass}`}
                        >
                          <LogIcon size={10} />
                          {meta.label}
                        </span>
                        {log.projectName && (
                          <span className="text-[10px] text-slate-400 truncate">
                            {log.projectName}
                          </span>
                        )}
                      </div>
                    </div>

                    {isUnreadLog && (
                      <span
                        className="w-2 h-2 rounded-full bg-primary shrink-0 mt-2"
                        title="Unread"
                      />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationDropdown;
