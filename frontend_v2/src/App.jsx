import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { lazy, Suspense } from 'react';
import { AuthProvider } from './context/AuthContext.jsx';
import { EmployeeProvider } from './context/EmployeeContext.jsx';
import { PermissionProvider } from './context/PermissionContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import LoadingSpinner from './components/LoadingSpinner.jsx';

// Eager load critical pages
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';

// Lazy load non-critical pages for better performance
const EmployeeDirectory = lazy(() => import('./pages/EmployeeDirectory.jsx'));
const EmployeeDetail = lazy(() => import('./pages/EmployeeDetail.jsx'));
const EmployeeProfile = lazy(() => import('./pages/EmployeeProfile.jsx'));
const CreateEmployee = lazy(() => import('./pages/CreateEmployee.jsx'));
const EditEmployee = lazy(() => import('./pages/EditEmployee.jsx'));
const Projects = lazy(() => import('./pages/Projects.jsx'));
const ProjectDetails = lazy(() => import('./pages/ProjectDetails.jsx'));
const Skills = lazy(() => import('./pages/Skills.jsx'));
const KRA = lazy(() => import('./pages/KRA.jsx'));
const GoalsAndMilestonesStandalone = lazy(() => import('./pages/GoalsAndMilestonesStandalone.jsx'));
const EmployeeTree = lazy(() => import('./pages/EmployeeTree.jsx'));
const AuditLog = lazy(() => import('./pages/AuditLog.jsx'));
const AdminLogin = lazy(() => import('./pages/AdminLogin.jsx'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'));
const Culture = lazy(() => import('./pages/culture/Culture.jsx'));
const CompareEmployeeUpdate = lazy(() => import('./pages/CompareEmployeeUpdate.jsx'));
const PreviewEmployeeUpdate = lazy(() => import('./pages/PreviewEmployeeUpdate.jsx'));

// Styles
import './styles/index.scss';

// Optimized loading component for lazy-loaded routes
const PageLoader = () => (
  <div className="min-h-screen bg-slate-100">
    <LoadingSpinner message="Loading page..." fullScreen />
  </div>
);

// Optimized protected route wrapper with suspense
const ProtectedRouteWithSuspense = ({ children }) => (
  <ProtectedRoute>
    <Suspense fallback={<PageLoader />}>
      {children}
    </Suspense>
  </ProtectedRoute>
);

const App = () => {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      <AuthProvider>
        <EmployeeProvider>
          <PermissionProvider>
            <Router>
              <div className="min-h-screen bg-slate-100 font-sans">
                <Routes>
                  {/* Public Routes - No lazy loading for login pages */}
                  <Route path="/login" element={<Login />} />
                  <Route path="/admin/login" element={
                    <Suspense fallback={<PageLoader />}>
                      <AdminLogin />
                    </Suspense>
                  } />
                  
                  {/* Root redirect */}
                  <Route path="/" element={
                    <ProtectedRoute>
                      <Navigate to="/workforce" replace />
                    </ProtectedRoute>
                  } />
                  
                  {/* Main Dashboard - Eager loaded for performance */}
                  <Route path="/workforce" element={
                    <ProtectedRoute>
                      <Dashboard />
                    </ProtectedRoute>
                  } />
                  
                  {/* Employee Routes - Lazy loaded */}
                  <Route path="/directory" element={
                    <ProtectedRouteWithSuspense>
                      <EmployeeDirectory />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  <Route path="/employee/:id" element={
                    <ProtectedRouteWithSuspense>
                      <EmployeeDetail />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  <Route path="/employee-profile/:id" element={
                    <ProtectedRouteWithSuspense>
                      <EmployeeProfile />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  <Route path="/employee/create" element={
                    <ProtectedRouteWithSuspense>
                      <CreateEmployee />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  <Route path="/employee/:id/edit" element={
                    <ProtectedRouteWithSuspense>
                      <EditEmployee />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  {/* Project Routes - Lazy loaded */}
                  <Route path="/projects" element={
                    <ProtectedRouteWithSuspense>
                      <Projects />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  <Route path="/project/:id" element={
                    <ProtectedRouteWithSuspense>
                      <ProjectDetails />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  {/* Skills Route - Lazy loaded */}
                  <Route path="/skills" element={
                    <ProtectedRouteWithSuspense>
                      <Skills />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  {/* KRA Routes - Lazy loaded, reuse same component */}
                  <Route path="/kra" element={
                    <ProtectedRouteWithSuspense>
                      <KRA />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  <Route path="/kra/assignment" element={
                    <ProtectedRouteWithSuspense>
                      <KRA />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  <Route path="/kra/goals" element={
                    <ProtectedRouteWithSuspense>
                      <KRA />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  <Route path="/kra/overall" element={
                    <ProtectedRouteWithSuspense>
                      <KRA />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  {/* Goals and Milestones - Lazy loaded */}
                  <Route path="/goals-milestones" element={
                    <ProtectedRouteWithSuspense>
                      <GoalsAndMilestonesStandalone />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  {/* Employee Tree - Lazy loaded */}
                  <Route path="/employee-tree" element={
                    <ProtectedRouteWithSuspense>
                      <EmployeeTree />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  {/* Culture Routes - Lazy loaded, reuse same component */}
                  <Route path="/culture" element={
                    <ProtectedRouteWithSuspense>
                      <Culture />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  <Route path="/culture/performance" element={
                    <ProtectedRouteWithSuspense>
                      <Culture />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  <Route path="/culture/morale" element={
                    <ProtectedRouteWithSuspense>
                      <Culture />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  {/* Audit Log - Lazy loaded */}
                  <Route path="/audit-log" element={
                    <ProtectedRouteWithSuspense>
                      <AuditLog />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  {/* Pending Updates Routes - Lazy loaded */}
                  <Route path="/pending-updates/:updateId/compare" element={
                    <ProtectedRouteWithSuspense>
                      <CompareEmployeeUpdate />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  <Route path="/pending-updates/:updateId/preview" element={
                    <ProtectedRouteWithSuspense>
                      <PreviewEmployeeUpdate />
                    </ProtectedRouteWithSuspense>
                  } />
                  
                  {/* Admin Routes - Lazy loaded */}
                  <Route path="/admin/dashboard" element={
                    <Suspense fallback={<PageLoader />}>
                      <AdminDashboard />
                    </Suspense>
                  } />
                  
                  {/* Catch all - redirect to workforce */}
                  <Route path="*" element={<Navigate to="/workforce" replace />} />
                </Routes>
              </div>
            </Router>
          </PermissionProvider>
        </EmployeeProvider>
      </AuthProvider>
    </GoogleOAuthProvider>
  );
};

export default App;
