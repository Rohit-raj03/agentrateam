import mongoose from "mongoose";

const fileFolderSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Folder name is required"],
      trim: true,
      maxlength: [80, "Folder name cannot exceed 80 characters"],
    },
    category: {
      type: String,
      default: "custom",
      trim: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    createdBy: {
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

fileFolderSchema.index({ name: 1, createdBy: 1 });

const FileFolderModel = mongoose.model("FileFolder", fileFolderSchema);

export default FileFolderModel;
