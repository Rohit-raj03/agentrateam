import React, { useState, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { User, Mail, Lock } from "lucide-react";
import { Input } from "../../../shared/components/ui/Input.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { validateRegister, parseAuthFormError } from "../validation/auth.schema.js";
import { ROUTES } from "../../../shared/constants/routes.js";
import { GoogleLoginButton } from "./GoogleLoginButton.jsx";
import { AuthFormAlert } from "./AuthFormAlert.jsx";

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
    setValues((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateRegister(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    try {
      const res = await register(values);
      if (res?.accessToken || res?.token) {
        navigate(ROUTES.DASHBOARD);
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
      try {
        setErrors({});
        await loginWithGoogle(credential);
        navigate(ROUTES.DASHBOARD);
      } catch (err) {
        setErrors(parseAuthFormError(err, "Google registration failed. Please try again."));
      }
    },
    [loginWithGoogle, navigate]
  );

  const handleGoogleError = useCallback((err) => {
    setErrors({
      form: err.message || "Unable to initialize Google Sign In.",
      isPending: false,
    });
  }, []);

  return (
    <div className="space-y-4">
      <AuthFormAlert message={errors.form} isPending={errors.isPending} />

      {/* Email / Password Registration Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Full Name"
          name="name"
          placeholder="Alex Johnson"
          value={values.name}
          onChange={handleChange}
          icon={User}
          error={errors.name}
        />
        <Input
          label="Email Address"
          name="email"
          type="email"
          placeholder="alex@cloudagentra.com"
          value={values.email}
          onChange={handleChange}
          icon={Mail}
          error={errors.email}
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
        />
        <Button
          type="submit"
          className="w-full bg-primary hover:bg-primary-hover"
          disabled={loading}
        >
          {loading ? "Creating account..." : "Create Account"}
        </Button>
      </form>

      {/* Clean Divider */}
      <div className="relative my-4 flex items-center justify-center">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-slate-200" />
        </div>
        <div className="relative bg-white px-3 text-xs uppercase text-slate-400 font-semibold tracking-wider">
          Or sign up with
        </div>
      </div>

      {/* Google OAuth Sign-Up Button at Bottom */}
      <GoogleLoginButton
        text="signup_with"
        onSuccess={handleGoogleSuccess}
        onError={handleGoogleError}
        disabled={loading}
      />

      <div className="text-center text-sm text-slate-500 pt-2">
        Already have an account?{" "}
        <Link
          to={ROUTES.LOGIN}
          className="text-indigo-600 font-semibold hover:underline"
        >
          Sign In
        </Link>
      </div>
    </div>
  );
};

export default RegisterForm;
