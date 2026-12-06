import React from "react";
import { RegisterForm } from "../../features/auth/components/RegisterForm.jsx";
import { AuthCardLayout } from "../../features/auth/components/AuthCardLayout.jsx";
import { BRAND } from "../../shared/constants/branding.js";

export const RegisterPage = () => {
  return (
    <AuthCardLayout
      title="Create an account"
      subtitle={`Start collaborating with your team on ${BRAND.COMPANY_NAME}`}
    >
      <RegisterForm />
    </AuthCardLayout>
  );
};

export default RegisterPage;
