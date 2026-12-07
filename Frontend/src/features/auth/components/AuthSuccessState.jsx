import React from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ArrowLeft } from "lucide-react";
import { ROUTES } from "../../../shared/constants/routes.js";

/**
 * Shared Presentation Component: AuthSuccessState
 * Layer: features/auth/components/
 * Responsibility: Unified success feedback view for ForgotPasswordForm and ResetPasswordPage.
 */
export const AuthSuccessState = ({
  title,
  description,
  children = null,
  primaryLabel = "Back to Login",
  primaryTo = ROUTES.LOGIN,
  showBackArrow = false,
  secondaryAction = null,
}) => {
  return (
    <div className="space-y-5 text-center animate-in fade-in duration-200">
      <div className="w-13 h-13 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center mx-auto">
        <CheckCircle2 size={26} className="stroke-[2.2]" />
      </div>

      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">
          {title}
        </h2>
        {description && (
          <div className="text-sm text-slate-500 mt-1.5 leading-relaxed">
            {description}
          </div>
        )}
      </div>

      {children}

      <div className="space-y-3 pt-1">
        <Link
          to={primaryTo}
          className="t-surface-primary w-full h-10 px-4 rounded-lg inline-flex items-center justify-center gap-2 text-white text-sm font-medium tracking-[-0.01em] transition-all duration-150 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
        >
          {showBackArrow && <ArrowLeft size={15} />}
          <span>{primaryLabel}</span>
        </Link>

        {secondaryAction}
      </div>
    </div>
  );
};

export default AuthSuccessState;
