import React, { useState, useMemo } from "react";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import { useAuth } from "../../auth/hooks/useAuth.js";
import { useTasks } from "../../tasks/hooks/useTasks.js";
import { useProjects } from "../../projects/hooks/useProjects.js";
import { Avatar } from "../../../shared/components/ui/Avatar.jsx";
import { getEntityId } from "../../tasks/utils/taskHelpers.js";

const PRIORITIES = [
  { value: "LOW", label: "Low", className: "bg-slate-100 text-slate-700" },
  { value: "MEDIUM", label: "Medium", className: "bg-indigo-50 text-indigo-700" },
  { value: "HIGH", label: "High", className: "bg-amber-50 text-amber-700" },
  { value: "URGENT", label: "Urgent", className: "bg-rose-50 text-rose-700" },
];

/**
 * Feature Component: NewTaskWidget
 * Layer: features/dashboard/components/
 * Responsibility: Real quick-create widget allowing the logged-in user to create
 * a personal task (or a task in one of their writable projects) assigned to themselves.
 */
export const NewTaskWidget = () => {
  const { user } = useAuth();
  const { addTask } = useTasks({ autoFetch: false });
  const { allProjects = [] } = useProjects({ autoFetch: false });

  const [taskTitle, setTaskTitle] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [priority, setPriority] = useState("MEDIUM");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const currentUserId = getEntityId(user);
  const isPlatformAdmin = (user?.role || "").toLowerCase() === "admin";

  // Only list projects where user can actually create tasks (exclude read-only Viewers)
  const writableProjects = useMemo(() => {
    return allProjects.filter((p) => {
      if (isPlatformAdmin) return true;
      const member = (p.members || []).find(
        (m) => getEntityId(m) === currentUserId
      );
      if (!member) return true;
      return (member.role || "").toLowerCase() !== "viewer";
    });
  }, [allProjects, isPlatformAdmin, currentUserId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = taskTitle.trim();
    if (trimmed.length < 3 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await addTask({
        title: trimmed,
        priority,
        status: "TODO",
        projectId: selectedProjectId || null,
        isIndividual: !selectedProjectId,
        assignees: currentUserId ? [currentUserId] : [],
      });
      setTaskTitle("");
      setPriority("MEDIUM");
    } catch {
      // Toast handled by useTasks
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 bg-white p-5 rounded-3xl border border-slate-100/90 shadow-2xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-primary" />
          <h3 className="text-base font-bold text-slate-900 tracking-tight">
            Quick Personal Task
          </h3>
        </div>
        <Avatar
          src={user?.avatar}
          name={user?.name}
          email={user?.email}
          size="xs"
        />
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
          Task Title
        </label>
        <input
          type="text"
          value={taskTitle}
          onChange={(e) => setTaskTitle(e.target.value)}
          placeholder="Add a task for yourself..."
          className="w-full px-4 py-2.5 bg-[#F4F7FB] text-xs font-semibold text-slate-800 rounded-2xl border border-transparent focus:border-indigo-300 focus:bg-white focus:outline-none transition-all placeholder:text-slate-400"
        />
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
          Workspace Scope
        </label>
        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="w-full px-3 py-2 bg-[#F4F7FB] text-xs font-medium text-slate-700 rounded-xl border border-transparent focus:border-indigo-300 focus:bg-white focus:outline-none transition-all"
        >
          <option value="">Personal (Individual Task)</option>
          {writableProjects.map((p) => {
            const pId = p.id || p._id;
            return (
              <option key={pId} value={pId}>
                {p.name}
              </option>
            );
          })}
        </select>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1 flex-wrap">
          {PRIORITIES.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setPriority(item.value)}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                priority === item.value
                  ? `${item.className} ring-1 ring-inset ring-current`
                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="submit"
          disabled={taskTitle.trim().length < 3 || isSubmitting}
          title="Create personal task"
          aria-label="Create personal task"
          className="w-9 h-9 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-45 text-white flex items-center justify-center shadow-md shadow-indigo-200 shrink-0 transition-transform active:scale-95 cursor-pointer"
        >
          {isSubmitting ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <ArrowRight size={15} />
          )}
        </button>
      </div>
    </form>
  );
};

export default NewTaskWidget;
