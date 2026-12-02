const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Validates employee invitation / user form inputs cleanly:
 * - Full Name (`name`) is required, with NO uniqueness restriction (multiple employees may share a name).
 * - Email (`email`) is strictly validated for format and uniqueness across active users & pending invitations.
 * - Username (`username`) is optional; if explicitly supplied, checked against existing usernames.
 */
export const validateUserInvitationForm = ({
  formData = {},
  existingUsers = [],
  existingInvitations = [],
  editingUser = null,
}) => {
  const name = String(formData.name || "").trim();
  const email = String(formData.email || "").trim().toLowerCase();
  const username = String(formData.username || "").trim();
  const editingId = editingUser ? String(editingUser.id || editingUser._id || "") : "";

  if (!name || !email) {
    return "Please enter both full name and email address.";
  }

  if (!EMAIL_REGEX.test(email)) {
    return "Please enter a valid email address.";
  }

  const duplicateUser = (existingUsers || []).find((u) => {
    const uid = String(u?.id || u?._id || "");
    if (editingId && uid === editingId) return false;
    const isActiveRecord = u?.isActive !== false && u?.status !== "revoked";
    return isActiveRecord && String(u?.email || "").trim().toLowerCase() === email;
  });

  if (duplicateUser) {
    return "An account with this email address already exists.";
  }

  if (!editingUser) {
    const now = Date.now();
    const duplicatePendingInvite = (existingInvitations || []).find((inv) => {
      if (String(inv?.status || "").toLowerCase() !== "pending") return false;
      if (inv?.expiresAt && new Date(inv.expiresAt).getTime() <= now) return false;
      return String(inv?.email || "").trim().toLowerCase() === email;
    });

    if (duplicatePendingInvite) {
      return "A pending invitation for this email address already exists.";
    }
  }

  if (username) {
    const duplicateUsername = (existingUsers || []).find((u) => {
      const uid = String(u?.id || u?._id || "");
      if (editingId && uid === editingId) return false;
      return String(u?.username || "").trim() === username;
    });
    if (duplicateUsername) {
      return `Username "${username}" is already taken by another account.`;
    }
  }

  return "";
};

export default validateUserInvitationForm;
