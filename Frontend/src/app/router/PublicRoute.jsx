import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../../features/auth/hooks/useAuth.js";
import { ROUTES } from "../../shared/constants/routes.js";
import { BrandLoader } from "../../shared/components/ui/BrandLoader.jsx";

/**
 * Route Guard: PublicRoute
 * Prevents authenticated users from accessing guest-only routes (e.g., /login, /register)
 * while waiting for initial session hydration to finish.
 */
export const PublicRoute = ({ children }) => {
  const { isAuthenticated, token, authChecked } = useAuth();

  if (authChecked === false) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-surface-page">
        <BrandLoader />
      </div>
    );
  }

  if (isAuthenticated && token) {
    return <Navigate to={ROUTES.DASHBOARD} replace />;
  }

  return children;
};

export default PublicRoute;
