import Header from '../components/Header.jsx';

const GoalsAndMilestonesStandalone = () => {
  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-slate-900">Goals & Milestones</h1>
          <p className="text-slate-600 mt-2">Track organizational goals and milestones</p>
        </div>

        <div className="card p-6">
          <div className="text-center py-12 text-slate-600">
            <p className="text-lg">Goals and Milestones Management</p>
            <p className="text-sm mt-2">Create and track organizational objectives</p>
          </div>
        </div>
      </main>
    </div>
  );
};

export default GoalsAndMilestonesStandalone;
