import React from "react";
import { Link } from "react-router-dom";
import { AuthBrandFooter } from "./AuthBrandFooter.jsx";
import { BRAND } from "../../../shared/constants/branding.js";
import { ROUTES } from "../../../shared/constants/routes.js";

/**
 * Shared Presentation Shell: AuthCardLayout
 * Layer: features/auth/components/
 * Responsibility: Provides consistent centered layout, card surface, logo header,
 * and footer across Login, Register, Forgot Password, and Reset Password pages.
 */
export const AuthCardLayout = ({
  title,
  subtitle,
  children,
  footerExtra = null,
}) => {
  return (
    <div className="min-h-screen bg-surface-page flex flex-col items-center justify-center px-4 py-8 sm:p-6">
      <div className="w-full max-w-md bg-white p-6 sm:p-8 rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-8px_rgba(15,23,42,0.06)]">
        <div className="text-center mb-6">
          <Link
            to={ROUTES.HOME}
            className="inline-block group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 rounded-lg"
          >
            <img
              src={BRAND.AUTH_LOGO_PATH}
              alt={BRAND.COMPANY_NAME}
              className="w-14 h-14 object-contain mx-auto drop-shadow-sm group-hover:scale-105 transition-transform duration-150"
            />
          </Link>
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary mb-1">
            {BRAND.COMPANY_NAME}
          </p>
          <h1 className="text-[1.375rem] sm:text-2xl font-bold text-slate-900 tracking-tight leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {children}
      </div>

      {footerExtra}
      <AuthBrandFooter showSecurityNote={false} className="pt-4" />
    </div>
  );
};

export default AuthCardLayout;
