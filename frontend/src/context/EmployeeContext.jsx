import { createContext, useContext, useState, useEffect } from 'react'
import { useAuth } from './AuthContext.jsx'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../utils/constants.js'

const EmployeeContext = createContext()

export const useEmployees = () => {
  const context = useContext(EmployeeContext)
  if (context === undefined) {
    throw new Error('useEmployees must be used within an EmployeeProvider')
  }
  return context
}

// Mock employee data based on wireframes
const mockEmployees = [
  {
    id: 'EMP001',
    employeeId: 'EMP001',
    firstName: 'Jane',
    lastName: 'Doe',
    email: 'jane.doe@company.com',
    phone: '+1 (555) 123-4567',
    title: 'Senior Engineer',
    department: 'Engineering',
    location: 'New York',
    experience: '5 years',
    manager: 'John Smith',
    hireDate: '2021-03-15',
    salary: '$120,000',
    address: '123 Main St, New York, NY 10001',
    dateOfBirth: '1990-05-15',
    employmentType: 'Full-time',
    avatar: 'JD',
    skills: ['JavaScript', 'React', 'Node.js', 'Python', 'AWS', 'Docker', 'PostgreSQL', 'Git'],
    certifications: [
      {
        title: 'AWS Certified Solutions Architect',
        issuer: 'Amazon Web Services',
        expiry: 'Dec 2025'
      },
      {
        title: 'Certified Kubernetes Administrator',
        issuer: 'Cloud Native Computing Foundation',
        expiry: 'Mar 2026'
      },
      {
        title: 'Professional Scrum Master I',
        issuer: 'Scrum.org',
        expiry: 'No expiration'
      }
    ],
    directReports: [
      { id: 'EMP006', name: 'Robert Wilson', title: 'Junior Developer', avatar: 'RW' },
      { id: 'EMP008', name: 'Alice Thompson', title: 'Junior Developer', avatar: 'AT' },
      { id: 'EMP009', name: 'Mark Chen', title: 'QA Engineer', avatar: 'MC' }
    ]
  },
  {
    id: 'EMP002',
    employeeId: 'EMP002',
    firstName: 'John',
    lastName: 'Smith',
    email: 'john.smith@company.com',
    phone: '+1 (555) 234-5678',
    title: 'Product Manager',
    department: 'Product',
    location: 'San Francisco',
    experience: '4 years',
    manager: 'Sarah Johnson',
    hireDate: '2020-01-10',
    salary: '$130,000',
    address: '456 Tech St, San Francisco, CA 94105',
    dateOfBirth: '1988-08-22',
    employmentType: 'Full-time',
    avatar: 'JS',
    skills: ['Product Strategy', 'Analytics', 'Agile', 'SQL', 'Figma'],
    certifications: [],
    directReports: []
  },
  {
    id: 'EMP003',
    employeeId: 'EMP003',
    firstName: 'Sarah',
    lastName: 'Johnson',
    email: 'sarah.johnson@company.com',
    phone: '+1 (555) 345-6789',
    title: 'Marketing Director',
    department: 'Marketing',
    location: 'San Francisco',
    experience: '6 years',
    manager: 'Michael Brown',
    hireDate: '2019-05-15',
    salary: '$140,000',
    address: '789 Market St, San Francisco, CA 94103',
    dateOfBirth: '1985-12-03',
    employmentType: 'Full-time',
    avatar: 'SJ',
    skills: ['Digital Marketing', 'Content Strategy', 'Analytics', 'SEO', 'Social Media'],
    certifications: [],
    directReports: []
  },
  {
    id: 'EMP004',
    employeeId: 'EMP004',
    firstName: 'Michael',
    lastName: 'Brown',
    email: 'michael.brown@company.com',
    phone: '+1 (555) 456-7890',
    title: 'Sales Representative',
    department: 'Sales',
    location: 'London',
    experience: '2 years',
    manager: 'Kevin Lee',
    hireDate: '2022-08-01',
    salary: '$90,000',
    address: '123 Business Rd, London, UK',
    dateOfBirth: '1992-03-18',
    employmentType: 'Full-time',
    avatar: 'MB',
    skills: ['Sales', 'CRM', 'Negotiation', 'Client Relations'],
    certifications: [],
    directReports: []
  },
  {
    id: 'EMP005',
    employeeId: 'EMP005',
    firstName: 'Emily',
    lastName: 'Davis',
    email: 'emily.davis@company.com',
    phone: '+1 (555) 567-8901',
    title: 'HR Manager',
    department: 'Human Resources',
    location: 'New York',
    experience: '3 years',
    manager: 'Lisa Anderson',
    hireDate: '2020-11-20',
    salary: '$115,000',
    address: '456 HR Plaza, New York, NY 10016',
    dateOfBirth: '1987-07-25',
    employmentType: 'Full-time',
    avatar: 'ED',
    skills: ['HR Management', 'Recruiting', 'Employee Relations', 'Compliance'],
    certifications: [],
    directReports: []
  },
  {
    id: 'EMP006',
    employeeId: 'EMP006',
    firstName: 'Robert',
    lastName: 'Wilson',
    email: 'robert.wilson@company.com',
    phone: '+1 (555) 678-9012',
    title: 'Junior Developer',
    department: 'Engineering',
    location: 'New York',
    experience: '1 year',
    manager: 'Jane Doe',
    hireDate: '2023-02-15',
    salary: '$85,000',
    address: '789 Dev St, New York, NY 10018',
    dateOfBirth: '1995-11-12',
    employmentType: 'Full-time',
    avatar: 'RW',
    skills: ['JavaScript', 'React', 'HTML', 'CSS', 'Git'],
    certifications: [],
    directReports: []
  },
  {
    id: 'EMP007',
    employeeId: 'EMP007',
    firstName: 'Lisa',
    lastName: 'Anderson',
    email: 'lisa.anderson@company.com',
    phone: '+1 (555) 789-0123',
    title: 'Finance Analyst',
    department: 'Finance',
    location: 'New York',
    experience: '2 years',
    manager: 'David Martinez',
    hireDate: '2021-09-30',
    salary: '$95,000',
    address: '321 Finance Ave, New York, NY 10019',
    dateOfBirth: '1989-04-08',
    employmentType: 'Full-time',
    avatar: 'LA',
    skills: ['Financial Analysis', 'Excel', 'SQL', 'Tableau', 'Accounting'],
    certifications: [],
    directReports: []
  },
  {
    id: 'EMP010',
    employeeId: 'EMP010',
    firstName: 'Kevin',
    lastName: 'Lee',
    email: 'kevin.lee@company.com',
    phone: '+1 (555) 890-1234',
    title: 'Sales Manager',
    department: 'Sales',
    location: 'London',
    experience: '6 years',
    manager: 'Sarah Johnson',
    hireDate: '2018-04-12',
    salary: '$125,000',
    address: '654 Sales St, London, UK',
    dateOfBirth: '1983-09-20',
    employmentType: 'Full-time',
    avatar: 'KL',
    skills: ['Sales Management', 'Team Leadership', 'Strategy', 'CRM', 'Analytics'],
    certifications: [],
    directReports: []
  }
]

