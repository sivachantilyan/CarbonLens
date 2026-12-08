export function getApiErrorMessage(err, fallback = "Something went wrong. Please try again.") {
  const apiError = err?.response?.data?.error;
  const apiMessage = err?.response?.data?.message;

  if (apiError === "User not found") {
    return "No account found with this email. Register first or check your email.";
  }

  if (apiError === "Invalid password") {
    return "Incorrect password. Please try again.";
  }

  if (apiError === "Registration failed.") {
    return "Registration failed. This email may already be in use.";
  }

  if (
    apiError === "AI_AGENT_PROCESSING_FAILURE" ||
    apiMessage === "AI_AGENT_PROCESSING_FAILURE"
  ) {
    return "AI recommendation service is temporarily unavailable. Click Retry AI Advice to try again.";
  }

  if (
    apiError === "SEO_AI_PROCESSING_FAILURE" ||
    apiMessage === "SEO_AI_PROCESSING_FAILURE"
  ) {
    return "SEO recommendation service encountered a temporary error. Please retry the SEO audit.";
  }

  const candidate = apiMessage || apiError || err?.message || fallback;
  if (typeof candidate === "string" && /^[A-Z][A-Z0-9_]{3,}$/.test(candidate.trim())) {
    return fallback;
  }

  return candidate;
}
