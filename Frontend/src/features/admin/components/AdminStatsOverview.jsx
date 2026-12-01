import React from 'react';
import {
  Users,
  UserCheck,
  UserX,
  FolderKanban,
  CheckCircle2,
  ListTodo,
  Clock,
  AlertTriangle,
  Mail,
} from 'lucide-react';

/**
 * Feature Component: AdminStatsOverview
 * Layer: features/admin/components/
 * Responsibility: Displays real server-computed administrative statistics cards for employees,
 * projects, tasks, overdue items, and invitations.
 */
export const AdminStatsOverview = ({ metrics = {}, invitationStats = null }) => {
  const safeMetrics = {
    totalUsers: metrics?.totalUsers ?? 0,
    activeUsers: metrics?.activeUsers ?? 0,
    inactiveUsers:
      metrics?.inactiveUsers ??
      Math.max(0, (metrics?.totalUsers ?? 0) - (metrics?.activeUsers ?? 0)),
    totalProjects: metrics?.totalProjects ?? 0,
    activeProjects: metrics?.activeProjects ?? 0,
    totalTasks: metrics?.totalTasks ?? 0,
    completedTasks: metrics?.completedTasks ?? 0,
    pendingTasks:
      metrics?.pendingTasks ??
      Math.max(0, (metrics?.totalTasks ?? 0) - (metrics?.completedTasks ?? 0)),
    overdueTasks: metrics?.overdueTasks ?? 0,
  };

  const inv = invitationStats || metrics?.invitationStats || {};
  const completionPct =
    safeMetrics.totalTasks > 0
      ? Math.round((safeMetrics.completedTasks / safeMetrics.totalTasks) * 100)
      : 0;

  const cards = [
    {
      label: 'Total Employees',
      value: safeMetrics.totalUsers,
      subtext: `${safeMetrics.activeUsers} active · ${safeMetrics.inactiveUsers} inactive`,
      icon: Users,
      color: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Active / Inactive',
      value: `${safeMetrics.activeUsers}/${safeMetrics.inactiveUsers}`,
      subtext: `${Math.round((safeMetrics.activeUsers / (safeMetrics.totalUsers || 1)) * 100)}% active ratio`,
      icon: safeMetrics.inactiveUsers > 0 ? UserX : UserCheck,
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Total Projects',
      value: safeMetrics.totalProjects,
      subtext: `${safeMetrics.activeProjects} active initiatives`,
      icon: FolderKanban,
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Total Tasks',
      value: safeMetrics.totalTasks,
      subtext: `${safeMetrics.pendingTasks} pending`,
      icon: ListTodo,
      color: 'bg-cyan-50 text-cyan-600',
    },
    {
      label: 'Completed Tasks',
      value: safeMetrics.completedTasks,
      subtext: `${completionPct}% completion rate`,
      icon: CheckCircle2,
      color: 'bg-teal-50 text-teal-600',
    },
    {
      label: 'Pending Tasks',
      value: safeMetrics.pendingTasks,
      subtext: 'In progress or to do',
      icon: Clock,
      color: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Overdue Tasks',
      value: safeMetrics.overdueTasks,
      subtext: safeMetrics.overdueTasks === 0 ? 'All on schedule' : 'Needs attention',
      icon: AlertTriangle,
      color:
        safeMetrics.overdueTasks > 0
          ? 'bg-rose-50 text-rose-600'
          : 'bg-slate-50 text-slate-500',
    },
    {
      label: 'Invitations',
      value: inv.total ?? 0,
      subtext: `${inv.pending ?? 0} pending · ${inv.accepted ?? 0} accepted`,
      icon: Mail,
      color: 'bg-purple-50 text-purple-600',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="p-4 bg-white rounded-2xl border border-slate-100/90 shadow-xs hover:border-indigo-100 transition-all space-y-2 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {card.label}
              </span>
              <div
                className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${card.color}`}
              >
                <Icon size={14} />
              </div>
            </div>

            <div>
              <p className="text-2xl font-extrabold text-slate-900 tracking-tight">
                {card.value}
              </p>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5 truncate">
                {card.subtext}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
};
