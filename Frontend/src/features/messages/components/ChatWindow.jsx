import React, { useState, useEffect } from "react";
import {
  Send,
  MoreVertical,
  FileText,
  ExternalLink,
  ArrowLeft,
  MessageSquare,
} from "lucide-react";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { messageService } from "../services/message.service.js";
import { showToast } from "../../../shared/utils/toast.js";
import { isSafeHttpUrl } from "../../../shared/utils/isSafeHttpUrl.js";

/**
 * Feature Component: ChatWindow
 * Layer: features/messages/components/
 * Responsibility: Server-persisted channel & direct message conversation stream.
 */
export const ChatWindow = ({
  activeChat,
  onToggleProfile,
  onBack,
  onThreadMetaLoaded,
}) => {
  const [inputText, setInputText] = useState("");
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const threadType = activeChat?.type === "dm" ? "dm" : "channel";
  const targetId = activeChat?.id;

  useEffect(() => {
    if (!targetId) {
      setMessages([]);
      return;
    }

    let mounted = true;
    setIsLoading(true);
    messageService
      .getThread(threadType, targetId)
      .then((res) => {
        if (!mounted) return;
        setMessages(Array.isArray(res?.messages) ? res.messages : []);
        onThreadMetaLoaded?.({
          sharedFiles: Array.isArray(res?.sharedFiles) ? res.sharedFiles : [],
          muted: Boolean(res?.muted),
        });
      })
      .catch(() => {
        if (mounted) setMessages([]);
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [threadType, targetId, onThreadMetaLoaded]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || !targetId || isSending) return;

    setIsSending(true);
    try {
      const res = await messageService.sendMessage({
        threadType,
        targetId,
        text: trimmed,
      });
      if (res?.message) {
        setMessages((prev) => [...prev, res.message]);
      }
      setInputText("");
    } catch (err) {
      showToast.error(err, "Failed to send message.");
    } finally {
      setIsSending(false);
    }
  };

  if (!activeChat) {
    return (
      <div className="flex-1 bg-white rounded-3xl border border-slate-100 flex flex-col items-center justify-center h-full p-8 text-center">
        <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
          <MessageSquare size={22} />
        </div>
        <h4 className="text-sm font-bold text-slate-800">Select a conversation</h4>
        <p className="text-xs text-slate-400 mt-1 max-w-xs">
          Choose a channel or team member from the sidebar to load persisted messages.
        </p>
      </div>
    );
  }

  const title = activeChat.name;
  const subtitle =
    activeChat.description ||
    activeChat.role ||
    (threadType === "channel" ? "Public Channel" : "Direct Message");

  return (
    <div className="flex-1 bg-white rounded-3xl border border-slate-100 flex flex-col h-full overflow-hidden shadow-2xs">
      <div className="h-18 px-4 sm:px-6 border-b border-slate-100 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="md:hidden p-1.5 -ml-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              title="Back to conversations"
              aria-label="Back to conversations"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <Avatar src={activeChat.avatar} name={title} size="md" />
          <div>
            <h4 className="font-bold text-sm text-slate-900 leading-tight">
              {threadType === "channel" ? `#${title}` : title}
            </h4>
            <span className="text-[11px] font-medium text-slate-400">
              {subtitle}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleProfile}
          className="p-2 rounded-xl text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
          title="Chat Details"
        >
          <MoreVertical size={17} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-[#FAFBFD]">
        {isLoading ? (
          <div className="text-center text-xs text-slate-400 py-10">
            Loading conversation history...
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center text-xs text-slate-400 py-10">
            No messages yet. Start the conversation below!
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex gap-3 max-w-lg ${m.isMe ? "ml-auto flex-row-reverse" : ""}`}
            >
              {!m.isMe && (
                <Avatar
                  src={m.senderAvatar}
                  name={m.sender}
                  size="sm"
                  className="shrink-0 mt-1"
                />
              )}

              <div
                className={`space-y-1.5 ${m.isMe ? "items-end text-right" : ""}`}
              >
                {!m.isMe && (
                  <span className="text-[10px] font-semibold text-slate-500 block px-1">
                    {m.sender}
                  </span>
                )}
                <div
                  className={`p-4 rounded-3xl text-xs leading-relaxed ${
                    m.isMe
                      ? "bg-linear-to-r from-indigo-600 to-blue-600 text-white rounded-br-xs shadow-xs"
                      : "bg-white text-slate-800 border border-slate-100 rounded-bl-xs shadow-2xs"
                  }`}
                >
                  <p>{m.text}</p>

                  {m.attachment && (
                    <div className="mt-3 p-3 rounded-2xl bg-slate-50/80 border border-slate-200/60 flex items-center justify-between gap-3 text-slate-800">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-purple-100 text-purple-700">
                          <FileText size={16} />
                        </div>
                        <div className="text-left">
                          <p className="font-bold text-xs truncate max-w-44">
                            {m.attachment.title}
                          </p>
                          <span className="text-[10px] text-slate-400 font-medium">
                            {m.attachment.size}
                          </span>
                        </div>
                      </div>
                      {m.attachment.url && isSafeHttpUrl(m.attachment.url) && (
                        <a
                          href={m.attachment.url}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg text-indigo-600 hover:bg-white transition-colors"
                        >
                          <ExternalLink size={14} />
                        </a>
                      )}
                    </div>
                  )}
                </div>
                <span className="text-[10px] font-medium text-slate-400 block px-1">
                  {m.time}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="p-4 bg-white border-t border-slate-100 flex items-center gap-3"
      >
        <div className="flex-1 relative">
          <input
            type="text"
            placeholder={`Message ${threadType === "channel" ? `#${title}` : title}...`}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            className="w-full px-4 py-2.5 bg-[#F4F7FE] text-slate-800 text-xs font-medium rounded-full border border-transparent focus:border-indigo-300 focus:bg-white focus:outline-none transition-all placeholder:text-slate-400"
          />
        </div>

        <button
          type="submit"
          disabled={!inputText.trim() || isSending}
          className="w-10 h-10 rounded-full bg-linear-to-r from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-md shadow-indigo-200 disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-lg transition-all cursor-pointer"
        >
          <Send size={16} className="ml-0.5" />
        </button>
      </form>
    </div>
  );
};

export default ChatWindow;
