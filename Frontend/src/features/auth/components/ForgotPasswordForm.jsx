import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Mail,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Send,
} from "lucide-react";
import { Input } from "../../../shared/components/ui/Input.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { authService } from "../services/auth.service.js";
import { ROUTES } from "../../../shared/constants/routes.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Feature Component: ForgotPasswordForm
 * Layer: features/auth/components/
 * Responsibility: Complete stateful form handling password reset requests, client validation, loading spinner, security-safe success response, and error retry.
 */
export const ForgotPasswordForm = () => {
  const [email, setEmail] = useState("");
  const [validationError, setValidationError] = useState("");
  const [status, setStatus] = useState("idle"); // 'idle' | 'loading' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState("");
  const [resendTimer, setResendTimer] = useState(0);

  // Countdown timer for resend
  useEffect(() => {
    let interval = null;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const validate = () => {
    const trimmed = email.trim();
    if (!trimmed) {
      setValidationError("Please enter your email address.");
      return false;
    }
    if (!EMAIL_REGEX.test(trimmed)) {
      setValidationError(
        "Please enter a valid email address (e.g. name@company.com).",
      );
      return false;
    }
    setValidationError("");
    return true;
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!validate()) return;

    setStatus("loading");
    setErrorMessage("");

    try {
      await authService.requestPasswordReset(email.trim());
      setStatus("success");
      setResendTimer(60); // 60s cooldown
    } catch (err) {
      setStatus("error");
      setErrorMessage(
        err.message ||
          "Unable to connect to the reset service. Please try again.",
      );
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0) return;
    setStatus("loading");
    try {
      await authService.requestPasswordReset(email.trim());
      setStatus("success");
      setResendTimer(60);
    } catch (err) {
      setStatus("error");
      setErrorMessage(
        err.message ||
          "Failed to resend reset link. Please check your network and retry.",
      );
    }
  };

  const handleResetToIdle = () => {
    setStatus("idle");
    setErrorMessage("");
    setValidationError("");
  };

  // SUCCESS STATE VIEW
  if (status === "success") {
    return (
      <div className="space-y-5 text-center animate-in fade-in duration-200">
        {/* Success Badge */}
        <div className="w-13 h-13 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center mx-auto">
          <CheckCircle2 size={26} className="stroke-[2.2]" />
        </div>

        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Check your email
          </h2>
          <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
            We've sent a password reset link to{" "}
            <span className="font-semibold text-slate-800 break-all">
              {email}
            </span>
            .
          </p>
          <p className="text-xs text-slate-400 mt-1">
            If you don't see the email within a couple of minutes, please check
            your spam folder.
          </p>
        </div>

        {/* Resend Section */}
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs">
          {resendTimer > 0 ? (
            <p className="text-slate-500 font-medium">
              Resend available in{" "}
              <span className="text-primary font-semibold">
                {resendTimer}s
              </span>
            </p>
          ) : (
            <div className="flex items-center justify-center gap-1.5 text-slate-600">
              <span>Didn't receive the email?</span>
              <button
                type="button"
                onClick={handleResend}
                className="font-semibold text-primary hover:text-primary-hover hover:underline transition-colors inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>Click to resend</span>
              </button>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="space-y-3 pt-1">
          <Link
            to={ROUTES.LOGIN}
            className="t-surface-primary w-full h-10 px-4 rounded-lg inline-flex items-center justify-center gap-2 text-white text-sm font-medium tracking-[-0.01em] transition-all duration-150 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            <ArrowLeft size={15} />
            <span>Back to Login</span>
          </Link>

          <button
            type="button"
            onClick={handleResetToIdle}
            className="text-xs font-semibold text-slate-500 hover:text-slate-700 transition-colors cursor-pointer"
          >
            Try another email address
          </button>
        </div>
      </div>
    );
  }

  // DEFAULT / ERROR / LOADING FORM VIEW
  return (
    <form onSubmit={handleSend} className="space-y-3.5 text-left" noValidate>
      {/* Error state alert banner with retry */}
      {status === "error" && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium space-y-2 animate-in fade-in duration-150">
          <div className="flex items-start gap-2.5">
            <AlertCircle size={16} className="text-rose-500 shrink-0 mt-0.5" />
            <p className="leading-snug flex-1">{errorMessage}</p>
          </div>
          <div className="pl-6">
            <button
              type="button"
              onClick={handleSend}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-100 hover:bg-rose-200 text-rose-900 font-semibold text-[11px] transition-colors cursor-pointer"
            >
              <RefreshCw size={11} />
              <span>Try Again</span>
            </button>
          </div>
        </div>
      )}

      <Input
        id="forgot-email"
        name="email"
        type="email"
        label="Email Address"
        autoFocus
        disabled={status === "loading"}
        placeholder="alex@cloudagentra.com"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (validationError) setValidationError("");
          if (status === "error") setStatus("idle");
        }}
        icon={Mail}
        error={validationError}
        className="h-10 py-0 rounded-lg shadow-[inset_0_1.5px_2px_rgba(15,23,42,0.05)]"
      />

      {/* Primary Action Button: Send Reset Link */}
      <div className="pt-1">
        <Button
          type="submit"
          disabled={status === "loading"}
          loading={status === "loading"}
          leftIcon={Send}
          className="w-full h-10 rounded-lg text-sm font-medium"
        >
          {status === "loading" ? "Sending Reset Link..." : "Send Reset Link"}
        </Button>
      </div>

      {/* Secondary Action: Back to Login */}
      <div className="pt-1.5 flex items-center justify-center">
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
  );
};
