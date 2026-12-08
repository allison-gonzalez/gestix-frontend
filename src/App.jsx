import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';

// Auth (HEAD)
import { AuthProvider } from './contexts/AuthContext';
import { NotificacionesProvider } from './contexts/NotificacionesContext';
import { PermissionsProvider } from './contexts/PermissionsContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ProtectedRouteWithPermission } from './components/ProtectedRouteWithPermission';
import { useAuth } from './hooks/useAuth';
import { usePermission } from './hooks/usePermission';
import { usePermissionsMap } from './contexts/PermissionsContext';
import { FaSpinner } from 'react-icons/fa';
import Login from './pages/Login';
import Register from './pages/Register';

// Layout (MAIN)
import Navbar, { SidebarProvider, useSidebarState } from './components/layout/Navbar';
import Header from './components/layout/Header';
import LoadingBar from './components/common/LoadingBar';
import OfflineBanner from './components/common/OfflineBanner';
import InstallPrompt from './components/common/InstallPrompt';
import { LoadingProvider } from './context/LoadingContext';

// Pages (MAIN + comunes)
const Home = lazy(() => import('./pages/Home'));
const Descargas = lazy(() => import('./pages/Descargas'));
const Tickets = lazy(() => import('./pages/Tickets'));
const Ayuda = lazy(() => import('./pages/Ayuda'));
const Usuarios = lazy(() => import('./pages/Usuarios'));
const Administracion = lazy(() => import('./pages/Administracion'));
const AdminModule = lazy(() => import('./pages/AdminModule'));
const Reportes = lazy(() => import('./pages/Reportes'));
const Analiticas = lazy(() => import('./pages/Analiticas'));
const Profile = lazy(() => import('./pages/Profile'));

import './styles/index.css';
import './styles/TicketList.css';

// Se muestra mientras se descarga el código de la pantalla pedida (carga diferida por ruta).
function RouteLoading() {
  return (
    <div className="page-container" role="status" aria-live="polite">
      <div className="ul-state ul-state--loading" style={{ padding: '80px 20px' }}>
        <FaSpinner style={{ fontSize: '2.5rem', animation: 'ul-spin 0.9s linear infinite' }} />
        <span>Cargando…</span>
      </div>
    </div>
  );
}

function AppContent() {
  const { collapsed } = useSidebarState();
  const { hasPermission } = usePermission();
  const { isLoading: permissionsLoading } = usePermissionsMap();

  return (
    <div className="app-layout">
      <LoadingBar />
      <Navbar />
      <div className={`main-content ${!collapsed ? 'sidebar-expanded' : ''}`}>
        <Header />
        <main className="app-main">
          {permissionsLoading ? (
            <div className="page-container">
              <div className="ul-state ul-state--loading" style={{ padding: '80px 20px' }}>
                <FaSpinner style={{ fontSize: '2.5rem', animation: 'ul-spin 0.9s linear infinite' }} />
                <span>Cargando…</span>
              </div>
            </div>
          ) : (
          <Suspense fallback={<RouteLoading />}>
          <Routes>
            <Route path="/home" element={<Home />} />
            
            {/* Ruta del Perfil de Usuario */}
            <Route path="/perfil" element={<Profile />} />

            <Route path="/ayuda" element={<Ayuda />} />
            <Route
              path="/tickets"
              element={
                hasPermission('crear_ticket') || hasPermission('ver_reportes') ? (
                  <Tickets />
                ) : (
                  <PermissionGuardFallback />
                )
              }
            />
            <Route
              path="/usuarios"
              element={
                hasPermission('ver_usuarios') ? (
                  <Usuarios />
                ) : (
                  <PermissionGuardFallback />
                )
              }
            />
            <Route
              path="/reportes"
              element={
                hasPermission('ver_reportes') ? (
                  <Reportes />
                ) : (
                  <PermissionGuardFallback />
                )
              }
            />
            <Route
              path="/analiticas"
              element={
                hasPermission('ver_reportes') ? (
                  <Analiticas />
                ) : (
                  <PermissionGuardFallback />
                )
              }
            />
            <Route
              path="/administracion"
              element={
                hasPermission('acceso_admin_datos') ? (
                  <Administracion />
                ) : (
                  <PermissionGuardFallback />
                )
              }
            />
            <Route
              path="/admin"
              element={
                hasPermission('acceso_admin') ? (
                  <AdminModule />
                ) : (
                  <PermissionGuardFallback />
                )
              }
            />
          </Routes>
          </Suspense>
          )}
        </main>
      </div>
    </div>
  );
}

function PermissionGuardFallback() {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        flexDirection: 'column',
        gap: '20px',
      }}
    >
      <h2>Acceso Denegado</h2>
      <p>No tienes permisos para acceder a este módulo.</p>
    </div>
  );
}

function ProtectedLayout() {
  return (
    <ProtectedRoute>
      <PermissionsProvider>
        <LoadingProvider>
          <SidebarProvider>
            <AppContent />
          </SidebarProvider>
        </LoadingProvider>
      </PermissionsProvider>
    </ProtectedRoute>
  );
}

function PublicRoute({ children }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  if (isLoading) return null;
  if (isAuthenticated) {
    if (user?.must_change_password) return <Navigate to="/perfil" replace />;
    return <Navigate to="/home" replace />;
  }
  return children;
}

function App() {
  return (
    <AuthProvider>
      <NotificacionesProvider>
        <OfflineBanner />
        <InstallPrompt />
        <Router>
          <Routes>
            {/* Login (HEAD prioridad) */}
            <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />

            <Route path="/registro" element={<PublicRoute><Register /></PublicRoute>} />

            {/* Descargas: pública, sirve antes y después de iniciar sesión */}
            <Route path="/descargas" element={<Suspense fallback={null}><Descargas /></Suspense>} />

            {/* Redirect base */}
            <Route path="/" element={<Navigate to="/login" replace />} />

            {/* Rutas protegidas */}
            <Route path="/*" element={<ProtectedLayout />} />
          </Routes>
        </Router>
      </NotificacionesProvider>
    </AuthProvider>
  );
}

export default App;