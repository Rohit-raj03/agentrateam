import mongoose from "mongoose";
import ChannelModel from "../models/channel.model.js";
import MessageModel from "../models/message.model.js";
import UserModel from "../models/user.model.js";
import NotificationModel from "../models/notification.model.js";

const DEFAULT_CHANNELS = [
  { name: "general", description: "Company-wide discussions and updates" },
  { name: "project-announcements", description: "Milestones and project launches" },
  { name: "dev-team", description: "Engineering and technical coordination" },
];

const ensureDefaultChannels = async () => {
  const count = await ChannelModel.countDocuments();
  if (count === 0) {
    await ChannelModel.insertMany(DEFAULT_CHANNELS).catch(() => null);
  }
  return ChannelModel.find().sort({ createdAt: 1 }).lean();
};

const formatMessageDoc = (msg, currentUserId) => {
  const senderObj = msg.sender || {};
  const senderId = (senderObj._id || senderObj).toString();
  return {
    id: msg._id.toString(),
    _id: msg._id.toString(),
    threadType: msg.threadType,
    senderId,
    sender: senderObj.name || senderObj.username || "Team Member",
    senderAvatar: senderObj.avatar || "",
    text: msg.text,
    attachment: msg.attachment?.title ? msg.attachment : null,
    createdAt: msg.createdAt,
    time: new Date(msg.createdAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    isMe: senderId === currentUserId.toString(),
  };
};

/**
 * @desc    Get persistent messaging channels
 * @route   GET /api/messages/channels
 * @access  Private
 */
export const getChannels = async (req, res) => {
  try {
    const channels = await ensureDefaultChannels();
    return res.status(200).json({
      success: true,
      channels: channels.map((c) => ({
        id: c._id.toString(),
        _id: c._id.toString(),
        name: c.name,
        description: c.description || "",
        type: "channel",
      })),
    });
  } catch (error) {
    console.error("getChannels error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching channels",
    });
  }
};

/**
 * @desc    Get persisted messages & shared files for a channel or DM thread
 * @route   GET /api/messages/thread?type=channel|dm&targetId=...
 * @access  Private
 */
export const getMessagesThread = async (req, res) => {
  try {
    const { type = "channel", targetId } = req.query || {};
    if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) {
      return res.status(400).json({
        success: false,
        message: "Valid conversation targetId is required",
      });
    }

    const userId = req.user._id;
    const query =
      type === "dm"
        ? {
            threadType: "dm",
            $or: [
              { sender: userId, recipient: targetId },
              { sender: targetId, recipient: userId },
            ],
          }
        : {
            threadType: "channel",
            channel: targetId,
          };

    const [docs, me] = await Promise.all([
      MessageModel.find(query)
        .populate("sender", "name username email avatar")
        .sort({ createdAt: 1 })
        .limit(150)
        .lean(),
      UserModel.findById(userId).select("mutedConversations").lean(),
    ]);

    const threadKey = `${type}:${targetId}`;
    const muted = Array.isArray(me?.mutedConversations)
      ? me.mutedConversations.includes(threadKey)
      : false;

    const messages = docs.map((d) => formatMessageDoc(d, userId));
    const sharedFiles = messages
      .filter((m) => m.attachment?.title)
      .map((m) => ({
        id: m.id,
        name: m.attachment.title,
        size: m.attachment.size || "—",
        url: m.attachment.url || "",
      }));

    return res.status(200).json({
      success: true,
      messages,
      sharedFiles,
      muted,
    });
  } catch (error) {
    console.error("getMessagesThread error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching conversation messages",
    });
  }
};

/**
 * @desc    Send a persisted message to a channel or colleague DM
 * @route   POST /api/messages
 * @access  Private
 */
export const sendMessage = async (req, res) => {
  try {
    const { threadType = "channel", targetId, text, attachment } = req.body || {};
    if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) {
      return res.status(400).json({
        success: false,
        message: "Valid target conversation ID is required",
      });
    }
    if (!text || !String(text).trim()) {
      return res.status(400).json({
        success: false,
        message: "Message text cannot be empty",
      });
    }

    const payload = {
      threadType: threadType === "dm" ? "dm" : "channel",
      sender: req.user._id,
      text: String(text).trim(),
      ...(threadType === "dm" ? { recipient: targetId } : { channel: targetId }),
      ...(attachment?.title && { attachment }),
    };

    const created = await MessageModel.create(payload);
    const populated = await MessageModel.findById(created._id)
      .populate("sender", "name username email avatar")
      .lean();

    if (threadType === "dm" && targetId.toString() !== req.user._id.toString()) {
      const recipientUser = await UserModel.findById(targetId)
        .select("notificationPreferences mutedConversations")
        .lean();
      const prefsAllow = recipientUser?.notificationPreferences?.directMessages !== false;
      const recipientMuted = Array.isArray(recipientUser?.mutedConversations)
        ? recipientUser.mutedConversations.includes(`dm:${req.user._id.toString()}`)
        : false;
      if (prefsAllow && !recipientMuted) {
        await NotificationModel.create({
          recipient: targetId,
          sender: req.user._id,
          type: "comment",
          title: "New direct message",
          message: `${req.user.name || "A teammate"}: ${String(text).trim().slice(0, 80)}`,
          link: "/messages",
        }).catch(() => null);
      }
    }

    return res.status(201).json({
      success: true,
      message: formatMessageDoc(populated, req.user._id),
    });
  } catch (error) {
    console.error("sendMessage error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error sending message",
    });
  }
};

/**
 * @desc    Toggle mute notifications state for a conversation thread
 * @route   PATCH /api/messages/mute
 * @access  Private
 */
export const toggleMuteThread = async (req, res) => {
  try {
    const { threadType = "channel", targetId, muted } = req.body || {};
    if (!targetId) {
      return res.status(400).json({
        success: false,
        message: "targetId is required",
      });
    }

    const threadKey = `${threadType === "dm" ? "dm" : "channel"}:${targetId}`;
    const shouldMute = Boolean(muted);
    const updateOp = shouldMute
      ? { $addToSet: { mutedConversations: threadKey } }
      : { $pull: { mutedConversations: threadKey } };

    await UserModel.findByIdAndUpdate(req.user._id, updateOp);
    return res.status(200).json({
      success: true,
      muted: shouldMute,
    });
  } catch (error) {
    console.error("toggleMuteThread error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating mute setting",
    });
  }
};
