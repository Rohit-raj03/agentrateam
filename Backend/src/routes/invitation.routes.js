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

// 2. Protected Invitation Routes (Managers can view non-admin invitations; only Admin can mutate)
router.use(protect);
router.get("/", requireManagerOrAdmin, getInvitations);

// Strict Admin-only invitation actions
router.post("/", requireAdmin, createInvitation);
router.post("/:id/resend", requireAdmin, resendInvitation);
router.patch("/:id/status", requireAdmin, updateInvitationStatus);
router.delete("/:id", requireAdmin, revokeInvitation);

export default router;
