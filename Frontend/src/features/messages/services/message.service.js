import { apiClient } from "../../../shared/api/apiClient.js";

/**
 * Service: Persistent Messaging API
 * Layer: features/messages/services/
 */
export const messageService = {
  getChannels: async () => {
    const res = await apiClient.get("/messages/channels");
    return res;
  },

  getThread: async (type, targetId) => {
    const res = await apiClient.get("/messages/thread", { type, targetId });
    return res;
  },

  sendMessage: async (payload) => {
    const res = await apiClient.post("/messages", payload);
    return res;
  },

  toggleMute: async (payload) => {
    const res = await apiClient.patch("/messages/mute", payload);
    return res;
  },
};

export default messageService;
