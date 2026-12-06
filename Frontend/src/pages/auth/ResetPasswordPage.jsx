import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, ArrowLeft, Lock } from "lucide-react";
import { Input } from "../../shared/components/ui/Input.jsx";
import { Button } from "../../shared/components/ui/Button.jsx";
import { AuthCardLayout } from "../../features/auth/components/AuthCardLayout.jsx";
import { AuthFormAlert } from "../../features/auth/components/AuthFormAlert.jsx";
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
        <div className="space-y-5 text-center animate-in fade-in duration-200">
          <div className="w-13 h-13 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center mx-auto">
            <CheckCircle2 size={26} className="stroke-[2.2]" />
          </div>

          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Password Reset Successfully!
            </h2>
            <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
              Your password has been securely updated. You can now sign in with
              your new password.
            </p>
          </div>

          <Link
            to={ROUTES.LOGIN}
            className="t-surface-primary w-full h-10 px-4 rounded-lg inline-flex items-center justify-center gap-2 text-white text-sm font-medium tracking-[-0.01em] transition-all duration-150 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            <span>Proceed to Login</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <AuthFormAlert message={error} />

          {!token && (
            <AuthFormAlert
              message="No reset token found in URL. Please use the link sent to your email."
              isPending={true}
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
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-primary transition-colors py-1 group"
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
