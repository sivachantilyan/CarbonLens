import React, { useEffect, useState } from "react";

function isValidUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export default function UrlInputForm({ onSubmit, loading, initialUrl = "" }) {
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialUrl) {
      setUrl(initialUrl);
    }
  }, [initialUrl]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");
    if (!isValidUrl(url)) {
      setError("Please enter a valid URL (including http:// or https://).");
      return;
    }
    onSubmit(url);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-[#FAF8F3] text-[#102B20] p-6 rounded-[2px] border-2 border-[#102B20]"
    >
      <label className="block text-xs font-bold tracking-[0.14em] uppercase text-[#102B20]/75 mb-2">
        TARGET WEBSITE URL
      </label>
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com"
          className="flex-1 px-4 py-3 rounded-[2px] bg-white border-2 border-[#102B20]/25 font-metric text-sm text-[#102B20] focus:outline-none focus:border-[#102B20]"
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 rounded-[2px] bg-[#0B2118] text-[#FAF8F3] border-2 border-[#0B2118] text-xs font-bold tracking-[0.12em] uppercase hover:bg-[#123024] disabled:opacity-60 transition-colors"
        >
          {loading ? "SCANNING..." : "RUN CARBON CHECK →"}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-700 font-medium">{error}</p>}
    </form>
  );
}
