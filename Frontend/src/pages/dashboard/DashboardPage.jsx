import React from "react";
import { TaskMetricCards } from "../../features/tasks/components/TaskMetricCards.jsx";
import { TaskActivityChart } from "../../features/tasks/components/TaskActivityChart.jsx";
import { TaskRecentList } from "../../features/tasks/components/TaskRecentList.jsx";
import { TodayScheduleWidget } from "../../features/dashboard/components/TodayScheduleWidget.jsx";
import { MessagesWidget } from "../../features/dashboard/components/MessagesWidget.jsx";
import { NewTaskWidget } from "../../features/dashboard/components/NewTaskWidget.jsx";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { usePersonalDashboard } from "../../features/dashboard/hooks/usePersonalDashboard.js";
import { useDynamicGreeting } from "../../shared/hooks/useDynamicGreeting.js";

/**
 * Presentation Layer: DashboardPage
 * Layer: pages/dashboard/
 * Responsibility: Personal Workspace Dashboard for every authenticated user (Admin, Manager, and Member).
 * Displays strictly user-scoped tasks, schedules, completion statistics, and recent activities.
 */
export const DashboardPage = () => {
  const { user } = useAuth();
  const { dashboardData, loading: dashboardLoading } = usePersonalDashboard();
  const greeting = useDynamicGreeting();

  const firstName = (user?.name || user?.username || "there").split(" ")[0];

  return (
    <div className="max-w-400 mx-auto space-y-6">
      {/* Personalized Dashboard Greeting Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white px-6 py-4 rounded-3xl border border-slate-100/90 shadow-2xs">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            {greeting}, {firstName}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Your personal workspace — showing your projects, assigned tasks, deadlines, and activity.
          </p>
        </div>

        {/* Reserved space on right for future weather widget */}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
        {/* Left / Center Main Section */}
        <div className="xl:col-span-8 space-y-6">
          {/* 1. Top KPI Cards (Server-calculated personal metrics) */}
          <TaskMetricCards summary={dashboardData?.summary} />

          {/* 2. My Task Completion Statistics */}
          <TaskActivityChart
            serverStats={dashboardData?.taskCompletionStats}
            completionRate={dashboardData?.summary?.completionRate}
          />

          {/* 3. Assigned & Recent Tasks Feed (All Mine, Due Today, Overdue, Completed) */}
          <TaskRecentList
            dueTodayTasks={dashboardData?.tasksDueToday}
            overdueTasks={dashboardData?.myOverdueTasks}
          />
        </div>

        {/* Right Column / Sidebar Widgets */}
        <div className="xl:col-span-4 space-y-8 pl-0 xl:pl-2">
          {/* 1. Tasks Due Today & Upcoming Deadlines */}
          <TodayScheduleWidget
            dueTodayTasks={dashboardData?.tasksDueToday}
            upcomingDeadlines={dashboardData?.upcomingDeadlines}
          />

          {/* 2. My Recent Activities & Notifications */}
          <MessagesWidget
            recentActivities={dashboardData?.myRecentActivities}
            loading={dashboardLoading}
          />

          {/* 3. Quick Personal Task Creator */}
          <NewTaskWidget />
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
