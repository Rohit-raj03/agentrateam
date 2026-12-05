import mongoose from "mongoose";

export const FILE_ACTIVITY_ACTIONS = Object.freeze([
  "FILE_UPLOADED",
  "FILE_VERSION_UPLOADED",
  "FILE_VERSION_RESTORED",
  "FILE_RENAMED",
  "FILE_MOVED",
  "FILE_TRASHED",
  "FILE_RESTORED",
  "FILE_PERMANENTLY_DELETED",
  "FILE_PREVIEWED",
  "FILE_DOWNLOADED",
  "FOLDER_CREATED",
  "FOLDER_RENAMED",
  "FOLDER_MOVED",
  "FOLDER_TRASHED",
  "FOLDER_RESTORED",
  "FOLDER_PERMANENTLY_DELETED",
  "PERMISSIONS_CHANGED",
  "RESOURCE_STARRED",
  "RESOURCE_UNSTARRED",
]);

const fileActivitySchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
      index: true,
    },
    projectName: {
      type: String,
      default: "",
      trim: true,
    },
    resourceType: {
      type: String,
      enum: ["file", "folder"],
      required: true,
    },
    file: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WorkspaceFile",
      default: null,
      index: true,
    },
    folder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FileFolder",
      default: null,
      index: true,
    },
    resourceName: {
      type: String,
      required: true,
      trim: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    actorName: {
      type: String,
      default: "Team Member",
      trim: true,
    },
    action: {
      type: String,
      enum: FILE_ACTIVITY_ACTIONS,
      required: true,
      index: true,
    },
    details: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        ret.id = ret._id?.toString();
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

fileActivitySchema.index({ project: 1, timestamp: -1 });
fileActivitySchema.index({ file: 1, timestamp: -1 });
fileActivitySchema.index({ folder: 1, timestamp: -1 });
fileActivitySchema.index({ actor: 1, timestamp: -1 });

const FileActivityModel = mongoose.model("FileActivity", fileActivitySchema);

export default FileActivityModel;
