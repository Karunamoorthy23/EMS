import { useState, useEffect } from 'react';
import apiClient from '../utils/auth.js';
import Header from '../components/Header.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

const EmployeeTree = () => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchEmployees();
  }, []);

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get('/api/employees');
      setEmployees(response.data.employees || []);
    } catch (err) {
      console.error('Error fetching employees:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <LoadingSpinner message="Loading organization tree..." fullScreen />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-slate-900">Organization Tree</h1>
          <p className="text-slate-600 mt-2">Hierarchical view of the organization</p>
        </div>

        <div className="card p-6">
          <div className="text-center py-12 text-slate-600">
            <p className="text-lg">Organization Hierarchy</p>
            <p className="text-sm mt-2">{employees.length} employees</p>
          </div>
        </div>
      </main>
    </div>
  );
};

export default EmployeeTree;
