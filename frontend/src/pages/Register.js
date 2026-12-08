import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { register } from "../services/authService";
import { getApiErrorMessage } from "../utils/apiError";

export default function Register() {
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const targetUrl = location.state?.targetUrl || "";

  const handleChange = (e) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await register(form);
      navigate("/login", {
        replace: true,
        state: targetUrl ? { targetUrl } : undefined,
      });
    } catch (err) {
      setError(getApiErrorMessage(err, "Registration failed. Please try again."));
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
        <h1 className="font-display text-2xl font-normal tracking-tight mb-1">Create an account</h1>
        <p className="text-sm text-[#102B20]/70 mb-6">
          Measure and reduce your website&apos;s carbon footprint.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#102B20] mb-1">
              Name
            </label>
            <input
              name="name"
              value={form.name}
              onChange={handleChange}
              className="w-full px-3 py-2 bg-white border border-[#102B20]/20 rounded-md text-[#102B20] focus:outline-none focus:ring-2 focus:ring-[#194231]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102B20] mb-1">
              Email
            </label>
            <input
              type="email"
              name="email"
              required
              value={form.email}
              onChange={handleChange}
              className="w-full px-3 py-2 bg-white border border-[#102B20]/20 rounded-md text-[#102B20] focus:outline-none focus:ring-2 focus:ring-[#194231]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#102B20] mb-1">
              Password
            </label>
            <input
              type="password"
              name="password"
              required
              value={form.password}
              onChange={handleChange}
              className="w-full px-3 py-2 bg-white border border-[#102B20]/20 rounded-md text-[#102B20] focus:outline-none focus:ring-2 focus:ring-[#194231]"
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-md bg-[#102B20] text-[#FAF8F3] font-semibold hover:bg-[#194231] disabled:opacity-60 transition-colors"
          >
            {loading ? "Creating..." : "Create account"}
          </button>
        </form>

        <p className="mt-4 text-sm text-[#102B20]/75">
          Already have an account?{" "}
          <Link
            to="/login"
            state={targetUrl ? { targetUrl } : undefined}
            className="text-[#194231] font-semibold hover:underline"
          >
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
