import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import { ViewModeProvider } from "./context/ViewModeContext";
import { ActiveScanProvider } from "./context/ActiveScanContext";
import { UiThemeProvider } from "./context/UiThemeContext";
import LandingPage from "./pages/LandingPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import AnalysisResult from "./pages/AnalysisResult";
import AiAgentPage from "./pages/AiAgentPage";
import SimulatorPage from "./pages/SimulatorPage";
import OptimizationPage from "./pages/OptimizationPage";
import ValidationPage from "./pages/ValidationPage";
import MlPredictorPage from "./pages/MlPredictorPage";

export default function App() {
  return (
    <UiThemeProvider>
      <ViewModeProvider>
        <ActiveScanProvider>
          <div className="cl-app-shell min-h-full flex flex-col bg-[#0B2118] text-[#FAF8F3]">
        <Navbar />
        <main className="flex-1">
          <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/analysis/:analysisId"
            element={
              <ProtectedRoute>
                <AnalysisResult />
              </ProtectedRoute>
            }
          />
          <Route
            path="/analysis"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/agent"
            element={
              <ProtectedRoute>
                <AiAgentPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/simulator"
            element={
              <ProtectedRoute>
                <SimulatorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/simulations"
            element={
              <ProtectedRoute>
                <SimulatorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/optimization"
            element={
              <ProtectedRoute>
                <OptimizationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/validation"
            element={
              <ProtectedRoute>
                <ValidationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ml"
            element={
              <ProtectedRoute>
                <MlPredictorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ml-predictor"
            element={
              <ProtectedRoute>
                <MlPredictorPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        </div>
        </ActiveScanProvider>
      </ViewModeProvider>
    </UiThemeProvider>
  );
}