export const EmployeeProvider = ({ children }) => {
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(false)
  const { isAuthenticated } = useAuth()

  // Refresh employees from backend
  const refreshEmployees = async () => {
    if (!isAuthenticated()) return
    
    const token = getCookie(TOKEN)
    if (!token) return
    
    setLoading(true)
    try {
      const response = await fetch(`${getApiBaseUrl()}/api/employees`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (response.ok) {
        const data = await response.json()
        setEmployees(data.employees || [])
      }
    } catch (error) {
      console.error('Error refreshing employees:', error)
    } finally {
      setLoading(false)
    }
  }

  // Load employees from backend when component mounts
  useEffect(() => {
    if (isAuthenticated()) {
      refreshEmployees()
    } else {
      // Use mock data when not authenticated
      setEmployees(mockEmployees)
    }
  }, [isAuthenticated])

  // Get all employees
  const getAllEmployees = () => employees

  // Get employee by ID
  const getEmployeeById = (id) => {
    if (!id) return null
    return employees.find(emp => 
      emp.id === id || 
      emp.employee_id === id || 
      emp.employeeId === id ||
      emp.id === parseInt(id) ||
      emp.employee_id === parseInt(id) ||
      emp.employeeId === parseInt(id)
    )
  }

  // Add new employee
  const addEmployee = async (employeeData) => {
    setLoading(true)
    try {
      // Frontend validation: Check if email already exists
      if (employeeData.email) {
        const existingEmployee = employees.find(emp => emp.email === employeeData.email)
        if (existingEmployee) {
          throw new Error('Email ID already exists')
        }
      }

      if (isAuthenticated()) {
        // Backend API call
        const token = getCookie(TOKEN)
        if (!token) {
          throw new Error('No authentication token found')
        }

        // Transform frontend field names to backend field names
        const backendData = {
          first_name: employeeData.firstName,
          last_name: employeeData.lastName,
          email: employeeData.email,
          mobile_number: employeeData.phone || null,
          designation: employeeData.title || null,
          department: employeeData.department || null,
          work_location_state: employeeData.location || null,
          employment_type: employeeData.employmentType || null,
          date_of_joining: employeeData.hireDate || null,
          employee_id: employeeData.employeeId,
          reporting_manager_name: employeeData.managerName || null,
          // Handle billing rate properly
          billing_rate_per_hour: employeeData.billingRate && employeeData.billingRate.trim() 
            ? parseFloat(employeeData.billingRate) 
            : null
        }

        // Remove any undefined or empty string values that might cause issues
        Object.keys(backendData).forEach(key => {
          if (backendData[key] === undefined || backendData[key] === '') {
            backendData[key] = null
          }
        })

        console.log('Sending data to backend:', backendData)

        const response = await fetch(`${getApiBaseUrl()}/api/employees`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(backendData)
        })

        if (!response.ok) {
          let errorMessage = 'Failed to create employee'
          try {
            const errorData = await response.json()
            errorMessage = errorData.error || errorMessage
            console.error('Backend error response:', errorData)
          } catch (parseError) {
            console.error('Failed to parse error response:', parseError)
            errorMessage = `Server error: ${response.status} ${response.statusText}`
          }
          throw new Error(errorMessage)
        }

        const data = await response.json()
        
        // Refresh employees list
        await refreshEmployees()
        
        return { success: true, employee: data.employee }
      } else {
        // Mock data creation
        const newId = employeeData.employeeId || `EMP${String(employees.length + 1).padStart(3, '0')}`
        const newEmployee = {
          ...employeeData,
          id: newId,
          employeeId: newId,
          avatar: `${employeeData.firstName[0]}${employeeData.lastName[0]}`,
          skills: employeeData.skills || [],
          certifications: employeeData.certifications || [],
          directReports: []
        }
        
        setEmployees(prev => [...prev, newEmployee])
        return { success: true, employee: newEmployee }
      }
    } catch (error) {
      console.error('Error adding employee:', error)
      return { success: false, error: error.message }
    } finally {
      setLoading(false)
    }
  }

  // Update employee
  const updateEmployee = async (id, updates) => {
    setLoading(true)
    try {
      // Frontend validation: Check if email already exists for other employees
      if (updates.email) {
        const existingEmployee = employees.find(emp => {
          const empId = emp.id || emp.employee_id || emp.employeeId
          const currentId = parseInt(id)
          return emp.email === updates.email && empId !== currentId
        })
        if (existingEmployee) {
          throw new Error('Email ID already exists for another employee')
        }
      }

      if (isAuthenticated()) {
        // Backend API call
        const token = getCookie(TOKEN)
        if (!token) {
          throw new Error('No authentication token found')
        }

        const response = await fetch(`${getApiBaseUrl()}/api/employees/${id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(updates)
        })

        if (!response.ok) {
          const errorData = await response.json()
          throw new Error(errorData.error || 'Failed to update employee')
        }

        const data = await response.json()
        
        // Update local state
        setEmployees(prev => 
          prev.map(emp => {
            const empId = emp.id || emp.employee_id || emp.employeeId
            const currentId = parseInt(id)
            if (empId === currentId) {
              // Use the updated employee data from backend response
              const updatedEmp = { 
                ...emp, 
                ...data.employee,
                // Ensure avatar is updated with correct field names
                avatar: `${data.employee.first_name?.[0] || data.employee.firstName?.[0] || emp.first_name?.[0] || emp.firstName?.[0] || ''}${data.employee.last_name?.[0] || data.employee.lastName?.[0] || emp.last_name?.[0] || emp.lastName?.[0] || ''}`
              }
              console.log('Updated employee in state:', updatedEmp)
              return updatedEmp
            }
            return emp
          })
        )
        
        return { success: true, employee: data.employee }
      } else {
        // Mock data update
        setEmployees(prev => 
          prev.map(emp => 
            emp.id === id 
              ? { ...emp, ...updates, avatar: `${updates.firstName?.[0] || emp.firstName[0]}${updates.lastName?.[0] || emp.lastName[0]}` }
              : emp
          )
        )
        return { success: true }
      }
    } catch (error) {
      console.error('Error updating employee:', error)
      return { success: false, error: error.message }
    } finally {
      setLoading(false)
    }
  }

  // Delete employee (remove completely)
  const deleteEmployee = async (id) => {
    setLoading(true)
    try {
      if (isAuthenticated()) {
        // Backend API call
        const token = getCookie(TOKEN)
        if (!token) {
          throw new Error('No authentication token found')
        }

        console.log('Attempting to delete employee with ID:', id)
        const response = await fetch(`${getApiBaseUrl()}/api/employees/${id}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })

        if (!response.ok) {
          const errorData = await response.json()
          console.error('Delete API error:', errorData)
          throw new Error(errorData.error || 'Failed to delete employee')
        }

        const result = await response.json()
        console.log('Delete API success:', result)

        // Update local state - filter by multiple possible ID fields
        setEmployees(prev => prev.filter(emp => {
          const empId = emp.id || emp.employee_id || emp.employeeId
          const deleteId = parseInt(id)
          return empId !== deleteId
        }))
        
        return { success: true }
      } else {
        // Mock data deletion
        setEmployees(prev => prev.filter(emp => {
          const empId = emp.id || emp.employee_id || emp.employeeId
          const deleteId = parseInt(id)
          return empId !== deleteId
        }))
        return { success: true }
      }
    } catch (error) {
      console.error('Error deleting employee:', error)
      return { success: false, error: error.message }
    } finally {
      setLoading(false)
    }
  }

  // Search and filter employees
  const searchEmployees = (query, filters = {}) => {
    try {
      let filtered = employees || []

      // Apply text search
      if (query && query.trim()) {
        const searchLower = query.toLowerCase().trim()
        filtered = filtered.filter(emp => {
          try {
            // Handle both mock data field names and backend field names
            const firstName = (emp.first_name || emp.firstName || '').toString()
            const lastName = (emp.last_name || emp.lastName || '').toString()
            const email = (emp.email || '').toString()
            const employeeId = (emp.employee_id || emp.employeeId || emp.id || '').toString()
            const department = (emp.department || '').toString()
            const designation = (emp.designation || emp.title || '').toString()
            const location = (emp.work_location_state || emp.location || '').toString()
            
            const matches = 
              firstName.toLowerCase().includes(searchLower) ||
              lastName.toLowerCase().includes(searchLower) ||
              email.toLowerCase().includes(searchLower) ||
              employeeId.toLowerCase().includes(searchLower) ||
              department.toLowerCase().includes(searchLower) ||
              designation.toLowerCase().includes(searchLower) ||
              location.toLowerCase().includes(searchLower) ||
              // Search in full name
              `${firstName} ${lastName}`.toLowerCase().includes(searchLower)
            
            return matches
          } catch (error) {
            console.warn('Error filtering employee:', emp, error)
            return false
          }
        })
      }

      // Apply filters
      if (filters.department) {
        filtered = filtered.filter(emp => {
          try {
            return emp.department && emp.department === filters.department
          } catch (error) {
            console.warn('Error filtering by department:', emp, error)
            return false
          }
        })
      }
      if (filters.location) {
        filtered = filtered.filter(emp => {
          try {
            const location = emp.work_location_state || emp.location
            return location && location === filters.location
          } catch (error) {
            console.warn('Error filtering by location:', emp, error)
            return false
          }
        })
      }
      if (filters.role) {
        filtered = filtered.filter(emp => {
          try {
            const designation = emp.designation || emp.title
            return designation && designation.includes(filters.role)
          } catch (error) {
            console.warn('Error filtering by role:', emp, error)
            return false
          }
        })
      }

      return filtered
    } catch (error) {
      console.error('Error in searchEmployees:', error)
      return []
    }
  }

  // Get statistics
  const getStats = () => {
    const totalEmployees = employees.length
    const departments = [...new Set(employees.map(emp => emp.department))].length
    
    // Recent activity mock
    const recentUpdates = employees.slice(-5).reverse()

    return {
      totalEmployees,
      departments,
      recentUpdates: recentUpdates.length
    }
  }

  // Get department overview
  const getDepartmentOverview = () => {
    const deptMap = employees.reduce((acc, emp) => {
      if (!acc[emp.department]) {
        acc[emp.department] = {
          name: emp.department,
          count: 0,
          employees: []
        }
      }
      acc[emp.department].count++
      acc[emp.department].employees.push(emp)
      return acc
    }, {})

    return Object.values(deptMap).map(dept => ({
      ...dept,
      manager: dept.employees.find(emp => emp.title.includes('Manager') || emp.title.includes('Director'))?.firstName + ' ' + 
               dept.employees.find(emp => emp.title.includes('Manager') || emp.title.includes('Director'))?.lastName || 'TBD',
      locations: [...new Set(dept.employees.map(emp => emp.location))].join(', ')
    }))
  }

  // Get work locations from backend
  const getWorkLocations = async () => {
    if (!isAuthenticated()) {
      // Return mock locations when not authenticated
      return [...new Set(employees.map(emp => emp.work_location_state || emp.location).filter(Boolean))]
    }
    
    const token = getCookie(TOKEN)
    if (!token) return []
    
    try {
      const response = await fetch(`${getApiBaseUrl()}/api/employees/locations`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (response.ok) {
        const data = await response.json()
        return data.locations || []
      }
    } catch (error) {
      console.error('Error fetching work locations:', error)
    }
    
    return []
  }

  // Get all employees for manager dropdown
  const getAllEmployeesForManager = () => {
    return employees
      .map(emp => ({
        id: emp.id,
        name: `${emp.first_name || emp.firstName} ${emp.last_name || emp.lastName}`,
        title: emp.designation || emp.title,
        department: emp.department
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  const value = {
    employees,
    loading,
    getAllEmployees,
    getEmployeeById,
    addEmployee,
    updateEmployee,
    deleteEmployee,
    searchEmployees,
    getStats,
    getDepartmentOverview,
    refreshEmployees,
    getWorkLocations,
    getAllEmployeesForManager
  }

  return (
    <EmployeeContext.Provider value={value}>
      {children}
    </EmployeeContext.Provider>
  )
}
