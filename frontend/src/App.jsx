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
                  <div className="p-8">
                    <h1 className="text-2xl font-bold text-slate-900 mb-4">Projects</h1>
                    <p className="text-slate-600">Projects page coming soon...</p>
                  </div>
                </ProtectedRoute>
              } />
              
              <Route path="/project-allocations" element={
                <ProtectedRoute>
                  <div className="p-8">
                    <h1 className="text-2xl font-bold text-slate-900 mb-4">Project Allocations</h1>
                    <p className="text-slate-600">Project Allocations page coming soon...</p>
                  </div>
                </ProtectedRoute>
              } />
              
              {/* Catch all - redirect to employee */}
              <Route path="*" element={<Navigate to="/employee" replace />} />
            </Routes>
          </div>
        </Router>
      </EmployeeProvider>
    </AuthProvider>
  )
}

export default App
