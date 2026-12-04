import { createSlice } from "@reduxjs/toolkit";
import { normalizeMemberRoles, resolveMemberId } from "../../../shared/utils/projectHelpers.js";
import { logout } from "../../auth/store/authSlice.js";

const projectSlice = createSlice({
  name: "projects",
  initialState: {
    projects: [],
    filter: "ALL",
    search: "",
    loading: false,
    error: null,
  },
  reducers: {
    setProjects(state, action) {
      state.projects = Array.isArray(action.payload) ? action.payload : [];
      state.loading = false;
      state.error = null;
    },
    setLoading(state, action) {
      state.loading = action.payload;
    },
    setError(state, action) {
      state.error = action.payload;
      state.loading = false;
    },
    addProject(state, action) {
      const p = action.payload;
      const projectId = p.id || p._id;
      if (!projectId) return;
      const newProject = {
        ...p,
        id: projectId,
        _id: p._id || projectId,
        members: p.members || [],
        createdAt: p.createdAt || new Date().toISOString(),
      };
      const existsIndex = state.projects.findIndex(
        (item) => item.id === newProject.id || item._id === newProject.id,
      );
      if (existsIndex === -1) {
        state.projects.unshift(newProject);
      } else {
        state.projects[existsIndex] = newProject;
      }
    },
    updateProject(state, action) {
      const updated = action.payload;
      const targetId = updated.id || updated._id;
      const idx = state.projects.findIndex(
        (p) => p.id === targetId || p._id === targetId,
      );
      if (idx !== -1) {
        state.projects[idx] = { ...state.projects[idx], ...updated };
      }
    },
    deleteProject(state, action) {
      const id = action.payload;
      state.projects = state.projects.filter(
        (p) => p.id !== id && p._id !== id,
      );
    },
    tagMemberToProject(state, action) {
      const {
        projectId,
        member,
        projectRole = "Contributor",
        role = "Member",
      } = action.payload;
      const project = state.projects.find(
        (p) => p.id === projectId || p._id === projectId,
      );
      if (project) {
        if (!project.members) project.members = [];
        const memberId = resolveMemberId(member);
        const exists = project.members.some(
          (m) => resolveMemberId(m) === memberId,
        );
        if (!exists) {
          const rawTags = normalizeMemberRoles({ ...member, projectRole });

          project.members.push({
            ...member,
            id: memberId,
            _id: memberId,
            role,
            projectRole: Array.isArray(projectRole)
              ? projectRole.join(", ")
              : projectRole,
            projectRoles: rawTags,
            tags: rawTags,
          });
        }
      }
    },
    untagMemberFromProject(state, action) {
      const { projectId, memberId } = action.payload;
      const project = state.projects.find(
        (p) => p.id === projectId || p._id === projectId,
      );
      if (project && project.members) {
        project.members = project.members.filter(
          (m) => resolveMemberId(m) !== memberId,
        );
      }
    },
    updateMemberRoleInProject(state, action) {
      const { projectId, memberId, role, projectRole } = action.payload;
      const project = state.projects.find(
        (p) => p.id === projectId || p._id === projectId,
      );
      if (project && project.members) {
        const mem = project.members.find((m) => resolveMemberId(m) === memberId);
        if (mem) {
          if (role) mem.role = role;
          if (projectRole !== undefined) {
            const rawTags = normalizeMemberRoles({ projectRole });
            mem.projectRole = Array.isArray(projectRole)
              ? projectRole.join(", ")
              : projectRole;
            mem.projectRoles = rawTags;
            mem.tags = rawTags;
          }
          if (Array.isArray(action.payload.tags)) {
            mem.tags = action.payload.tags;
            mem.projectRoles = action.payload.tags;
          }
        }
      }
    },
    setProjectFilter(state, action) {
      state.filter = action.payload;
    },
    setProjectSearch(state, action) {
      state.search = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(logout, () => {
      return {
        projects: [],
        filter: "ALL",
        search: "",
        loading: false,
        error: null,
      };
    });
  },
});

export const {
  setProjects,
  setLoading,
  setError,
  addProject,
  updateProject,
  deleteProject,
  tagMemberToProject,
  untagMemberFromProject,
  updateMemberRoleInProject,
  setProjectFilter,
  setProjectSearch,
} = projectSlice.actions;

export default projectSlice.reducer;
