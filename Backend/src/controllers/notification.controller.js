import mongoose from "mongoose";
import NotificationModel from "../models/notification.model.js";
import AuditLogModel from "../models/auditLog.model.js";
import TaskModel from "../models/task.model.js";
import CommentModel from "../models/comment.model.js";

/**
 * @desc    Get current user's notifications
 * @route   GET /api/notifications
 * @access  Private
 */
export const getNotifications = async (req, res) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      NotificationModel.find({
        recipient: req.user._id,
      })
        .populate("sender", "name email avatar username")
        .populate("relatedProject", "name key color")
        .populate("relatedTask", "title status")
        .sort({ createdAt: -1 })
        .limit(50),
      NotificationModel.countDocuments({
        recipient: req.user._id,
        isRead: false,
      }),
    ]);

    return res.status(200).json({
      success: true,
      count: notifications.length,
      unreadCount,
      notifications,
      data: notifications,
    });
  } catch (error) {
    console.error("getNotifications error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching notifications",
    });
  }
};

/**
 * @desc    Get current member's personalized notification & activity logs
 * @route   GET /api/notifications/logs
 * @access  Private
 */
export const getMemberPersonalizedLogs = async (req, res) => {
  try {
    const userId = req.user._id;

    const [notifications, recentTasks, recentComments, deletionLogs] =
      await Promise.all([
        NotificationModel.find({ recipient: userId })
          .populate("sender", "name email avatar username")
          .populate("relatedProject", "name key color")
          .populate("relatedTask", "title status")
          .sort({ createdAt: -1 })
          .limit(25),
        TaskModel.find({
          $or: [{ creator: userId }, { assignees: userId }],
        })
          .populate("project", "name key color")
          .populate("creator", "name email avatar username")
          .sort({ updatedAt: -1 })
          .limit(20),
        CommentModel.find({ author: userId })
          .populate("task", "title status")
          .populate("project", "name key color")
          .sort({ createdAt: -1 })
          .limit(15),
        AuditLogModel.find({ deletedBy: userId })
          .sort({ createdAt: -1 })
          .limit(15),
      ]);

    const logs = [];

    for (const n of notifications) {
      logs.push({
        id: `notif-${n._id}`,
        source: "notification",
        category: n.type || "general",
        title: n.title,
        message: n.message,
        actor: n.sender || null,
        link: n.link || (n.relatedTask?._id ? `/tasks/${n.relatedTask._id}` : ""),
        projectName: n.relatedProject?.name || "",
        taskTitle: n.relatedTask?.title || "",
        isRead: Boolean(n.isRead),
        timestamp: n.createdAt,
      });
    }

    for (const t of recentTasks) {
      const isCreator =
        (t.creator?._id || t.creator)?.toString() === userId.toString();
      logs.push({
        id: `task-${t._id}-${new Date(t.updatedAt || t.createdAt).getTime()}`,
        source: "task",
        category: isCreator ? "task_created" : "task_assigned",
        title: isCreator ? "Task Created / Updated" : "Assigned Task Activity",
        message: `"${t.title}" (${t.status || "TODO"})${
          t.project?.name ? ` in ${t.project.name}` : ""
        }`,
        actor: t.creator || null,
        link: `/tasks/${t._id}`,
        projectName: t.project?.name || t.projectName || "",
        taskTitle: t.title,
        isRead: true,
        timestamp: t.updatedAt || t.createdAt,
      });
    }

    for (const c of recentComments) {
      logs.push({
        id: `comment-${c._id}`,
        source: "comment",
        category: "comment",
        title: "You Commented on Task",
        message: c.task?.title
          ? `On "${c.task.title}": "${(c.content || "").slice(0, 80)}${
              (c.content || "").length > 80 ? "..." : ""
            }"`
          : c.content,
        actor: {
          _id: userId,
          name: req.user.name,
          email: req.user.email,
          avatar: req.user.avatar,
        },
        link: c.task?._id ? `/tasks/${c.task._id}` : "",
        projectName: c.project?.name || "",
        taskTitle: c.task?.title || "",
        isRead: true,
        timestamp: c.createdAt,
      });
    }

    for (const d of deletionLogs) {
      logs.push({
        id: `audit-${d._id}`,
        source: "audit",
        category: "task_deleted",
        title: "Task Deleted",
        message: `Deleted "${d.taskTitle}"${
          d.projectName ? ` (${d.projectName})` : ""
        } — ${d.reason}`,
        actor: {
          _id: userId,
          name: d.deletedByName || req.user.name,
          email: d.deletedByEmail || req.user.email,
          avatar: req.user.avatar,
        },
        link: "",
        projectName: d.projectName || "",
        taskTitle: d.taskTitle,
        isRead: true,
        timestamp: d.timestamp || d.createdAt,
      });
    }

    logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const trimmedLogs = logs.slice(0, 50);

    return res.status(200).json({
      success: true,
      count: trimmedLogs.length,
      logs: trimmedLogs,
      data: trimmedLogs,
    });
  } catch (error) {
    console.error("getMemberPersonalizedLogs error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching personalized member logs",
    });
  }
};

/**
 * @desc    Mark a notification as read
 * @route   PATCH /api/notifications/:id/read
 * @access  Private
 */
export const markNotificationAsRead = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID format",
      });
    }

    const notification = await NotificationModel.findOneAndUpdate(
      { _id: id, recipient: req.user._id },
      { $set: { isRead: true } },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    return res.status(200).json({
      success: true,
      notification,
      data: notification,
    });
  } catch (error) {
    console.error("markNotificationAsRead error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error marking notification as read",
    });
  }
};

/**
 * @desc    Mark all user's notifications as read
 * @route   PATCH /api/notifications/read-all
 * @access  Private
 */
export const markAllNotificationsAsRead = async (req, res) => {
  try {
    await NotificationModel.updateMany(
      { recipient: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
    });
  } catch (error) {
    console.error("markAllNotificationsAsRead error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error marking all notifications as read",
    });
  }
};
