import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Mail,
  ArrowLeft,
  RefreshCw,
  Send,
} from "lucide-react";
import { Input } from "../../../shared/components/ui/Input.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { InlineAlert } from "../../../shared/components/ui/InlineAlert.jsx";
import { AuthSuccessState } from "./AuthSuccessState.jsx";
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
      <AuthSuccessState
        title="Check your email"
        description={
          <>
            <p>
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
          </>
        }
        primaryLabel="Back to Login"
        showBackArrow={true}
        secondaryAction={
          <button
            type="button"
            onClick={handleResetToIdle}
            className="text-xs font-semibold text-slate-500 hover:text-slate-700 transition-colors cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            Try another email address
          </button>
        }
      >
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
                className="font-semibold text-primary hover:text-primary-hover hover:underline transition-colors inline-flex items-center gap-1 cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
              >
                <RefreshCw size={12} />
                <span>Click to resend</span>
              </button>
            </div>
          )}
        </div>
      </AuthSuccessState>
    );
  }

  // DEFAULT / ERROR / LOADING FORM VIEW
  return (
    <form onSubmit={handleSend} className="space-y-3.5 text-left" noValidate>
      {status === "error" && (
        <InlineAlert
          variant="error"
          message={errorMessage}
          className="animate-in fade-in duration-150"
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={RefreshCw}
              onClick={handleSend}
            >
              Try Again
            </Button>
          }
        />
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
  );
};
