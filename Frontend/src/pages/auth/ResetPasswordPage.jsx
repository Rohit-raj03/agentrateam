import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Lock } from "lucide-react";
import { Input } from "../../shared/components/ui/Input.jsx";
import { Button } from "../../shared/components/ui/Button.jsx";
import { InlineAlert } from "../../shared/components/ui/InlineAlert.jsx";
import { AuthCardLayout } from "../../features/auth/components/AuthCardLayout.jsx";
import { AuthSuccessState } from "../../features/auth/components/AuthSuccessState.jsx";
import { authService } from "../../features/auth/services/auth.service.js";
import { ROUTES } from "../../shared/constants/routes.js";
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
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!token) {
      setError("Reset token is missing from URL. Please request a new link.");
      return;
    }

    if (!password || password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      await authService.resetPassword({ token, newPassword: password });
      setSuccess(true);
      setLoading(false);
    } catch (err) {
      setLoading(false);
      setError(err.message || "Failed to reset password. Link may be expired.");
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
        <form onSubmit={handleSubmit} className="space-y-3.5">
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
            placeholder="At least 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            icon={Lock}
            showPasswordToggle={true}
            className="h-10 py-0 rounded-lg shadow-[inset_0_1.5px_2px_rgba(15,23,42,0.05)]"
          />

          <Input
            label="Confirm New Password"
            name="confirmPassword"
            type="password"
            placeholder="Repeat new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            icon={Lock}
            showPasswordToggle={true}
            className="h-10 py-0 rounded-lg shadow-[inset_0_1.5px_2px_rgba(15,23,42,0.05)]"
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

          <div className="text-center pt-1.5">
            <Link
              to={ROUTES.LOGIN}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-primary transition-colors py-1 px-2 rounded-md group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <ArrowLeft
                size={14}
                className="group-hover:-translate-x-0.5 transition-transform"
              />
              <span>Back to Login</span>
            </Link>
          </div>
        </form>
      )}
    </AuthCardLayout>
  );
};

export default ResetPasswordPage;
