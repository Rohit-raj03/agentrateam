/**
 * Evaluates live password requirements for the Update Password modal.
 */
export const evaluatePasswordRequirements = ({
  currentPassword = "",
  newPassword = "",
  confirmPassword = "",
} = {}) => {
  const hasCurrentPassword =
    typeof currentPassword === "string" && currentPassword.length > 0;
  const isMinLength =
    typeof newPassword === "string" && newPassword.length >= 8;
  const hasNumberOrSymbol = /(?:\d|[^A-Za-z0-9\s])/.test(newPassword || "");
  const isMatching = Boolean(newPassword) && newPassword === confirmPassword;
  const isAllValid =
    hasCurrentPassword && isMinLength && hasNumberOrSymbol && isMatching;

  return {
    hasCurrentPassword,
    isMinLength,
    hasNumberOrSymbol,
    isMatching,
    isAllValid,
  };
};

export default evaluatePasswordRequirements;
