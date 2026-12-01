import React from "react";
import { Bell, History } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { useNotifications } from "../../notifications/hooks/useNotifications.js";
import { openTaskOverview } from "../../tasks/store/taskSlice.js";

function isSafeInternalRoute(link) {
  return typeof link === "string" && link.startsWith("/") && !link.startsWith("//");
}

function extractTaskIdFromLink(link) {
  if (typeof link !== "string") return null;
  const match = link.match(/^\/tasks\/([a-fA-F0-9]{24})/);
  return match ? match[1] : null;
}

/**
 * Feature Component: MessagesWidget
 * Displays personalized recent activities & notifications for the logged-in user only.
 */
export const MessagesWidget = ({ recentActivities = null, loading = false }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { notifications = [], unreadCount = 0, markAsRead } = useNotifications();

  const items =
    notifications.length > 0
      ? notifications.slice(0, 4).map((n) => ({
          id: n._id || n.id,
          notifId: n._id || n.id,
          title:
            n.title ||
            (n.sender?.name ? `From ${n.sender.name}` : "Notification"),
          message: n.message,
          link: n.link,
          isUnread: !n.read && !n.isRead,
          source: "notification",
        }))
      : Array.isArray(recentActivities)
      ? recentActivities.slice(0, 4).map((a) => ({
          id: a.id,
          notifId: a.id?.startsWith("notif-") ? a.id.replace("notif-", "") : null,
          title: a.title,
          message: a.message,
          link: a.link,
          isUnread: false,
          source: a.source || "task_log",
        }))
      : [];

  const handleOpenItem = (item) => {
    if (item.notifId && item.isUnread) {
      markAsRead(item.notifId);
    }
    const taskId = extractTaskIdFromLink(item.link);
    if (taskId) {
      dispatch(openTaskOverview(taskId));
      return;
    }
    if (isSafeInternalRoute(item.link)) {
      navigate(item.link);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-xl bg-indigo-50 text-primary">
            <Bell size={16} />
          </div>
          <h3 className="text-base font-bold text-slate-900 tracking-tight">
            My Recent Activities
          </h3>
        </div>
        {items.length > 0 && (
          <span className="text-xs font-semibold text-primary">
            {unreadCount > 0 ? `${unreadCount} unread` : `${items.length} recent`}
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        {loading && items.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl">
            Loading your recent activity...
          </div>
        ) : items.length > 0 ? (
          items.map((item) => {
            const clickable = isSafeInternalRoute(item.link) || item.isUnread;
            return (
              <div
                key={item.id}
                role={clickable ? "button" : undefined}
                tabIndex={clickable ? 0 : undefined}
                onClick={() => clickable && handleOpenItem(item)}
                onKeyDown={(e) => {
                  if (clickable && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    handleOpenItem(item);
                  }
                }}
                className={`flex items-start gap-3 p-2.5 rounded-2xl border transition-all group shadow-2xs ${
                  clickable ? "cursor-pointer" : ""
                } ${
                  item.isUnread
                    ? "bg-indigo-50/40 border-indigo-100 hover:bg-indigo-50/70"
                    : "bg-slate-50/70 border-slate-100/80 hover:bg-white"
                }`}
              >
                <div className="w-8 h-8 rounded-full bg-indigo-50 text-primary flex items-center justify-center shrink-0 mt-0.5">
                  {item.source === "notification" ? (
                    <Bell size={14} />
                  ) : (
                    <History size={14} />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-900 leading-tight group-hover:text-primary transition-colors truncate">
                      {item.title}
                    </h4>
                    {item.isUnread && (
                      <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] font-medium text-slate-600 line-clamp-2 mt-0.5 leading-relaxed">
                    {item.message}
                  </p>
                </div>
              </div>
            );
          })
        ) : (
          <div className="p-4 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
            No personal alerts or activities yet. Updates on your tasks and projects appear here.
          </div>
        )}
      </div>
    </div>
  );
};

export default MessagesWidget;
