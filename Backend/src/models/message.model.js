import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    threadType: {
      type: String,
      enum: ["channel", "dm"],
      required: true,
    },
    channel: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Channel",
      default: null,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    text: {
      type: String,
      required: [true, "Message text cannot be empty"],
      trim: true,
      maxlength: [4000, "Message text cannot exceed 4000 characters"],
    },
    attachment: {
      title: { type: String, default: "" },
      type: { type: String, default: "" },
      size: { type: String, default: "" },
      url: { type: String, default: "" },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

messageSchema.index({ threadType: 1, channel: 1, createdAt: 1 });
messageSchema.index({ threadType: 1, sender: 1, recipient: 1, createdAt: 1 });

const MessageModel = mongoose.model("Message", messageSchema);

export default MessageModel;
