import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { ToastContainer } from './components/ToastContainer';
import { AppShell } from './components/AppShell';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { AllReviewsPage } from './pages/AllReviewsPage';
import { ReviewAnalysisPage } from './pages/ReviewAnalysisPage';
import { ActionCenterPage } from './pages/ActionCenterPage';
import { InsightsPage } from './pages/InsightsPage';
import { WeeklyReportsPage } from './pages/WeeklyReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { QrVoiceReviewsPage } from './pages/QrVoiceReviewsPage';
import { CustomerQrReviewPage } from './pages/CustomerQrReviewPage';

export default function App() {
  return (
    <WorkspaceProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/login" element={<AuthPage initialMode="login" />} />
          <Route path="/signup" element={<AuthPage initialMode="signup" />} />
          <Route path="/qr/:slug" element={<CustomerQrReviewPage />} />
          <Route path="/app" element={<AppShell />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="reviews" element={<AllReviewsPage />} />
            <Route path="analysis" element={<ReviewAnalysisPage />} />
            <Route path="analysis/:reviewId" element={<ReviewAnalysisPage />} />
            <Route path="actions" element={<ActionCenterPage />} />
            <Route path="insights" element={<InsightsPage />} />
            <Route path="reports" element={<WeeklyReportsPage />} />
            <Route path="qr-voice" element={<QrVoiceReviewsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ToastContainer />
      </BrowserRouter>
    </WorkspaceProvider>
  );
}
