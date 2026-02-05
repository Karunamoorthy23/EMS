import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import Header from '../components/Header.jsx';

const KRA = () => {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(() => {
    if (location.pathname.includes('/assignment')) return 'assignment';
    if (location.pathname.includes('/goals')) return 'goals';
    if (location.pathname.includes('/overall')) return 'overall';
    return 'assignment';
  });

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-slate-900">KRA Management</h1>
          <p className="text-slate-600 mt-2">Key Result Areas and Performance Tracking</p>
        </div>

        <div className="card p-6">
          <div className="flex gap-4 mb-6 border-b border-slate-200">
            <button
              onClick={() => setActiveTab('assignment')}
              className={`pb-2 px-4 font-medium transition-colors ${
                activeTab === 'assignment'
                  ? 'text-green-700 border-b-2 border-green-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Assignment
            </button>
            <button
              onClick={() => setActiveTab('goals')}
              className={`pb-2 px-4 font-medium transition-colors ${
                activeTab === 'goals'
                  ? 'text-green-700 border-b-2 border-green-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Goals & Milestones
            </button>
            <button
              onClick={() => setActiveTab('overall')}
              className={`pb-2 px-4 font-medium transition-colors ${
                activeTab === 'overall'
                  ? 'text-green-700 border-b-2 border-green-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Overall View
            </button>
          </div>

          <div className="py-4">
            {activeTab === 'assignment' && (
              <div className="text-center py-8 text-slate-600">
                <p>KRA Assignment functionality</p>
                <p className="text-sm mt-2">Assign Key Result Areas to employees</p>
              </div>
            )}
            {activeTab === 'goals' && (
              <div className="text-center py-8 text-slate-600">
                <p>Goals and Milestones tracking</p>
                <p className="text-sm mt-2">Track progress on goals and milestones</p>
              </div>
            )}
            {activeTab === 'overall' && (
              <div className="text-center py-8 text-slate-600">
                <p>Overall KRA view</p>
                <p className="text-sm mt-2">Comprehensive overview of all KRAs</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default KRA;
