import React from "react";
import { InlineAlert } from "../../../shared/components/ui/InlineAlert.jsx";

/**
 * Shared alert banner for Auth forms (amber for pending approval, red for errors).
 */
export const AuthFormAlert = ({ message, isPending = false }) => {
  if (!message) return null;

  return (
    <InlineAlert
      variant={isPending ? "warning" : "error"}
      message={message}
    />
  );
};
