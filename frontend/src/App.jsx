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
import ProjectDetails from './pages/ProjectDetails.jsx'
import Skills from './pages/Skills.jsx'
import CustomerProjects from './pages/CustomerProjects.jsx'

// Styles
import './styles/index.css'

function App() {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID 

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
                    <Navigate to="/workforce" replace />
                  </ProtectedRoute>
                } />
                
                <Route path="/workforce" element={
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
                
                <Route path="/project/:id" element={
                  <ProtectedRoute>
                    <ProjectDetails />
                  </ProtectedRoute>
                } />
                
                <Route path="/skills" element={
                  <ProtectedRoute>
                    <Skills />
                  </ProtectedRoute>
                } />
                
                <Route path="/customer-projects" element={
                  <ProtectedRoute>
                    <CustomerProjects />
                  </ProtectedRoute>
                } />
                
                {/* Catch all - redirect to workforce */}
                <Route path="*" element={<Navigate to="/workforce" replace />} />
              </Routes>
            </div>
          </Router>
        </EmployeeProvider>
      </AuthProvider>
    </GoogleOAuthProvider>
  )
}

export default App