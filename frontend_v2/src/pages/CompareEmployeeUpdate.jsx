import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import apiClient from '../utils/auth.js';
import Header from '../components/Header.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

const CompareEmployeeUpdate = () => {
  const { updateId } = useParams();
  const navigate = useNavigate();
  const [updateData, setUpdateData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUpdateData();
  }, [updateId]);

  const fetchUpdateData = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get(`/api/pending-updates/${updateId}`);
      setUpdateData(response.data);
    } catch (err) {
      console.error('Error fetching update:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <LoadingSpinner message="Loading comparison..." fullScreen />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <button onClick={() => navigate(-1)} className="btn-secondary mb-4">
            ← Back
          </button>
          <h1 className="text-3xl font-bold text-slate-900">Compare Employee Update</h1>
          <p className="text-slate-600 mt-2">Review changes before approval</p>
        </div>

        <div className="card p-6">
          <div className="text-center py-12 text-slate-600">
            <p className="text-lg">Update Comparison</p>
            <p className="text-sm mt-2">Update ID: {updateId}</p>
          </div>
        </div>
      </main>
    </div>
  );
};

export default CompareEmployeeUpdate;
