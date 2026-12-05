import mongoose from "mongoose";

const fileVersionSchema = new mongoose.Schema(
  {
    file: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WorkspaceFile",
      required: true,
      index: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
    versionNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    originalName: {
      type: String,
      trim: true,
      default: "",
    },
    mimeType: {
      type: String,
      default: "application/octet-stream",
      trim: true,
    },
    extension: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
    },
    sizeBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    storageProvider: {
      type: String,
      enum: ["imagekit"],
      default: "imagekit",
    },
    storageFileId: {
      type: String,
      default: "",
      trim: true,
    },
    storagePath: {
      type: String,
      default: "",
      trim: true,
    },
    url: {
      type: String,
      required: true,
      trim: true,
    },
    thumbnailUrl: {
      type: String,
      default: "",
      trim: true,
    },
    checksumSha256: {
      type: String,
      default: "",
      trim: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    changeNote: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Change note cannot exceed 500 characters"],
    },
    restoredFromVersion: {
      type: Number,
      default: null,
    },
    isCurrent: {
      type: Boolean,
      default: true,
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

fileVersionSchema.index({ file: 1, versionNumber: -1 }, { unique: true });
fileVersionSchema.index({ storageFileId: 1 }, { sparse: true });

const FileVersionModel = mongoose.model("FileVersion", fileVersionSchema);

export default FileVersionModel;
