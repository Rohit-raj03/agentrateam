import express from "express";
import {
  createInvitation,
  getInvitations,
  resendInvitation,
  revokeInvitation,
  updateInvitationStatus,
  verifyInvitationToken,
  acceptInvitation,
} from "../controllers/invitation.controller.js";
import { protect, requireAdmin, requireManagerOrAdmin } from "../middlewares/auth.middleware.js";

const router = express.Router();

// 1. Public Ingress Routes for Invited Employees
router.get("/verify/:token", verifyInvitationToken);
router.post("/accept", acceptInvitation);

// 2. Protected Invitation Routes (Managers can view non-admin & manage member invitations)
router.use(protect);
router.get("/", requireManagerOrAdmin, getInvitations);

// Invitation mutations (Managers are restricted strictly to 'member' invitations in controller)
router.post("/", requireManagerOrAdmin, createInvitation);
router.post("/:id/resend", requireManagerOrAdmin, resendInvitation);
router.patch("/:id/status", requireManagerOrAdmin, updateInvitationStatus);
router.delete("/:id", requireManagerOrAdmin, revokeInvitation);

export default router;
