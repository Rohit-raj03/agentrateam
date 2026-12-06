import React from "react";
import { LoginForm } from "../../features/auth/components/LoginForm.jsx";
import { AuthCardLayout } from "../../features/auth/components/AuthCardLayout.jsx";
import { BRAND } from "../../shared/constants/branding.js";

export const LoginPage = () => {
  return (
    <AuthCardLayout
      title="Welcome back"
      subtitle={`Sign in with your ${BRAND.COMPANY_NAME} account`}
    >
      <LoginForm />
    </AuthCardLayout>
  );
};

export default LoginPage;
