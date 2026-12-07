import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
        <p className="text-sm text-slate-500">Checking session...</p>
      </div>
    </div>
  );
}

export function GuestOnlyRoute({ children }) {
  const { loading, isAuthenticated, isPlatformAdmin, businessId, needsOnboarding } = useAuth();

  if (loading) {
    return <FullPageSpinner />;
  }

  if (isAuthenticated) {
    if (isPlatformAdmin && !businessId) {
      return <Navigate to="/admin" replace />;
    }
    return <Navigate to={needsOnboarding ? '/onboarding' : '/dashboard'} replace />;
  }

  return children;
}

export function ProtectedRoute({
  children,
  requireBusiness = true,
  requireOnboardingPending = false,
  requirePlatformAdmin = false,
  allowedRoles,
}) {
  const { loading, isAuthenticated, isPlatformAdmin, businessId, role } = useAuth();
  const location = useLocation();

  if (loading) {
    return <FullPageSpinner />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requirePlatformAdmin && !isPlatformAdmin) {
    return <Navigate to={businessId ? '/dashboard' : '/'} replace />;
  }

  if (requireOnboardingPending && (businessId || isPlatformAdmin)) {
    return <Navigate to={isPlatformAdmin && !businessId ? '/admin' : '/dashboard'} replace />;
  }

  if (requireBusiness && !businessId) {
    return <Navigate to={isPlatformAdmin ? '/admin' : '/onboarding'} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
