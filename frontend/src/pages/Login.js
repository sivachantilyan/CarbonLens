import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { login } from "../services/authService";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../utils/apiError";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { loginSuccess } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const targetUrl = location.state?.targetUrl || "";
  const defaultDest = targetUrl
    ? `/dashboard?url=${encodeURIComponent(targetUrl)}`
    : "/dashboard";
  const from = location.state?.from?.pathname || defaultDest;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await login(email, password);
      if (!data?.accessToken) {
        throw new Error("Missing accessToken in response.");
      }
      loginSuccess({ accessToken: data.accessToken, user: data.user });
      navigate(from, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Login failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="bg-[#FAF8F3] text-[#102B20] p-7 rounded-[2px] border-2 border-[#102B20]">
        <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#2E7D5B] mb-1">
          CARBONLENS
        </p>
        <h1 className="font-display text-2xl font-normal tracking-tight mb-1">Welcome back</h1>
        <p className="text-sm text-[#102B20]/70 mb-6">Sign in to your workspace.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#102B20] mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#102B20]/20 rounded-md text-[#102B20] focus:outline-none focus:ring-2 focus:ring-[#194231]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102B20] mb-1">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#102B20]/20 rounded-md text-[#102B20] focus:outline-none focus:ring-2 focus:ring-[#194231]"
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-md bg-[#102B20] text-[#FAF8F3] font-semibold hover:bg-[#194231] disabled:opacity-60 transition-colors"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="mt-4 text-sm text-[#102B20]/75">
          No account?{" "}
          <Link
            to="/register"
            state={targetUrl ? { targetUrl } : undefined}
            className="text-[#194231] font-semibold hover:underline"
          >
            Register
          </Link>
        </p>
      </div>
    </div>
  );
}
