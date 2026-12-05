import mongoose from "mongoose";

const systemAuditLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    actorName: {
      type: String,
      default: "System",
      trim: true,
    },
    actorAvatar: {
      type: String,
      default: "",
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    resource: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ["Projects", "Tasks", "Users", "Teams", "Security", "Settings", "Invitations", "Files", "General"],
      default: "General",
    },
    details: {
      type: String,
      default: "",
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

systemAuditLogSchema.index({ timestamp: -1 });
systemAuditLogSchema.index({ category: 1, timestamp: -1 });
systemAuditLogSchema.index({ actor: 1 });

const SystemAuditLogModel = mongoose.model(
  "SystemAuditLog",
  systemAuditLogSchema
);

export default SystemAuditLogModel;
