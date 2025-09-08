import { createContext, useContext, useState } from 'react'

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
  const [employees, setEmployees] = useState(mockEmployees)
  const [loading, setLoading] = useState(false)

  // Get all employees
  const getAllEmployees = () => employees

  // Get employee by ID
  const getEmployeeById = (id) => employees.find(emp => emp.id === id)

  // Add new employee
  const addEmployee = async (employeeData) => {
    setLoading(true)
    try {
      // Generate new employee ID if not provided
      const newId = employeeData.employeeId || `EMP${String(employees.length + 1).padStart(3, '0')}`
      const newEmployee = {
        ...employeeData,
        id: newId,
        employeeId: newId, // Ensure employeeId is set
        avatar: `${employeeData.firstName[0]}${employeeData.lastName[0]}`,
        skills: employeeData.skills || [],
        certifications: employeeData.certifications || [],
        directReports: []
      }
      
      setEmployees(prev => [...prev, newEmployee])
      console.log('Added employee:', newEmployee)
      return { success: true, employee: newEmployee }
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
      setEmployees(prev => 
        prev.map(emp => 
          emp.id === id 
            ? { ...emp, ...updates, avatar: `${updates.firstName?.[0] || emp.firstName[0]}${updates.lastName?.[0] || emp.lastName[0]}` }
            : emp
        )
      )
      return { success: true }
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
      setEmployees(prev => prev.filter(emp => emp.id !== id))
      return { success: true }
    } catch (error) {
      console.error('Error deleting employee:', error)
      return { success: false, error: error.message }
    } finally {
      setLoading(false)
    }
  }

  // Search and filter employees
  const searchEmployees = (query, filters = {}) => {
    let filtered = employees

    // Apply text search
    if (query && query.trim()) {
      const searchLower = query.toLowerCase().trim()
      filtered = filtered.filter(emp => {
        const matches = (emp.firstName && emp.firstName.toLowerCase().includes(searchLower)) ||
          (emp.lastName && emp.lastName.toLowerCase().includes(searchLower)) ||
          (emp.email && emp.email.toLowerCase().includes(searchLower)) ||
          (emp.id && emp.id.toLowerCase().includes(searchLower)) ||
          (emp.employeeId && emp.employeeId.toLowerCase().includes(searchLower)) ||
          (emp.department && emp.department.toLowerCase().includes(searchLower)) ||
          (emp.title && emp.title.toLowerCase().includes(searchLower)) ||
          (emp.experience && emp.experience.toLowerCase().includes(searchLower))
        
        // Debug logging for imported employees
        if (emp.id && emp.id.startsWith('EMP') && emp.id.length > 6) {
          console.log('Imported employee search:', {
            id: emp.id,
            employeeId: emp.employeeId,
            firstName: emp.firstName,
            lastName: emp.lastName,
            searchTerm: searchLower,
            matches: matches
          })
        }
        
        return matches
      })
    }

    // Apply filters
    if (filters.department) {
      filtered = filtered.filter(emp => emp.department && emp.department === filters.department)
    }
    if (filters.location) {
      filtered = filtered.filter(emp => emp.location && emp.location === filters.location)
    }
    if (filters.role) {
      filtered = filtered.filter(emp => emp.title && emp.title.includes(filters.role))
    }

    return filtered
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
    getDepartmentOverview
  }

  return (
    <EmployeeContext.Provider value={value}>
      {children}
    </EmployeeContext.Provider>
  )
}
