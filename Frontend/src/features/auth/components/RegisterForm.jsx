import React, { useState, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { User, Mail, Lock } from "lucide-react";
import { Input } from "../../../shared/components/ui/Input.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { useAuth } from "../hooks/useAuth.js";
import {
  validateRegister,
  parseAuthFormError,
} from "../validation/auth.schema.js";
import { ROUTES } from "../../../shared/constants/routes.js";
import { GoogleLoginButton } from "./GoogleLoginButton.jsx";
import { AuthFormAlert } from "./AuthFormAlert.jsx";
import { AuthDivider } from "./AuthCardLayout.jsx";

export const RegisterForm = () => {
  const [values, setValues] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [errors, setErrors] = useState({});
  const { register, loginWithGoogle, loading } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name] || errors.form) {
      setErrors((prev) => ({ ...prev, [name]: undefined, form: undefined }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const validationErrors = validateRegister(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    try {
      const res = await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      if (res?.accessToken || res?.token) {
        navigate(ROUTES.DASHBOARD, { replace: true });
      } else {
        setErrors({
          form:
            res?.message ||
            "Your registration request is pending administrator approval.",
          isPending: true,
        });
      }
    } catch (err) {
      setErrors(parseAuthFormError(err, "Registration failed"));
    }
  };

  const handleGoogleSuccess = useCallback(
    async (credential) => {
      if (loading) return;
      try {
        setErrors({});
        await loginWithGoogle(credential);
        navigate(ROUTES.DASHBOARD, { replace: true });
      } catch (err) {
        setErrors(
          parseAuthFormError(
            err,
            "Google registration failed. Please try again."
          )
        );
      }
    },
    [loading, loginWithGoogle, navigate]
  );

  const handleGoogleError = useCallback((err) => {
    setErrors({
      form: err?.message || "Unable to initialize Google Sign In.",
      isPending: false,
    });
  }, []);

  return (
    <div className="space-y-4">
      <AuthFormAlert message={errors.form} isPending={errors.isPending} />

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <Input
          label="Full Name"
          name="name"
          variant="auth"
          autoComplete="name"
          placeholder="Alex Johnson"
          value={values.name}
          onChange={handleChange}
          icon={User}
          error={errors.name}
          disabled={loading}
        />
        <Input
          label="Email Address"
          name="email"
          type="email"
          variant="auth"
          autoComplete="email"
          placeholder="alex@cloudagentra.com"
          value={values.email}
          onChange={handleChange}
          icon={Mail}
          error={errors.email}
          disabled={loading}
        />
        <Input
          label="Password"
          name="password"
          type="password"
          variant="auth"
          autoComplete="new-password"
          placeholder="••••••••"
          value={values.password}
          onChange={handleChange}
          icon={Lock}
          showPasswordToggle={true}
          error={errors.password}
          disabled={loading}
        />
        <div className="pt-1">
          <Button
            type="submit"
            loading={loading}
            disabled={loading}
            className="w-full h-10 rounded-lg text-sm font-medium"
          >
            {loading ? "Creating account..." : "Create Account"}
          </Button>
        </div>
      </form>

      <AuthDivider label="Or sign up with" />

      <GoogleLoginButton
        text="signup_with"
        onSuccess={handleGoogleSuccess}
        onError={handleGoogleError}
        disabled={loading}
      />

      <div className="text-center text-sm text-slate-500 pt-1">
        Already have an account?{" "}
        <Link
          to={ROUTES.LOGIN}
          className="text-primary hover:text-primary-hover font-semibold hover:underline transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
        >
          Sign In
        </Link>
      </div>
    </div>
  );
};

export default RegisterForm;
