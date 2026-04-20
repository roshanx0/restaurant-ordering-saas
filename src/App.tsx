// import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

// Public pages
import LandingPage from "./pages/public/LandingPage";
import RegisterPage from "./pages/public/RegisterPage";
import LoginPage from "./pages/public/LoginPage";
import ForgotPasswordPage from "./pages/public/ForgotPasswordPage";
import ResetPasswordPage from "./pages/public/ResetPasswordPage";

// Restaurant dashboard
import RestaurantDashboard from "./pages/restaurant/Dashboard";

// Admin panel
import AdminLogin from "./pages/admin/LoginPage";
import AdminDashboard from "./pages/admin/Dashboard";

// Customer ordering
import CustomerMenu from "./pages/customer/CustomerMenu";

// 404
import NotFoundPage from "./pages/NotFoundPage";

import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

function AuthRedirectHandler() {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    let params = new URLSearchParams(location.search);
    let hashParams;
    if (!params.get("access_token") && location.hash && location.hash.startsWith("#")) {
      // Convert hash to query string (remove #, handle & and =)
      hashParams = new URLSearchParams(location.hash.slice(1));
      params = hashParams;
    }
    console.log("[AuthRedirectHandler] location:", location);
    console.log("[AuthRedirectHandler] params:", Object.fromEntries(params.entries()));
    if (
      params.get("access_token") &&
      location.pathname !== "/reset-password"
    ) {
      const queryString = `?${params.toString()}`;
      console.log("[AuthRedirectHandler] Redirecting to /reset-password", queryString);
      navigate(`/reset-password${queryString}`, { replace: true });
    }
  }, [location, navigate]);
  return null;
}

function App() {
  return (
    <BrowserRouter>
      <AuthRedirectHandler />
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Restaurant Dashboard Routes */}
        <Route path="/restaurant/*" element={<RestaurantDashboard />} />

        {/* Admin Panel Routes */}
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin/*" element={<AdminDashboard />} />

        {/* Customer Ordering Route */}
        <Route path="/menu/:slug" element={<CustomerMenu />} />

        {/* 404 */}
        <Route path="/404" element={<NotFoundPage />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
