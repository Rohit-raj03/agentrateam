import mongoose from "mongoose";

const workspaceFileSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "File name is required"],
      trim: true,
    },
    url: {
      type: String,
      required: [true, "File URL is required"],
      trim: true,
    },
    fileId: {
      type: String,
      default: "",
      trim: true,
    },
    mimeType: {
      type: String,
      default: "application/octet-stream",
      trim: true,
    },
    fileType: {
      type: String,
      default: "document",
      trim: true,
    },
    sizeBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    folder: {
      type: String,
      default: "General",
      trim: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

workspaceFileSchema.index({ uploadedBy: 1, createdAt: -1 });
workspaceFileSchema.index({ folder: 1 });

const WorkspaceFileModel = mongoose.model("WorkspaceFile", workspaceFileSchema);

export default WorkspaceFileModel;
