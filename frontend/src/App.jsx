import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { GuestOnlyRoute, ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import MainLayout from './layouts/MainLayout';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AlertsPage from './pages/AlertsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import BillingPage from './pages/BillingPage';
import DashboardPage from './pages/DashboardPage';
import DisplayPage from './pages/DisplayPage';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import NotFoundPage from './pages/NotFoundPage';
import OnboardingPage from './pages/OnboardingPage';
import PublicBusinessPage from './pages/PublicBusinessPage';
import QueueConsolePage from './pages/QueueConsolePage';
import RegisterPage from './pages/RegisterPage';
import ServicesAndQueuesPage from './pages/ServicesAndQueuesPage';
import StaffManagementPage from './pages/StaffManagementPage';
import TrackTokenPage from './pages/TrackTokenPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <MainLayout>
                <HomePage />
              </MainLayout>
            }
          />
          <Route
            path="/login"
            element={
              <GuestOnlyRoute>
                <LoginPage />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <GuestOnlyRoute>
                <RegisterPage />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/onboarding"
            element={
              <ProtectedRoute requireBusiness={false} requireOnboardingPending>
                <OnboardingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute requireBusiness>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/console"
            element={
              <ProtectedRoute requireBusiness>
                <QueueConsolePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/queues"
            element={
              <ProtectedRoute requireBusiness>
                <ServicesAndQueuesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/staff"
            element={
              <ProtectedRoute requireBusiness>
                <StaffManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/analytics"
            element={
              <ProtectedRoute requireBusiness allowedRoles={['OWNER', 'MANAGER']}>
                <AnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/alerts"
            element={
              <ProtectedRoute requireBusiness allowedRoles={['OWNER', 'MANAGER']}>
                <AlertsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/billing"
            element={
              <ProtectedRoute requireBusiness allowedRoles={['OWNER', 'MANAGER']}>
                <BillingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute requireBusiness={false} requirePlatformAdmin>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route path="/b/:slug" element={<PublicBusinessPage />} />
          <Route path="/track/:trackingToken" element={<TrackTokenPage />} />
          <Route path="/display/:queueId" element={<DisplayPage />} />
          <Route
            path="*"
            element={
              <MainLayout>
                <NotFoundPage />
              </MainLayout>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
