/**
 * Extract canonical string user ID from a member object or reference.
 */
export const resolveMemberId = (member) =>
  (
    member?.user?._id ||
    member?.user?.id ||
    (typeof member?.user === "string" ? member.user : null) ||
    member?.id ||
    member?._id ||
    (typeof member === "string" ? member : null)
  )?.toString() || "";

/**
 * Normalize member role/specialty tag arrays across project forms, cards, and stores.
 */
export const normalizeMemberRoles = (member, fallback = ["Contributor"]) => {
  if (!member || typeof member !== "object") {
    return Array.isArray(fallback) ? fallback : [fallback];
  }
  if (Array.isArray(member.tags) && member.tags.length > 0) return member.tags;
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
  return Array.isArray(fallback) ? fallback : [fallback];
};

/**
 * Flatten populated project member documents for avatar stack components.
 */
export const flattenMemberForAvatar = (m) => {
  const userObj = m?.user && typeof m.user === "object" ? m.user : null;
  return {
    id: resolveMemberId(m),
    name: userObj?.name || m?.name || "Member",
    avatar: userObj?.avatar || m?.avatar || null,
    role: m?.projectRole || m?.role || userObj?.role || "Member",
  };
};
