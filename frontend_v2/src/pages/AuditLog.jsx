import { useState, useEffect } from 'react';
import apiClient from '../utils/auth.js';
import Header from '../components/Header.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

const AuditLog = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAuditLogs();
  }, []);

  const fetchAuditLogs = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get('/api/audit-logs');
      setLogs(response.data.logs || []);
    } catch (err) {
      console.error('Error fetching audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <LoadingSpinner message="Loading audit logs..." fullScreen />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-slate-900">Audit Log</h1>
          <p className="text-slate-600 mt-2">System activity and change history</p>
        </div>

        <div className="card p-6">
          {logs.length > 0 ? (
            <div className="space-y-3">
              {logs.map((log, index) => (
                <div key={index} className="p-4 bg-slate-50 rounded-lg">
                  <div className="font-medium text-slate-900">{log.action}</div>
                  <div className="text-sm text-slate-600">{log.timestamp}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-slate-600">
              <p>No audit logs available</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default AuditLog;
