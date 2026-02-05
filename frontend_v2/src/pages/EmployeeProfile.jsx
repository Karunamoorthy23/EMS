import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { usePermissions } from '../context/PermissionContext.jsx';
import apiClient from '../utils/auth.js';
import Header from '../components/Header.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

const EmployeeProfile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { hasPermission } = usePermissions();
  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    fetchEmployeeProfile();
  }, [id]);

  const fetchEmployeeProfile = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get(`/api/employees/${id}`);
      setEmployee(response.data.employee || response.data);
    } catch (err) {
      console.error('Error fetching employee profile:', err);
      setError('Failed to load employee profile');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <LoadingSpinner message="Loading employee profile..." fullScreen />
      </div>
    );
  }

  if (error || !employee) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="max-w-7xl mx-auto px-4 py-8">
          <div className="card p-6 text-center">
            <p className="text-red-600">{error || 'Employee not found'}</p>
            <button onClick={() => navigate('/directory')} className="btn-primary mt-4">
              Back to Directory
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6 flex justify-between items-center">
          <button onClick={() => navigate(-1)} className="btn-secondary">
            ← Back
          </button>
          {hasPermission('workforce-edit') && (
            <button onClick={() => navigate(`/employee/${id}/edit`)} className="btn-primary">
              Edit Profile
            </button>
          )}
        </div>

        <div className="card p-6">
          <div className="flex items-start gap-6 mb-6">
            <div className="w-24 h-24 bg-green-700 rounded-full flex items-center justify-center text-white text-2xl font-bold">
              {(employee.first_name?.[0] || '')}
              {(employee.last_name?.[0] || '')}
            </div>
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-slate-900">
                {employee.first_name} {employee.last_name}
              </h1>
              <p className="text-lg text-slate-600">{employee.designation}</p>
              <p className="text-slate-500">{employee.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">Employee ID</h3>
              <p className="text-slate-600">{employee.employee_id}</p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">Department</h3>
              <p className="text-slate-600">{employee.department || 'N/A'}</p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">Location</h3>
              <p className="text-slate-600">{employee.city || 'N/A'}</p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">Date of Joining</h3>
              <p className="text-slate-600">{employee.date_of_joining || 'N/A'}</p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">Reporting Manager</h3>
              <p className="text-slate-600">{employee.reporting_manager_name || 'N/A'}</p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">Employment Type</h3>
              <p className="text-slate-600">{employee.employment_type || 'N/A'}</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default EmployeeProfile;
