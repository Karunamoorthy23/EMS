import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { AuthProvider } from './context/AuthContext.jsx'
import { EmployeeProvider } from './context/EmployeeContext.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'

// Pages
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import EmployeeDirectory from './pages/EmployeeDirectory.jsx'
import EmployeeDetail from './pages/EmployeeDetail.jsx'
import CreateEmployee from './pages/CreateEmployee.jsx'
import EditEmployee from './pages/EditEmployee.jsx'
import Projects from './pages/Projects.jsx'
import ProjectAllocations from './pages/ProjectAllocations.jsx'

// Styles
import './styles/index.css'

function App() {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '876289777625-4aaln03q0eq6ujhebc2eekl1shb1etg8.apps.googleusercontent.com'
  
  // Debug logging
  console.log('Environment VITE_GOOGLE_CLIENT_ID:', import.meta.env.VITE_GOOGLE_CLIENT_ID)
  console.log('Final googleClientId:', googleClientId)

  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      <AuthProvider>
        <EmployeeProvider>
          <Router>
            <div className="min-h-screen bg-slate-100 font-sans">
              <Routes>
                {/* Public Routes */}
                <Route path="/login" element={<Login />} />
                
                {/* Protected Routes */}
                <Route path="/" element={
                  <ProtectedRoute>
                    <Navigate to="/employee" replace />
                  </ProtectedRoute>
                } />
                
                <Route path="/employee" element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                } />
                
                <Route path="/directory" element={
                  <ProtectedRoute>
                    <EmployeeDirectory />
                  </ProtectedRoute>
                } />
                
                <Route path="/employee/:id" element={
                  <ProtectedRoute>
                    <EmployeeDetail />
                  </ProtectedRoute>
                } />
                
                <Route path="/employee/create" element={
                  <ProtectedRoute>
                    <CreateEmployee />
                  </ProtectedRoute>
                } />
                
                <Route path="/employee/:id/edit" element={
                  <ProtectedRoute>
                    <EditEmployee />
                  </ProtectedRoute>
                } />
                
                <Route path="/projects" element={
                  <ProtectedRoute>
                    <Projects />
                  </ProtectedRoute>
                } />
                
                <Route path="/project-allocations" element={
                  <ProtectedRoute>
                    <ProjectAllocations />
                  </ProtectedRoute>
                } />
                
                {/* Catch all - redirect to employee */}
                <Route path="*" element={<Navigate to="/employee" replace />} />
              </Routes>
            </div>
          </Router>
        </EmployeeProvider>
      </AuthProvider>
    </GoogleOAuthProvider>
  )
}

export default App