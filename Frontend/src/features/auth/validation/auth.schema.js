const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validateEmailValue = (email) => {
  const cleanEmail = typeof email === "string" ? email.trim() : "";
  if (!cleanEmail) return "Email is required";
  if (!EMAIL_REGEX.test(cleanEmail)) return "Please enter a valid email address";
  return "";
};

export const validateLogin = (values) => {
  const errors = {};
  const emailErr = validateEmailValue(values.email);
  if (emailErr) errors.email = emailErr;

  if (!values.password) {
    errors.password = "Password is required";
  } else if (values.password.length < 6) {
    errors.password = "Password must be at least 6 characters";
  }
  return errors;
};

export const validateRegister = (values) => {
  const errors = validateLogin(values);
  if (!values.name || !values.name.trim()) {
    errors.name = "Full name is required";
  }
  return errors;
};

export const validatePasswordPair = ({ password, confirmPassword }) => {
  const errors = {};
  if (!password) {
    errors.password = "Password is required";
  } else if (password.length < 6) {
    errors.password = "Password must be at least 6 characters long";
  }

  if (password !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match";
  }
  return errors;
};

/**
 * Normalizes auth/OAuth errors and detects pending administrator approval state.
 */
export const parseAuthFormError = (err, fallbackMessage = "Authentication failed") => {
  const msg = err?.message || "";
  const lower = msg.toLowerCase();
  const isPending =
    err?.code === "PENDING_APPROVAL" ||
    lower.includes("pending") ||
    lower.includes("verification is pending") ||
    lower.includes("administrator approval");

  return {
    form: msg || fallbackMessage,
    isPending,
  };
};
