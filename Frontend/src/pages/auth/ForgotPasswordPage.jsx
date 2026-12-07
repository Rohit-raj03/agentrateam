import React from "react";
import { Headphones } from "lucide-react";
import { ForgotPasswordForm } from "../../features/auth/components/ForgotPasswordForm.jsx";
import { AuthCardLayout } from "../../features/auth/components/AuthCardLayout.jsx";
import { BRAND } from "../../shared/constants/branding.js";

/**
 * Presentation Layer: ForgotPasswordPage
 * Layer: pages/auth/
 * Responsibility: Centered authentication card for requesting password resets under CloudAgentra authentication branding.
 */
export const ForgotPasswordPage = () => {
  return (
    <AuthCardLayout
      title="Forgot your password?"
      subtitle={`Enter your email address and we'll send you a link to reset your ${BRAND.COMPANY_NAME} password.`}
      footerExtra={
        <div className="w-full max-w-md text-center mt-4 -mb-1">
          <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <Headphones size={13} className="text-slate-400" />
            <span>Having trouble?</span>
            <a
              href={`mailto:${BRAND.SUPPORT_EMAIL}`}
              className="font-semibold text-primary hover:text-primary-hover hover:underline transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              Contact Support
            </a>
          </div>
        </div>
      }
    >
      <ForgotPasswordForm />
    </AuthCardLayout>
  );
};

export default ForgotPasswordPage;
