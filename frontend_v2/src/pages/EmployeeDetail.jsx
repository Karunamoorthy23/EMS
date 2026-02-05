import { useParams, Link } from 'react-router-dom'
import { useEmployee } from '@api/employees'
import { Header } from '@components/layout/Header'
import { Button, LoadingSpinner } from '@components/common'
import { getInitials, formatDate } from '@utils/helpers'

const EmployeeDetail = () => {
  const { id } = useParams()
  const { data: employee, isLoading } = useEmployee(id)

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="flex items-center justify-center h-96">
          <LoadingSpinner size="lg" />
        </div>
      </div>
    )
  }

  if (!employee) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-slate-900">Employee not found</h2>
            <Link to="/directory">
              <Button className="mt-4">Back to Directory</Button>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <Link to="/directory" className="text-primary-800 hover:text-primary-900 text-sm font-medium">
            ← Back to Directory
          </Link>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-gradient-to-r from-primary-600 to-primary-800 h-32"></div>
          
          <div className="px-6 pb-6">
            <div className="flex items-end -mt-16 mb-6">
              <div className="h-32 w-32 rounded-full bg-white p-2 shadow-lg">
                <div className="h-full w-full rounded-full bg-primary-600 flex items-center justify-center text-white text-3xl font-bold">
                  {getInitials(employee.firstName, employee.lastName)}
                </div>
              </div>
              <div className="ml-6 mb-2">
                <h1 className="text-3xl font-bold text-slate-900">
                  {employee.firstName} {employee.lastName}
                </h1>
                <p className="text-lg text-slate-600">{employee.designation}</p>
              </div>
              <div className="ml-auto mb-2">
                <Link to={`/employee/${id}/edit`}>
                  <Button>Edit Profile</Button>
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Personal Information</h2>
                <dl className="space-y-3">
                  <div>
                    <dt className="text-sm font-medium text-slate-500">Email</dt>
                    <dd className="text-sm text-slate-900">{employee.email}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-slate-500">Phone</dt>
                    <dd className="text-sm text-slate-900">{employee.phone || '-'}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-slate-500">Date of Birth</dt>
                    <dd className="text-sm text-slate-900">{formatDate(employee.dateOfBirth) || '-'}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-slate-500">Employee ID</dt>
                    <dd className="text-sm text-slate-900">{employee.employeeId}</dd>
                  </div>
                </dl>
              </div>

              <div>
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Employment Details</h2>
                <dl className="space-y-3">
                  <div>
                    <dt className="text-sm font-medium text-slate-500">Department</dt>
                    <dd className="text-sm text-slate-900">{employee.department || '-'}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-slate-500">Location</dt>
                    <dd className="text-sm text-slate-900">{employee.location || '-'}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-slate-500">Employment Type</dt>
                    <dd className="text-sm text-slate-900">{employee.employmentType || '-'}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-slate-500">Date of Joining</dt>
                    <dd className="text-sm text-slate-900">{formatDate(employee.dateOfJoining) || '-'}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-slate-500">Reporting Manager</dt>
                    <dd className="text-sm text-slate-900">{employee.reportingManager || '-'}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-slate-500">Status</dt>
                    <dd>
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        employee.status === 'Active' 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {employee.status}
                      </span>
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {employee.skills && employee.skills.length > 0 && (
              <div className="mt-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Skills</h2>
                <div className="flex flex-wrap gap-2">
                  {employee.skills.map((skill, index) => (
                    <span
                      key={index}
                      className="px-3 py-1 bg-primary-100 text-primary-800 rounded-full text-sm font-medium"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

export default EmployeeDetail
