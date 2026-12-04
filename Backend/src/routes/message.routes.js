import express from "express";
import {
  getChannels,
  getMessagesThread,
  sendMessage,
  toggleMuteThread,
} from "../controllers/message.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = express.Router();

router.use(protect);

router.get("/channels", getChannels);
router.get("/thread", getMessagesThread);
router.post("/", sendMessage);
router.patch("/mute", toggleMuteThread);

export default router;
