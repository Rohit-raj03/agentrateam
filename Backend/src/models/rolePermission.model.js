import mongoose from "mongoose";

export const DEFAULT_ROLE_PERMISSIONS_MATRIX = {
  Admin: {
    manage_users: true,
    manage_projects: true,
    manage_tasks: true,
    manage_teams: true,
    view_analytics: true,
    manage_settings: true,
  },
  "Project Manager": {
    manage_users: false,
    manage_projects: true,
    manage_tasks: true,
    manage_teams: true,
    view_analytics: true,
    manage_settings: false,
  },
  Member: {
    manage_users: false,
    manage_projects: true,
    manage_tasks: true,
    manage_teams: false,
    view_analytics: false,
    manage_settings: false,
  },
};

const rolePermissionSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      required: true,
      unique: true,
      enum: ["Admin", "Project Manager", "Member"],
    },
    permissions: {
      manage_users: { type: Boolean, default: false },
      manage_projects: { type: Boolean, default: true },
      manage_tasks: { type: Boolean, default: true },
      manage_teams: { type: Boolean, default: false },
      view_analytics: { type: Boolean, default: false },
      manage_settings: { type: Boolean, default: false },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const RolePermissionModel = mongoose.model(
  "RolePermission",
  rolePermissionSchema
);

export default RolePermissionModel;
