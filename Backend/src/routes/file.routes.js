import express from "express";
import {
  getWorkspaceFiles,
  createFileFolder,
  uploadWorkspaceFiles,
  deleteWorkspaceFile,
} from "../controllers/file.controller.js";
import { protect } from "../middlewares/auth.middleware.js";
import { uploadAttachments } from "../middlewares/upload.middleware.js";
import { uploadRateLimiter } from "../middlewares/rateLimit.middleware.js";

const router = express.Router();

router.use(protect);

router.get("/", getWorkspaceFiles);
router.post("/folders", createFileFolder);
router.post("/upload", uploadRateLimiter, uploadAttachments(true), uploadWorkspaceFiles);
router.delete("/:id", deleteWorkspaceFile);

export default router;
