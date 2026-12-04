import React from "react";
import { Link } from "react-router-dom";
import { Headphones } from "lucide-react";
import { ForgotPasswordForm } from "../../features/auth/components/ForgotPasswordForm.jsx";
import { AuthBrandFooter } from "../../features/auth/components/AuthBrandFooter.jsx";
import { BRAND } from "../../shared/constants/branding.js";

/**
 * Presentation Layer: ForgotPasswordPage
 * Layer: pages/auth/
 * Responsibility: Centered authentication card for requesting password resets under CloudAgentra authentication branding.
 */
export const ForgotPasswordPage = () => {
  return (
    <div className="min-h-screen bg-surface-page flex flex-col justify-between items-center p-4 sm:p-6">
      {/* Top subtle decorative spacer */}
      <div className="w-full h-4" />

      {/* Centered Auth Card */}
      <div className="w-full max-w-md bg-white p-7 sm:p-9 rounded-3xl shadow-xl shadow-indigo-100/50 border border-slate-100/90 text-center animate-in fade-in zoom-in-95 duration-200">
        {/* Authentication Logo & Branding (CloudAgentra) */}
        <div className="mb-6">
          <Link to="/" className="inline-block group focus:outline-none">
            <img
              src={BRAND.AUTH_LOGO_PATH}
              alt={`${BRAND.COMPANY_NAME} Logo`}
              className="w-14 h-14 object-contain mx-auto mb-3.5 drop-shadow-md group-hover:scale-105 transition-transform"
            />
          </Link>
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary mb-1">
            {BRAND.COMPANY_NAME}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Forgot your password?
          </h1>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed max-w-xs mx-auto">
            Enter your email address and we'll send you a link to reset your{" "}
            {BRAND.COMPANY_NAME} password.
          </p>
        </div>

        {/* Stateful Forgot Password Form */}
        <ForgotPasswordForm />
      </div>

      {/* Footer Navigation, Support & Attribution */}
      <div className="w-full max-w-md text-center py-4 space-y-2">
        <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
          <Headphones size={13} />
          <span>Having trouble?</span>
          <a
            href={`mailto:${BRAND.SUPPORT_EMAIL}`}
            className="font-semibold text-slate-600 hover:text-primary hover:underline transition-colors"
          >
            Contact Support
          </a>
        </div>
        <AuthBrandFooter className="pt-1" />
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
