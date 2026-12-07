import React from "react";
import { ShieldCheck } from "lucide-react";
import { BRAND } from "../../../shared/constants/branding.js";

/**
 * Shared Presentation Component: AuthBrandFooter
 * Layer: features/auth/components/
 * Responsibility: Displays parent company attribution ("Powered by CloudAgentra")
 * and security reassurance consistently across all authentication flows.
 */
export const AuthBrandFooter = ({ showSecurityNote = true, className = "" }) => {
  const currentYear = new Date().getFullYear();

  return (
    <div className={`w-full max-w-md text-center pt-5 space-y-1.5 ${className}`}>
      <p className="text-xs text-slate-500 font-medium">
        Powered by{" "}
        <a
          href={BRAND.COMPANY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-slate-700 hover:text-primary transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
        >
          {BRAND.COMPANY_NAME}
        </a>
      </p>
      {showSecurityNote && (
        <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
          <ShieldCheck size={12} className="text-slate-400 shrink-0" />
          <span>Encrypted with 256-bit SSL for account protection</span>
        </p>
      )}
      <p className="text-[10px] text-slate-400">
        &copy; {currentYear} {BRAND.COPYRIGHT_OWNER}. All rights reserved.
      </p>
    </div>
  );
};

export default AuthBrandFooter;
