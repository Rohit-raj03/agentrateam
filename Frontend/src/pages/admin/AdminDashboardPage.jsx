import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {



  Menu,
  X,

  ChevronRight,

  LayoutGrid,
} from "lucide-react";
import { AdminSidebar } from "../../features/admin/components/AdminSidebar.jsx";
import { AdminStatsOverview } from "../../features/admin/components/AdminStatsOverview.jsx";
import { AdminTaskChart } from "../../features/admin/components/AdminTaskChart.jsx";
import { AdminProjectProgress } from "../../features/admin/components/AdminProjectProgress.jsx";
import { AdminUserManagement } from "../../features/admin/components/AdminUserManagement.jsx";
import { AdminProjectManagement } from "../../features/admin/components/AdminProjectManagement.jsx";
import { AdminTaskManagement } from "../../features/admin/components/AdminTaskManagement.jsx";
import { AdminRolesPermissions } from "../../features/admin/components/AdminRolesPermissions.jsx";
import { AdminActivityLogs } from "../../features/admin/components/AdminActivityLogs.jsx";
import { AdminOrgSettings } from "../../features/admin/components/AdminOrgSettings.jsx";
import { useAdminData } from "../../features/admin/hooks/useAdminData.js";
import { CreateProjectModal } from "../../features/projects/components/CreateProjectModal.jsx";
import { CreateTaskModal } from "../../features/tasks/components/CreateTaskModal.jsx";
import { TaskDetails } from "../../features/tasks/components/TaskDetails.jsx";
import { Modal } from "../../shared/components/ui/Modal.jsx";
import { useProjects } from "../../features/projects/hooks/useProjects.js";
import { useTasks } from "../../features/tasks/hooks/useTasks.js";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { Avatar } from "../../shared/components/ui/Avatar.jsx";
import { ROUTES } from "../../shared/constants/routes.js";
import { useInvitations } from "../../features/team/hooks/useInvitations.js";
import { InvitationTable } from "../../features/team/components/InvitationTable.jsx";
import { AdminUserFormModal } from "../../features/admin/components/AdminUserFormModal.jsx";
import { DEFAULT_INVITE_FORM_DATA } from "../../features/admin/constants/departments.js";
import { UserPlus } from "lucide-react";

/**
 * Presentation Layer: AdminDashboardPage
 * Layer: pages/admin/
 * Responsibility: Complete administrative master dashboard coordinating users, projects, tasks, security roles, activity logs, and settings.
 */
