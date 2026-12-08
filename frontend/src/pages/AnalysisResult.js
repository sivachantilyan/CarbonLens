import React from "react";
import { Navigate, useLocation, useParams } from "react-router-dom";
import ScanReportView from "../components/ScanReportView";

export default function AnalysisResult() {
  const { analysisId } = useParams();
  const location = useLocation();
  const initialState = location.state || {};

  if (!analysisId && !initialState.analysisId) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <ScanReportView
        analysisId={analysisId || initialState.analysisId}
        initialAnalysis={initialState.analysis || null}
        initialUrl={initialState.url || ""}
        initialSeo={initialState.seo || null}
        initialIsLegacy={Boolean(initialState.isLegacy)}
      />
    </div>
  );
}
