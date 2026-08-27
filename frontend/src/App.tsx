import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/shared/ProtectedRoute';
import { ErrorBoundary } from './components/errors/ErrorBoundary';
import { UnsavedChangesProvider } from './providers/UnsavedChangesProvider';
import { ToastProvider } from './providers/ToastProvider';
import { useAuth } from './hooks/useAuth';

// ── Lazy-loaded Route Components for Fast Mobile & Web Loading ──
const AuthPage = lazy(() => import('./features/auth/AuthPage').then((m) => ({ default: m.AuthPage })));
const LandingPage = lazy(() => import('./features/marketing/LandingPage').then((m) => ({ default: m.LandingPage })));
const PatientDashboard = lazy(() => import('./features/dashboard/PatientDashboard').then((m) => ({ default: m.PatientDashboard })));
const DoctorWorkspace = lazy(() => import('./features/doctor/DoctorWorkspace').then((m) => ({ default: m.DoctorWorkspace })));
const CaretakerWorkspace = lazy(() => import('./features/caretaker/CaretakerWorkspace').then((m) => ({ default: m.CaretakerWorkspace })));
const PatientCareNetwork = lazy(() => import('./features/connections/PatientCareNetwork').then((m) => ({ default: m.PatientCareNetwork })));
const EEGPage = lazy(() => import('./features/eeg/EEGPage').then((m) => ({ default: m.EEGPage })));
const MedicationsPage = lazy(() => import('./features/medications/MedicationsPage').then((m) => ({ default: m.MedicationsPage })));
const LifestylePage = lazy(() => import('./features/lifestyle/LifestylePage').then((m) => ({ default: m.LifestylePage })));
const EmergencyPage = lazy(() => import('./features/emergency/EmergencyPage').then((m) => ({ default: m.EmergencyPage })));
const ChatPage = lazy(() => import('./features/chat/ChatPage').then((m) => ({ default: m.ChatPage })));
const ProfilePage = lazy(() => import('./features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const AdminDashboard = lazy(() => import('./features/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));
const RecommendationsDashboard = lazy(() => import('./features/recommendations/RecommendationsDashboard').then((m) => ({ default: m.RecommendationsDashboard })));
const MedicalRecordsPage = lazy(() => import('./features/records/MedicalRecordsPage').then((m) => ({ default: m.MedicalRecordsPage })));

function RouteLoadingFallback() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
        gap: '16px',
        padding: '24px',
      }}
    >
      <div
        style={{
          width: '38px',
          height: '38px',
          border: '3px solid rgba(22, 101, 52, 0.12)',
          borderTopColor: '#166534',
          borderRadius: '50%',
          animation: 'epicareSpin 0.75s linear infinite',
        }}
      />
      <span style={{ fontSize: '13px', color: '#64748b', fontWeight: 500 }}>
        Loading secure workspace...
      </span>
      <style>{`
        @keyframes epicareSpin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

/* ────────────────────────────────────────────────────
   Dynamic Dashboard Router — Routes to role-specific workspace
   ──────────────────────────────────────────────────── */
function RoleBasedDashboard() {
  const { user } = useAuth();

  if (user?.role === 'DOCTOR') {
    return <DoctorWorkspace />;
  }
  if (user?.role === 'CARETAKER') {
    return <CaretakerWorkspace />;
  }
  if (user?.role === 'ADMIN') {
    return <AdminDashboard />;
  }
  return <PatientDashboard />;
}

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <UnsavedChangesProvider>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                {/* ── Public Routes ── */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/auth" element={<AuthPage />} />

                {/* ── Protected Routes (inside AppShell) ── */}
                <Route
                  element={
                    <ProtectedRoute>
                      <AppShell />
                    </ProtectedRoute>
                  }
                >
                  {/* Dynamic Dashboard based on user role */}
                  <Route path="/dashboard" element={<RoleBasedDashboard />} />

                  {/* Patient Clinical Modules (Restricted to PATIENT) */}
                  <Route
                    path="/records"
                    element={
                      <ProtectedRoute allowedRoles={['PATIENT']}>
                        <MedicalRecordsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/eeg"
                    element={
                      <ProtectedRoute allowedRoles={['PATIENT']}>
                        <EEGPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/medications"
                    element={
                      <ProtectedRoute allowedRoles={['PATIENT']}>
                        <MedicationsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/lifestyle"
                    element={
                      <ProtectedRoute allowedRoles={['PATIENT']}>
                        <LifestylePage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/emergency"
                    element={
                      <ProtectedRoute allowedRoles={['PATIENT']}>
                        <EmergencyPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/network"
                    element={
                      <ProtectedRoute allowedRoles={['PATIENT']}>
                        <PatientCareNetwork />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/insights"
                    element={
                      <ProtectedRoute allowedRoles={['PATIENT']}>
                        <RecommendationsDashboard />
                      </ProtectedRoute>
                    }
                  />

                  {/* General Utilities */}
                  <Route path="/chat" element={<ChatPage />} />
                  <Route path="/profile" element={<ProfilePage />} />

                  {/* Dedicated Role-Restricted Workspaces */}
                  <Route
                    path="/doctor"
                    element={
                      <ProtectedRoute allowedRoles={['DOCTOR', 'ADMIN']}>
                        <DoctorWorkspace />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/caretaker"
                    element={
                      <ProtectedRoute allowedRoles={['CARETAKER', 'ADMIN']}>
                        <CaretakerWorkspace />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute allowedRoles={['ADMIN']}>
                        <AdminDashboard />
                      </ProtectedRoute>
                    }
                  />
                </Route>

                {/* ── Catch-all ── */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </UnsavedChangesProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