export const AdminDashboardPage = () => {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const actorName =
    currentUser?.name || currentUser?.username || "Administrator";
  const {
    users,
    permissions,
    activityLogs,
    metrics,
    showToast,
    addUser,
    updateUser,
    toggleUserStatus,
    removeUser,
    updatePermission,
    deleteProject,
    updateTask,
    deleteTask,
    addLog,
    refetch: refetchAdminData,
  } = useAdminData();

  const {
    invitations,
    loading: invitationsLoading,
    actionLoadingId: invitationActionId,
    fetchInvitations,
    inviteEmployee,
    resendInvitation,
    revokeInvitation,
    approveInvitation,
  } = useInvitations();

  const [isInviteEmployeeModalOpen, setIsInviteEmployeeModalOpen] = useState(false);
  const [isInviteSubmitting, setIsInviteSubmitting] = useState(false);
  const [inviteFormData, setInviteFormData] = useState(DEFAULT_INVITE_FORM_DATA);
  const [inviteFormError, setInviteFormError] = useState("");

  const handleInviteFieldChange = (field, value) => {
    setInviteFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    if (!inviteFormData.name?.trim() || !inviteFormData.email?.trim() || isInviteSubmitting) {
      setInviteFormError("Please enter both name and email address.");
      return;
    }
    setInviteFormError("");
    setIsInviteSubmitting(true);
    try {
      await inviteEmployee(inviteFormData);
      setIsInviteEmployeeModalOpen(false);
      setInviteFormData(DEFAULT_INVITE_FORM_DATA);
      if (typeof refetchAdminData === "function") {
        refetchAdminData(true).catch(() => {});
      }
    } catch (err) {
      setInviteFormError(
        err?.response?.data?.message || err?.message || "Failed to send invitation."
      );
    } finally {
      setIsInviteSubmitting(false);
    }
  };

  const runInvitationAction = async (actionFn, id) => {
    try {
      await actionFn(id);
      if (typeof refetchAdminData === "function") {
        refetchAdminData(true).catch(() => {});
      }
    } catch {
      // toast already handled in useInvitations
    }
  };

  const handleRevokeInvitation = (id) => runInvitationAction(revokeInvitation, id);
  const handleApproveInvitation = (id) => runInvitationAction(approveInvitation, id);

  const handleRemoveUser = async (id) => {
    try {
      await removeUser(id);
      if (typeof fetchInvitations === "function") {
        fetchInvitations().catch(() => {});
      }
    } catch {
      // toast already handled in useAdminData
    }
  };

  const { allProjects, addProject } = useProjects({ autoFetch: false });
  const { allTasks, addTask } = useTasks({ autoFetch: false });

  const [activeTab, setActiveTab] = useState("overview");
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Modals for creation & task inspection
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [selectedTaskForDetails, setSelectedTaskForDetails] = useState(null);

  const handleCreateProject = async (projectData) => {
    try {
      await addProject(projectData);
      addLog(actorName, "created a new project", projectData.name, "Projects");
      setIsCreateProjectOpen(false);
    } catch {
      // Error toast handled by useProjects
    }
  };

  const handleCreateTask = async (taskData) => {
    try {
      await addTask(taskData);
      addLog(actorName, "created a new task", taskData.title, "Tasks");
      setIsCreateTaskOpen(false);
    } catch {
      // Error toast handled by useTasks
    }
  };

  return (
    <div className="flex h-screen bg-surface-page overflow-hidden">
      {/* 1. Desktop & Mobile Admin Sidebar */}
      <div className="hidden lg:block h-full">
        <AdminSidebar
          activeTab={activeTab}
          onSelectTab={(tab) => setActiveTab(tab)}
          overdueCount={metrics?.overdueTasks ?? 0}
        />
      </div>

      {/* Mobile Drawer */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setIsMobileSidebarOpen(false)}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
          />
          <div className="relative w-64 bg-white h-full z-10 animate-in slide-in-from-left duration-200">
            <button
              onClick={() => setIsMobileSidebarOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-xl text-slate-400 hover:text-slate-700"
            >
              <X size={18} />
            </button>
            <AdminSidebar
              activeTab={activeTab}
              onSelectTab={(tab) => {
                setActiveTab(tab);
                setIsMobileSidebarOpen(false);
              }}
              overdueCount={metrics?.overdueTasks ?? 0}
            />
          </div>
        </div>
      )}

      {/* 2. Main Admin Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Admin Top Navigation Bar */}
        <header className="h-16 px-3 sm:px-6 bg-white border-b border-slate-100 flex items-center justify-between shrink-0 select-none">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              <Menu size={20} />
            </button>

            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <h1 className="text-sm font-bold text-slate-900">
                Organization Administration
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-primary hidden sm:inline-block">
                Root Access
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to={ROUTES.DASHBOARD}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-primary px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors"
            >
              <LayoutGrid size={14} />
              <span>User App</span>
            </Link>

            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-100">
              <Avatar
                src={currentUser?.avatar}
                name={currentUser?.name || "Administrator"}
                size="sm"
                className="ring-2 ring-indigo-50"
              />
              <div className="hidden sm:block text-left">
                <p className="text-xs font-bold text-slate-900 leading-tight">
                  {currentUser?.name || "Administrator"}
                </p>
                <p className="text-[10px] text-purple-600 font-semibold capitalize">
                  {currentUser?.role || "Admin"}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Dynamic Admin View Body */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8 space-y-6 sm:space-y-8">
          {/* TAB 1: OVERVIEW */}
          {activeTab === "overview" && (
            <div className="space-y-8 max-w-7xl mx-auto">
              <AdminStatsOverview metrics={metrics} />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7">
                  <AdminTaskChart />
                </div>
                <div className="lg:col-span-5">
                  <AdminProjectProgress
                    projects={allProjects}
                    onProjectClick={(id) =>
                      navigate(ROUTES.PROJECT_DETAILS(id))
                    }
                  />
                </div>
              </div>

              {/* User Activity & Recent Log Previews */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8">
                  <AdminActivityLogs logs={activityLogs.slice(0, 4)} />
                </div>
                <div className="lg:col-span-4 p-6 bg-white rounded-3xl border border-slate-100/90 shadow-sm space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">
                    Admin Shortcuts
                  </h3>
                  <div className="space-y-2">
                    <button
                      onClick={() => setActiveTab("users")}
                      className="w-full text-left p-3 rounded-2xl bg-slate-50 hover:bg-indigo-50/60 transition-colors flex items-center justify-between text-xs font-semibold text-slate-800"
                    >
                      <span>Manage All Users</span>
                      <ChevronRight size={14} className="text-slate-400" />
                    </button>
                    <button
                      onClick={() => setIsCreateProjectOpen(true)}
                      className="w-full text-left p-3 rounded-2xl bg-slate-50 hover:bg-indigo-50/60 transition-colors flex items-center justify-between text-xs font-semibold text-slate-800"
                    >
                      <span>Launch New Project</span>
                      <ChevronRight size={14} className="text-slate-400" />
                    </button>
                    <button
                      onClick={() => setIsCreateTaskOpen(true)}
                      className="w-full text-left p-3 rounded-2xl bg-slate-50 hover:bg-indigo-50/60 transition-colors flex items-center justify-between text-xs font-semibold text-slate-800"
                    >
                      <span>Create Global Task</span>
                      <ChevronRight size={14} className="text-slate-400" />
                    </button>
                    <button
                      onClick={() => setActiveTab("roles")}
                      className="w-full text-left p-3 rounded-2xl bg-slate-50 hover:bg-indigo-50/60 transition-colors flex items-center justify-between text-xs font-semibold text-slate-800"
                    >
                      <span>Audit Roles & Permissions</span>
                      <ChevronRight size={14} className="text-slate-400" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ANALYTICS */}
          {activeTab === "analytics" && (
            <div className="space-y-6 max-w-7xl mx-auto">
              <AdminStatsOverview metrics={metrics} />
              <AdminTaskChart />
              <AdminProjectProgress
                projects={allProjects}
                onProjectClick={(id) => navigate(ROUTES.PROJECT_DETAILS(id))}
              />
            </div>
          )}

          {/* TAB 3: USER MANAGEMENT */}
          {activeTab === "users" && (
            <div className="max-w-7xl mx-auto">
              <AdminUserManagement
                users={users}
                onAddUser={addUser}
                onUpdateUser={updateUser}
                onToggleStatus={toggleUserStatus}
                onRemoveUser={handleRemoveUser}
              />
            </div>
          )}

          {/* TAB 3B: EMPLOYEE INVITATIONS */}
          {activeTab === "invitations" && (
            <div className="max-w-7xl mx-auto space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                    Employee Invitations &amp; Onboarding
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Dispatch secure email invitations, monitor delivery statuses, and configure roles.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInviteFormData(DEFAULT_INVITE_FORM_DATA);
                    setInviteFormError("");
                    setIsInviteEmployeeModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-all shadow-xs cursor-pointer self-start sm:self-auto"
                >
                  <UserPlus size={15} />
                  <span>Invite Employee</span>
                </button>
              </div>

              <InvitationTable
                invitations={invitations}
                isLoading={invitationsLoading}
                onResend={resendInvitation}
                onRevoke={handleRevokeInvitation}
                onApprove={handleApproveInvitation}
                actionLoadingId={invitationActionId}
              />
            </div>
          )}

          {/* TAB 4: ROLES & PERMISSIONS */}
          {activeTab === "roles" && (
            <div className="max-w-7xl mx-auto">
              <AdminRolesPermissions
                permissions={permissions}
                onUpdatePermission={updatePermission}
              />
            </div>
          )}

          {/* TAB 5: PROJECT MANAGEMENT */}
          {activeTab === "projects" && (
            <div className="max-w-7xl mx-auto">
              <AdminProjectManagement
                projects={allProjects}
                onDeleteProject={deleteProject}
                onOpenCreateProject={() => setIsCreateProjectOpen(true)}
              />
            </div>
          )}

          {/* TAB 6: TASK MANAGEMENT & OVERDUE */}
          {(activeTab === "tasks" || activeTab === "overdue-tasks") && (
            <div className="max-w-7xl mx-auto">
              <AdminTaskManagement
                tasks={allTasks}
                initialFilter={
                  activeTab === "overdue-tasks" ? "OVERDUE" : "ALL"
                }
                onUpdateTask={updateTask}
                onDeleteTask={deleteTask}
                onOpenCreateTask={() => setIsCreateTaskOpen(true)}
                onOpenTaskDetails={(t) => setSelectedTaskForDetails(t)}
              />
            </div>
          )}

          {/* TAB 7: ACTIVITY LOGS */}
          {activeTab === "logs" && (
            <div className="max-w-7xl mx-auto">
              <AdminActivityLogs logs={activityLogs} />
            </div>
          )}

          {/* TAB 8: SETTINGS */}
          {activeTab === "settings" && (
            <div className="max-w-7xl mx-auto">
              <AdminOrgSettings
                onSaveSettings={(data) => {
                  addLog(
                    actorName,
                    "updated organization settings",
                    data.orgName,
                    "Settings",
                  );
                  showToast("Organization settings updated.");
                }}
              />
            </div>
          )}
        </main>
      </div>

      {/* Global Modals for Creation & Inspection */}
      <CreateProjectModal
        isOpen={isCreateProjectOpen}
        onClose={() => setIsCreateProjectOpen(false)}
        onSubmit={handleCreateProject}
      />

      <CreateTaskModal
        isOpen={isCreateTaskOpen}
        onClose={() => setIsCreateTaskOpen(false)}
        onSubmit={handleCreateTask}
      />

      <Modal
        isOpen={!!selectedTaskForDetails}
        onClose={() => setSelectedTaskForDetails(null)}
        title="Task Overview"
        maxWidth="max-w-2xl"
      >
        <TaskDetails
          task={selectedTaskForDetails}
          taskId={selectedTaskForDetails?.id}
          onUpdate={(t) => setSelectedTaskForDetails(t)}
        />
      </Modal>

      {/* Invite Employee Modal */}
      <AdminUserFormModal
        isOpen={isInviteEmployeeModalOpen}
        onClose={() => setIsInviteEmployeeModalOpen(false)}
        formData={inviteFormData}
        onFieldChange={handleInviteFieldChange}
        onSubmit={handleInviteSubmit}
        formError={inviteFormError}
        submitLabel="Invite Employee"
        loading={isInviteSubmitting}
      />
    </div>
  );
};

export default AdminDashboardPage;
