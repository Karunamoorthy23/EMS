import { useEmployees } from '../context/EmployeeContext.jsx'
import Header from '../components/Header.jsx'
import EmployeeDirectory from './EmployeeDirectory.jsx'

const Dashboard = () => {
  const { getStats, getAllEmployees } = useEmployees()
  
  const stats = getStats()
  const allEmployees = getAllEmployees()



  return (
    <div className="min-h-screen bg-slate-100 font-sans">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Clean Welcome Section */}
        <div className="mb-8 animate-fade-in">
          <h1 className="page-title">Employee Directory</h1>
          <p className="page-subtitle">Manage your organization's workforce efficiently</p>
        </div>



        {/* Employee Directory Section */}
        <div className="animate-slide-in">
          <EmployeeDirectory embedded={true} />
        </div>
      </main>

    </div>
  )
}

export default Dashboard