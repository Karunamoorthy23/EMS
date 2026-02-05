import { useNavigate } from 'react-router-dom';
import Header from '../components/Header.jsx';

const AdminDashboard = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-slate-900">Admin Dashboard</h1>
          <p className="text-slate-600 mt-2">System administration and management</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="card p-6">
            <h3 className="font-semibold text-slate-900 mb-2">User Management</h3>
            <p className="text-sm text-slate-600 mb-4">Manage system users and permissions</p>
            <button className="btn-secondary text-sm">Manage Users</button>
          </div>
          
          <div className="card p-6">
            <h3 className="font-semibold text-slate-900 mb-2">System Settings</h3>
            <p className="text-sm text-slate-600 mb-4">Configure system parameters</p>
            <button className="btn-secondary text-sm">Settings</button>
          </div>
          
          <div className="card p-6">
            <h3 className="font-semibold text-slate-900 mb-2">Audit Logs</h3>
            <p className="text-sm text-slate-600 mb-4">View system activity logs</p>
            <button onClick={() => navigate('/audit-log')} className="btn-secondary text-sm">
              View Logs
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
