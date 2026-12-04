import React from "react";
import { LoginForm } from "../../features/auth/components/LoginForm.jsx";
import { AuthBrandFooter } from "../../features/auth/components/AuthBrandFooter.jsx";
import { BRAND } from "../../shared/constants/branding.js";

export const LoginPage = () => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md bg-white p-8 rounded-3xl shadow-sm border border-slate-100">
        <div className="text-center mb-8">
          <img
            src={BRAND.AUTH_LOGO_PATH}
            alt={BRAND.COMPANY_NAME}
            className="w-14 h-14 object-contain mx-auto mb-3 drop-shadow-md"
          />
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary mb-1">
            {BRAND.COMPANY_NAME}
          </p>
          <h1 className="text-2xl font-bold text-slate-900">Welcome back</h1>
          <p className="text-sm text-slate-500 mt-1">
            Sign in with your {BRAND.COMPANY_NAME} account
          </p>
        </div>
        <LoginForm />
      </div>
      <AuthBrandFooter showSecurityNote={false} />
    </div>
  );
};

export default LoginPage;
