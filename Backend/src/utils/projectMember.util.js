export const VALID_PROJECT_ROLES = ["Owner", "Admin", "Member", "Viewer"];

/**
 * Normalize project member tags / projectRole from arrays or comma-separated strings.
 */
export const normalizeMemberTags = (member, fallback = ["Contributor"]) => {
  if (!member || typeof member !== "object") {
    return Array.isArray(fallback) ? fallback : [fallback || "Contributor"];
  }

  if (Array.isArray(member.tags) && member.tags.length > 0) {
    return member.tags;
  }
  if (Array.isArray(member.projectRoles) && member.projectRoles.length > 0) {
    return member.projectRoles;
  }
  if (Array.isArray(member.projectRole) && member.projectRole.length > 0) {
    return member.projectRole;
  }
  if (typeof member.projectRole === "string" && member.projectRole.trim()) {
    return member.projectRole.includes(",")
      ? member.projectRole
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [member.projectRole.trim()];
  }

  return Array.isArray(fallback) ? fallback : [fallback || "Contributor"];
};

/**
 * Normalize a project-level role string against canonical values.
 */
export const normalizeProjectRole = (role, defaultRole = "Member") => {
  if (!role || typeof role !== "string") return defaultRole;
  const matched = VALID_PROJECT_ROLES.find(
    (r) => r.toLowerCase() === role.toLowerCase().trim()
  );
  return matched || role;
};
