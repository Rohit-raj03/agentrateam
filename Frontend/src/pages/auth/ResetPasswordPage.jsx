import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Lock } from "lucide-react";
import { Input } from "../../shared/components/ui/Input.jsx";
import { Button } from "../../shared/components/ui/Button.jsx";
import { InlineAlert } from "../../shared/components/ui/InlineAlert.jsx";
import {
  AuthCardLayout,
  AuthBackLink,
} from "../../features/auth/components/AuthCardLayout.jsx";
import { AuthSuccessState } from "../../features/auth/components/AuthSuccessState.jsx";
import { authService } from "../../features/auth/services/auth.service.js";
import { validatePasswordPair } from "../../features/auth/validation/auth.schema.js";
import { BRAND } from "../../shared/constants/branding.js";

/**
 * Presentation Layer: ResetPasswordPage
 * Layer: pages/auth/
 * Responsibility: Allows user to reset password using token from reset link
 */
export const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    if (!token.trim()) {
      setError("Reset token is missing from URL. Please request a new link.");
      return;
    }

    const pairErrors = validatePasswordPair({ password, confirmPassword });
    if (Object.keys(pairErrors).length > 0) {
      setFieldErrors(pairErrors);
      return;
    }

    setFieldErrors({});
    setError("");
    setLoading(true);

    try {
      await authService.resetPassword({
        token: token.trim(),
        newPassword: password,
      });
      setSuccess(true);
    } catch (err) {
      setError(
        err.message || "Failed to reset password. Link may be expired."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardLayout
      title="Set New Password"
      subtitle={`Choose a strong, secure new password for your ${BRAND.COMPANY_NAME} account.`}
    >
      {success ? (
        <AuthSuccessState
          title="Password Reset Successfully!"
          description="Your password has been securely updated. You can now sign in with your new password."
          primaryLabel="Proceed to Login"
        />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          <InlineAlert variant="error" message={error} />

          {!token && (
            <InlineAlert
              variant="warning"
              message="No reset token found in URL. Please use the link sent to your email."
            />
          )}

          <Input
            label="New Password"
            name="password"
            type="password"
            variant="auth"
            autoComplete="new-password"
            placeholder="At least 6 characters"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password || error) {
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
                setError("");
              }
            }}
            icon={Lock}
            showPasswordToggle={true}
            error={fieldErrors.password}
            disabled={loading}
          />

          <Input
            label="Confirm New Password"
            name="confirmPassword"
            type="password"
            variant="auth"
            autoComplete="new-password"
            placeholder="Repeat new password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldErrors.confirmPassword || error) {
                setFieldErrors((prev) => ({
                  ...prev,
                  confirmPassword: undefined,
                }));
                setError("");
              }
            }}
            icon={Lock}
            showPasswordToggle={true}
            error={fieldErrors.confirmPassword}
            disabled={loading}
          />

          <div className="pt-1">
            <Button
              type="submit"
              disabled={loading || !token}
              loading={loading}
              className="w-full h-10 rounded-lg text-sm font-medium"
            >
              {loading ? "Updating Password..." : "Reset Password"}
            </Button>
          </div>

          <AuthBackLink />
        </form>
      )}
    </AuthCardLayout>
  );
};

export default ResetPasswordPage;
