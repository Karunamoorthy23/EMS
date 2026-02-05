import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useEmployees, useEmployeeLocations, useEmployeeDepartments } from '@api/employees'
import { Header } from '@components/layout/Header'
import { Button, Input, MultiSelect, LoadingSpinner } from '@components/common'
import { useDebounce, useFilters, usePagination } from '@hooks'
import { getInitials } from '@utils/helpers'

const EmployeeDirectory = () => {
  const [searchTerm, setSearchTerm] = useState('')
  const debouncedSearch = useDebounce(searchTerm, 300)
  
  const { filters, updateFilter, resetFilters } = useFilters({
    department: [],
    location: [],
    status: [],
  })
  
  const { page, limit, offset, nextPage, prevPage } = usePagination(0, 50)

  const queryFilters = useMemo(() => ({
    search: debouncedSearch,
    offset,
    limit,
    ...filters,
  }), [debouncedSearch, offset, limit, filters])

  const { data, isLoading } = useEmployees(queryFilters)
  const { data: locations = [] } = useEmployeeLocations()
  const { data: departments = [] } = useEmployeeDepartments()

  const locationOptions = locations.map(loc => ({ value: loc, label: loc }))
  const departmentOptions = departments.map(dept => ({ value: dept, label: dept }))
  const statusOptions = [
    { value: 'Active', label: 'Active' },
    { value: 'Inactive', label: 'Inactive' },
    { value: 'On Leave', label: 'On Leave' },
  ]

  const hasActiveFilters = filters.department.length > 0 || filters.location.length > 0 || filters.status.length > 0 || searchTerm

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Employee Directory</h1>
            <p className="text-slate-600 mt-2">
              {data?.total || 0} employees found
            </p>
          </div>
          <Link to="/employee/create">
            <Button>Add Employee</Button>
          </Link>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-6 mb-6 border border-slate-200">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
            <Input
              placeholder="Search employees..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="md:col-span-1"
            />
            
            <MultiSelect
              label=""
              options={departmentOptions}
              selectedValues={filters.department}
              onSelectionChange={(values) => updateFilter('department', values)}
              placeholder="Filter by department"
            />
            
            <MultiSelect
              label=""
              options={locationOptions}
              selectedValues={filters.location}
              onSelectionChange={(values) => updateFilter('location', values)}
              placeholder="Filter by location"
            />
            
            <MultiSelect
              label=""
              options={statusOptions}
              selectedValues={filters.status}
              onSelectionChange={(values) => updateFilter('status', values)}
              placeholder="Filter by status"
            />
          </div>

          {hasActiveFilters && (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                Clear Filters
              </Button>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center h-96">
            <LoadingSpinner size="lg" />
          </div>
        ) : (
          <>
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Employee
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Department
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Location
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {data?.employees?.map((employee) => (
                    <tr key={employee.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="h-10 w-10 flex-shrink-0">
                            <div className="h-10 w-10 rounded-full bg-primary-600 flex items-center justify-center text-white font-semibold">
                              {getInitials(employee.firstName, employee.lastName)}
                            </div>
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-slate-900">
                              {employee.firstName} {employee.lastName}
                            </div>
                            <div className="text-sm text-slate-500">{employee.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-slate-900">{employee.department || '-'}</div>
                        <div className="text-sm text-slate-500">{employee.designation || '-'}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                        {employee.location || '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                          employee.status === 'Active' 
                            ? 'bg-green-100 text-green-800' 
                            : 'bg-red-100 text-red-800'
                        }`}>
                          {employee.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <Link
                          to={`/employee/${employee.id}`}
                          className="text-primary-800 hover:text-primary-900"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-6 flex items-center justify-between">
              <div className="text-sm text-slate-600">
                Showing {offset + 1} to {Math.min(offset + limit, data?.total || 0)} of {data?.total || 0} employees
              </div>
              <div className="flex space-x-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={prevPage}
                  disabled={page === 0}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={nextPage}
                  disabled={!data?.hasMore}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

export default EmployeeDirectory
