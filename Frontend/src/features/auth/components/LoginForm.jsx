import React, { useState, useCallback } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { Mail, Lock, User } from "lucide-react";
import { Input } from "../../../shared/components/ui/Input.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { useAuth } from "../hooks/useAuth.js";
import {
  validateLogin,
  parseAuthFormError,
} from "../validation/auth.schema.js";
import { ROUTES } from "../../../shared/constants/routes.js";
import { GoogleLoginButton } from "./GoogleLoginButton.jsx";
import { AuthFormAlert } from "./AuthFormAlert.jsx";

export const LoginForm = () => {
  const location = useLocation();
  const [values, setValues] = useState({
    email: location.state?.email || "",
    password: "",
  });
  const [errors, setErrors] = useState({});
  const { login, loginWithGoogle, loading } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setValues((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateLogin(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    try {
      await login(values);
      navigate(ROUTES.DASHBOARD);
    } catch (err) {
      setErrors(parseAuthFormError(err, "Invalid credentials"));
    }
  };

  const handleGoogleSuccess = useCallback(
    async (credential) => {
      try {
        setErrors({});
        await loginWithGoogle(credential);
        navigate(ROUTES.DASHBOARD);
      } catch (err) {
        setErrors(
          parseAuthFormError(err, "Google sign in failed. Please try again."),
        );
      }
    },
    [loginWithGoogle, navigate],
  );

  const handleGoogleError = useCallback((err) => {
    setErrors({
      form: err.message || "Unable to initialize Google Sign In.",
      isPending: false,
    });
  }, []);

  // Determine icon: if text doesn't contain '@' and has length, show User icon, else Mail icon
  const EmailOrUserIcon =
    values.email.length > 0 && !values.email.includes("@") ? User : Mail;

  return (
    <div className="space-y-4">
      <AuthFormAlert message={errors.form} isPending={errors.isPending} />

      {/* Email / Password Form */}
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <Input
          label="Email Address"
          name="email"
          type="email"
          placeholder="alex@cloudagentra.com"
          value={values.email}
          onChange={handleChange}
          icon={EmailOrUserIcon}
          error={errors.email}
          className="h-10 py-0 rounded-lg shadow-[inset_0_1.5px_2px_rgba(15,23,42,0.05)]"
        />
        <Input
          label="Password"
          name="password"
          type="password"
          placeholder="••••••••"
          value={values.password}
          onChange={handleChange}
          icon={Lock}
          showPasswordToggle={true}
          error={errors.password}
          className="h-10 py-0 rounded-lg shadow-[inset_0_1.5px_2px_rgba(15,23,42,0.05)]"
        />
        <div className="flex justify-end -mt-1.5 pb-0.5">
          <Link
            to={ROUTES.FORGOT_PASSWORD}
            className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline transition-colors"
          >
            Forgot password?
          </Link>
        </div>
        <Button
          type="submit"
          loading={loading}
          disabled={loading}
          className="w-full h-10 rounded-lg text-sm font-medium"
        >
          {loading ? "Signing in..." : "Sign In"}
        </Button>
      </form>

      {/* Clean Divider */}
      <div className="flex items-center gap-3 py-1">
        <div className="h-px flex-1 bg-slate-200" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
          Or
        </span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      {/* Google OAuth Login Button at Bottom */}
      <GoogleLoginButton
        text="continue_with"
        onSuccess={handleGoogleSuccess}
        onError={handleGoogleError}
        disabled={loading}
      />

      <div className="text-center text-sm text-slate-500 pt-1">
        Don't have an account?{" "}
        <Link
          to={ROUTES.REGISTER}
          className="text-primary hover:text-primary-hover font-semibold hover:underline transition-colors"
        >
          Create Account
        </Link>
      </div>
    </div>
  );
};

export default LoginForm;
