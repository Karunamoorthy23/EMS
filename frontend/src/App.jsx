import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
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

// Styles
import './styles/index.css'

function App() {
  return (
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
                  <Navigate to="/dashboard" replace />
                </ProtectedRoute>
              } />
              
              <Route path="/dashboard" element={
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
              
              {/* Catch all - redirect to dashboard */}
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </div>
        </Router>
      </EmployeeProvider>
    </AuthProvider>
  )
}

export default App
