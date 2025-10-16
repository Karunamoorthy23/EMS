import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { usePermissions } from '../context/PermissionContext.jsx'
import Header from '../components/Header.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import apiClient, { uploadFile } from '../utils/auth.js'

const Skills = () => {
  const { user } = useAuth()
  const { hasPermission } = usePermissions()
  const [employees, setEmployees] = useState([])
  const [skills, setSkills] = useState([])
  const [employeeSkills, setEmployeeSkills] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All Departments')
  const [skillLevelFilter, setSkillLevelFilter] = useState('All Categories')
  const [categoryFilter, setCategoryFilter] = useState('All Categories')
  const [certificateFilter, setCertificateFilter] = useState('All Skills')
  const [skillsFilter, setSkillsFilter] = useState('All Skills')
  const [certificatesFilter, setCertificatesFilter] = useState('All Certificates')
  const [certificateStatusFilter, setCertificateStatusFilter] = useState('All Statuses')
  const [columnFilter, setColumnFilter] = useState('All Columns')
  const [skillsParentCategoryFilter, setSkillsParentCategoryFilter] = useState('All Categories')
  const [certificateParentCategoryFilter, setCertificateParentCategoryFilter] = useState('All Categories')
  
  // Tab state
  const [activeTab, setActiveTab] = useState('skills-management')
  
  // Filter visibility state
  const [showFilters, setShowFilters] = useState(false)
  
  // Skills Management tab states
  const [skillSearchTerm, setSkillSearchTerm] = useState('')
  const [parentSkillFilter, setParentSkillFilter] = useState('All Categories')
  const [viewMode, setViewMode] = useState('grid') // 'grid' or 'list'
  
  const [certificateSearchTerm, setCertificateSearchTerm] = useState('')
  const [certificateCategoryFilter, setCertificateCategoryFilter] = useState('All Categories')
  const [certificateDifficultyFilter, setCertificateDifficultyFilter] = useState('All Difficulties')
  const [certificateViewMode, setCertificateViewMode] = useState('grid') // 'grid' or 'list'
  
  // Accordion states for skill categories
  const [accordionState, setAccordionState] = useState({
    hardSkills: true,
    softSkills: true,
    certificatesList: true
  })
  
  // Modal states
  const [showSkillModal, setShowSkillModal] = useState(false)
  const [showEmployeeSkillModal, setShowEmployeeSkillModal] = useState(false)
  const [showMultiAllocSkillModal, setShowMultiAllocSkillModal] = useState(false)
  const [showMultiAllocCertificateModal, setShowMultiAllocCertificateModal] = useState(false)
  const [showCertificateManagementModal, setShowCertificateManagementModal] = useState(false)
  const [editingSkill, setEditingSkill] = useState(null)
  const [editingEmployeeSkill, setEditingEmployeeSkill] = useState(null)
  const [editingCertificate, setEditingCertificate] = useState(null)
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [selectedSkill, setSelectedSkill] = useState(null)
  const [isMatrixCellClick, setIsMatrixCellClick] = useState(false)
  
  // Loading states
  const [isCreatingSkill, setIsCreatingSkill] = useState(false)
  const [isUpdatingSkill, setIsUpdatingSkill] = useState(false)
  const [isCreatingEmployeeSkill, setIsCreatingEmployeeSkill] = useState(false)
  const [isUpdatingEmployeeSkill, setIsUpdatingEmployeeSkill] = useState(false)
  const [isDeletingEmployeeSkill, setIsDeletingEmployeeSkill] = useState(false)
  const [isCreatingMultiAllocSkill, setIsCreatingMultiAllocSkill] = useState(false)
  const [isCreatingMultiAllocCertificate, setIsCreatingMultiAllocCertificate] = useState(false)
  const [isCreatingCertificate, setIsCreatingCertificate] = useState(false)
  const [isUpdatingCertificate, setIsUpdatingCertificate] = useState(false)
  const [isUpdatingCertificateSelection, setIsUpdatingCertificateSelection] = useState({})
  
  
  // Form states
  const [skillForm, setSkillForm] = useState({
    skill_name: '',
    skill_category: 'Hard Skill',
    parent_skill: '',
    custom_parent_skill: ''
  })
  const [employeeSkillForm, setEmployeeSkillForm] = useState({
    emp_id: '',
    skill_id: '',
    proficiency_level: 'Beginner',
    certified: false,
    certification_name: '',
    last_assessed: '',
    selected_certification: '',
    custom_certification_name: '',
    start_date: '',
    expiry_date: ''
  })
  
  // Multi-allocation form state
  const [multiAllocSkillForm, setMultiAllocSkillForm] = useState({
    emp_ids: [],
    skill_id: '',
    proficiency_level: 'Beginner',
    certified: false,
    certification_name: '',
    last_assessed: '',
    selected_certification: '',
    custom_certification_name: '',
    start_date: '',
    expiry_date: ''
  })
  
  // Multi-allocation certificate form state
  const [multiAllocCertificateForm, setMultiAllocCertificateForm] = useState({
    emp_ids: [],
    certificate_id: '',
    status: 'Not Started',
    start_date: '',
    expiry_date: ''
  })
  
  // Multi-select employee dropdown state
  const [showEmployeeDropdown, setShowEmployeeDropdown] = useState(false)
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('')
  
  // Skill dropdown state
  const [showSkillDropdown, setShowSkillDropdown] = useState(false)
  const [multiAllocSkillSearchTerm, setMultiAllocSkillSearchTerm] = useState('')
  
  // Multi-allocate certificate dropdown states
  const [showMultiAllocEmployeeDropdown, setShowMultiAllocEmployeeDropdown] = useState(false)
  const [multiAllocEmployeeSearchTerm, setMultiAllocEmployeeSearchTerm] = useState('')
  const [showMultiAllocCertificateDropdown, setShowMultiAllocCertificateDropdown] = useState(false)
  const [multiAllocCertificateSearchTerm, setMultiAllocCertificateSearchTerm] = useState('')
  
  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showEmployeeDropdown && !event.target.closest('.employee-dropdown-container')) {
        setShowEmployeeDropdown(false)
      }
      if (showSkillDropdown && !event.target.closest('.skill-dropdown-container')) {
        setShowSkillDropdown(false)
      }
      if (showMultiAllocEmployeeDropdown && !event.target.closest('.multi-alloc-employee-dropdown-container')) {
        setShowMultiAllocEmployeeDropdown(false)
      }
      if (showMultiAllocCertificateDropdown && !event.target.closest('.multi-alloc-certificate-dropdown-container')) {
        setShowMultiAllocCertificateDropdown(false)
      }
    }
    
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showEmployeeDropdown, showSkillDropdown, showMultiAllocEmployeeDropdown, showMultiAllocCertificateDropdown])
  
  
  // Certificate management form state
  const [certificateManagementForm, setCertificateManagementForm] = useState({
    certificate_name: '',
    certificate_category: 'Web Development',
    difficulty_level: 'Easy',
    issued_by: '',
    custom_parent_category: ''
  })
  
  // Certificates state - loaded from API
  const [certificates, setCertificates] = useState([])
  
  // Dynamic parent categories state
  const [parentSkillCategories, setParentSkillCategories] = useState([])
  const [parentCertificateCategories, setParentCertificateCategories] = useState([])
  
  // Employee certificates state for matrix
  const [employeeCertificates, setEmployeeCertificates] = useState({})
  const [employeeCertificateAssignments, setEmployeeCertificateAssignments] = useState([])
  
  // Certificate status management states
  const [showCertificateStatusModal, setShowCertificateStatusModal] = useState(false)
  const [editingCertificateStatus, setEditingCertificateStatus] = useState(null)
  const [selectedCertificate, setSelectedCertificate] = useState(null)
  const [isUpdatingCertificateStatus, setIsUpdatingCertificateStatus] = useState(false)
  const [isCreatingCertificateStatus, setIsCreatingCertificateStatus] = useState(false)
  const [isDeletingCertificateStatus, setIsDeletingCertificateStatus] = useState(false)
  
  // Certificate status form state
  const [certificateStatusForm, setCertificateStatusForm] = useState({
    emp_id: '',
    certificate_id: '',
    status: 'Not Started',
    start_date: '',
    expiry_date: ''
  })
  

  // Fetch parent categories dynamically
  const fetchParentCategories = async () => {
    try {
      // Fetch skill parent categories
      const skillCategoriesResponse = await apiClient.get('/api/skills/parent-categories')
      setParentSkillCategories(skillCategoriesResponse.data.parent_categories || [])
      
      // Fetch certificate parent categories
      const certificateCategoriesResponse = await apiClient.get('/api/certificates/parent-categories')
      setParentCertificateCategories(certificateCategoriesResponse.data.parent_categories || [])
    } catch (err) {
      console.error('Error fetching parent categories:', err)
    }
  }

  // Refresh parent categories after deletion to handle auto-cleanup
  const refreshParentCategories = async () => {
    await fetchParentCategories()
  }

  useEffect(() => {
    if (user) {
      fetchData()
      fetchParentCategories()
    }
  }, [user])



  const fetchData = async (retryCount = 0) => {
    setLoading(true)
    setError(null)
    try {
      console.log(`Starting data fetch... (attempt ${retryCount + 1})`)
      
      // Fetch all data in parallel with individual error handling
      const [employeesResponse, skillsResponse, employeeSkillsResponse, certificatesResponse, employeeCertificatesResponse] = await Promise.allSettled([
        apiClient.get('/api/employees'),
        apiClient.get('/api/skills'),
        apiClient.get('/api/employee-skills'),
        apiClient.get('/api/certificates/management'),
        apiClient.get('/api/certificates/employee-certificates')
      ])
      
      // Handle employees response
      if (employeesResponse.status === 'fulfilled') {
        console.log('Fetched employees:', employeesResponse.value.data.employees?.length || 0, 'employees')
        setEmployees(employeesResponse.value.data.employees || [])
      } else {
        console.error('Failed to fetch employees:', employeesResponse.reason)
        setError('Failed to load employees data')
      }
      
      // Handle skills response
      if (skillsResponse.status === 'fulfilled') {
        console.log('Fetched skills:', skillsResponse.value.data.skills?.length || 0, 'skills')
        setSkills(skillsResponse.value.data.skills || [])
      } else {
        console.error('Failed to fetch skills:', skillsResponse.reason)
        setError('Failed to load skills data')
      }
      
      // Handle employee skills response
      if (employeeSkillsResponse.status === 'fulfilled') {
        console.log('Fetched employee skills:', employeeSkillsResponse.value.data.employee_skills?.length || 0, 'employee skills')
        setEmployeeSkills(employeeSkillsResponse.value.data.employee_skills || [])
      } else {
        console.error('Failed to fetch employee skills:', employeeSkillsResponse.reason)
        setError('Failed to load employee skills data')
      }
      
      // Handle certificates response
      if (certificatesResponse.status === 'fulfilled') {
        console.log('Fetched certificates:', certificatesResponse.value.data.certificates?.length || 0, 'certificates')
        setCertificates(certificatesResponse.value.data.certificates || [])
      } else {
        console.error('Failed to fetch certificates:', certificatesResponse.reason)
        setError('Failed to load certificates data')
      }
      
      // Handle employee certificates response
      if (employeeCertificatesResponse.status === 'fulfilled') {
        console.log('Fetched employee certificates:', employeeCertificatesResponse.value.data.employee_certificates?.length || 0, 'assignments')
        const assignments = employeeCertificatesResponse.value.data.employee_certificates || []
        console.log('Employee certificate assignments data:', assignments)
        setEmployeeCertificateAssignments(assignments)
        
        // Convert assignments to the format expected by the matrix (for backward compatibility)
        const certificateMap = {}
        assignments.forEach(assignment => {
          if (!certificateMap[assignment.emp_id]) {
            certificateMap[assignment.emp_id] = {}
          }
          certificateMap[assignment.emp_id][assignment.certificate_id] = true
        })
        setEmployeeCertificates(certificateMap)
      } else {
        console.error('Failed to fetch employee certificates:', employeeCertificatesResponse.reason)
        setError('Failed to load employee certificates data')
      }
      
      console.log('Data fetch completed')
      
    } catch (err) {
      console.error('Error fetching data:', err)
      
      // Retry logic for timeout errors
      if (retryCount < 2 && (err.code === 'ECONNABORTED' || err.message?.includes('timeout'))) {
        console.log(`Retrying data fetch in 2 seconds... (attempt ${retryCount + 1})`)
        setTimeout(() => {
          fetchData(retryCount + 1)
        }, 2000)
        return
      }
      
      setError('Failed to load skills data: ' + (err.message || 'Unknown error'))
    } finally {
      setLoading(false)
    }
  }

  // Skill management functions
  const handleCreateSkill = async (e) => {
    e.preventDefault()
    if (isCreatingSkill) return // Prevent multiple submissions
    
    try {
      setIsCreatingSkill(true)
      
      // Check for duplicate skill name
      const existingSkill = skills.find(skill => 
        skill.skill_name.toLowerCase() === skillForm.skill_name.toLowerCase()
      )
      
      if (existingSkill) {
        alert(`Skill "${skillForm.skill_name}" already exists!`)
        return
      }
      
      // Determine parent skill - use custom if provided, otherwise use selected or default to "Others"
      const parentSkill = skillForm.parent_skill === 'Others' && skillForm.custom_parent_skill.trim() 
        ? skillForm.custom_parent_skill.trim() 
        : skillForm.parent_skill || 'Others'
      
      const skillData = {
        ...skillForm,
        parent_skill: parentSkill
      }
      
      const response = await apiClient.post('/api/skills', skillData)
      setSkills([...skills, response.data.skill])
      setSkillForm({ skill_name: '', skill_category: 'Hard Skill', parent_skill: '', custom_parent_skill: '' })
      setShowSkillModal(false)
      // Refresh parent categories to show new parent category if created
      await refreshParentCategories()
    } catch (err) {
      console.error('Error creating skill:', err)
      const errorMessage = err.response?.data?.error || err.message || 'Failed to create skill'
      setError(errorMessage)
    } finally {
      setIsCreatingSkill(false)
    }
  }

  const handleUpdateSkill = async (e) => {
    e.preventDefault()
    if (isUpdatingSkill) return // Prevent multiple submissions
    
    try {
      setIsUpdatingSkill(true)
      
      // Check for duplicate skill name (excluding current skill)
      const existingSkill = skills.find(skill => 
        skill.skill_name.toLowerCase() === skillForm.skill_name.toLowerCase() &&
        skill.skill_id !== editingSkill.skill_id
      )
      
      if (existingSkill) {
        alert(`Skill "${skillForm.skill_name}" already exists!`)
        return
      }
      
      // Determine parent skill - use custom if provided, otherwise use selected or default to "Others"
      const parentSkill = skillForm.parent_skill === 'Others' && skillForm.custom_parent_skill.trim() 
        ? skillForm.custom_parent_skill.trim() 
        : skillForm.parent_skill || 'Others'
      
      const skillData = {
        ...skillForm,
        parent_skill: parentSkill
      }
      
      const response = await apiClient.put(`/api/skills/${editingSkill.skill_id}`, skillData)
      setSkills(skills.map(skill => 
        skill.skill_id === editingSkill.skill_id ? response.data.skill : skill
      ))
      setEditingSkill(null)
      setSkillForm({ skill_name: '', skill_category: 'Hard Skill', parent_skill: '', custom_parent_skill: '' })
      setShowSkillModal(false)
      // Refresh parent categories to show new parent category if created
      await refreshParentCategories()
    } catch (err) {
      console.error('Error updating skill:', err)
      const errorMessage = err.response?.data?.error || err.message || 'Failed to update skill'
      setError(errorMessage)
    } finally {
      setIsUpdatingSkill(false)
    }
  }

  const handleDeleteSkill = async (skillId) => {
    if (window.confirm('Are you sure you want to delete this skill?')) {
      try {
        await apiClient.delete(`/api/skills/${skillId}`)
        setSkills(skills.filter(skill => skill.skill_id !== skillId))
        setEmployeeSkills(employeeSkills.filter(es => es.skill_id !== skillId))
        // Refresh parent categories to handle auto-cleanup
        await refreshParentCategories()
      } catch (err) {
        console.error('Error deleting skill:', err)
        
        // Check if it's a skill allocation error
        if (err.response?.data?.code === 'SKILL_ALLOCATED_TO_EMPLOYEES') {
          const errorMessage = err.response.data.error
          const allocatedCount = err.response.data.allocated_count
          const skillName = err.response.data.skill_name
          
          // Show a user-friendly popup message
          alert(`Cannot delete skill "${skillName}" because it is allocated to ${allocatedCount} employee(s).\n\nPlease remove this skill from all employees first before deleting it.`)
        } else {
          // Generic error for other cases
          setError('Failed to delete skill')
        }
      }
    }
  }

  // Certificate management functions
  const handleCreateCertificate = async (e) => {
    e.preventDefault()
    if (isCreatingCertificate) return // Prevent multiple submissions
    
    console.log('Form submitted with data:', certificateManagementForm)
    
    try {
      setIsCreatingCertificate(true)
      
      // Check for duplicate certificate name
      const existingCertificate = certificates.find(cert => 
        cert.certificate_name.toLowerCase() === certificateManagementForm.certificate_name.toLowerCase()
      )
      
      if (existingCertificate) {
        alert(`Certificate "${certificateManagementForm.certificate_name}" already exists!`)
        return
      }
      
      // Determine certificate category - use custom if provided, otherwise use selected
      const certificateCategory = certificateManagementForm.certificate_category === 'Others' && certificateManagementForm.custom_parent_category.trim() 
        ? certificateManagementForm.custom_parent_category.trim() 
        : certificateManagementForm.certificate_category
      
      const certificateData = {
        ...certificateManagementForm,
        certificate_category: certificateCategory
      }
      
      // Remove empty date fields to avoid database errors
      if (!certificateData.issue_date || certificateData.issue_date.trim() === '') {
        delete certificateData.issue_date
      }
      if (!certificateData.expiry_date || certificateData.expiry_date.trim() === '') {
        delete certificateData.expiry_date
      }
      
      console.log('Sending certificate data:', certificateData)
      const response = await apiClient.post('/api/certificates/management', certificateData)
      setCertificates([...certificates, response.data.certificate])
      setCertificateManagementForm({
        certificate_name: '',
        certificate_category: 'Web Development',
        difficulty_level: 'Easy',
        issued_by: '',
        custom_parent_category: ''
      })
      setShowCertificateManagementModal(false)
      // Refresh parent categories to show new parent category if created
      await refreshParentCategories()
    } catch (err) {
      console.error('Error creating certificate:', err)
      const errorMessage = err.response?.data?.error || err.message || 'Failed to create certificate'
      setError(errorMessage)
    } finally {
      setIsCreatingCertificate(false)
    }
  }

  const handleUpdateCertificate = async (e) => {
    e.preventDefault()
    if (isUpdatingCertificate) return // Prevent multiple submissions
    
    try {
      setIsUpdatingCertificate(true)
      
      // Check for duplicate certificate name (excluding current certificate)
      const existingCertificate = certificates.find(cert => 
        cert.certificate_name.toLowerCase() === certificateManagementForm.certificate_name.toLowerCase() &&
        cert.certificate_id !== editingCertificate.certificate_id
      )
      
      if (existingCertificate) {
        alert(`Certificate "${certificateManagementForm.certificate_name}" already exists!`)
        return
      }
      
      // Determine certificate category - use custom if provided, otherwise use selected
      const certificateCategory = certificateManagementForm.certificate_category === 'Others' && certificateManagementForm.custom_parent_category.trim() 
        ? certificateManagementForm.custom_parent_category.trim() 
        : certificateManagementForm.certificate_category
      
      const certificateData = {
        ...certificateManagementForm,
        certificate_category: certificateCategory
      }
      
      // Remove empty date fields to avoid database errors
      if (!certificateData.issue_date || certificateData.issue_date.trim() === '') {
        delete certificateData.issue_date
      }
      if (!certificateData.expiry_date || certificateData.expiry_date.trim() === '') {
        delete certificateData.expiry_date
      }
      
      const response = await apiClient.put(`/api/certificates/management/${editingCertificate.certificate_id}`, certificateData)
      setCertificates(certificates.map(cert => 
        cert.certificate_id === editingCertificate.certificate_id ? response.data.certificate : cert
      ))
      setEditingCertificate(null)
      setCertificateManagementForm({
        certificate_name: '',
        certificate_category: 'Web Development',
        difficulty_level: 'Easy',
        issued_by: '',
        custom_parent_category: ''
      })
      setShowCertificateManagementModal(false)
      // Refresh parent categories to show new parent category if created
      await refreshParentCategories()
    } catch (err) {
      console.error('Error updating certificate:', err)
      const errorMessage = err.response?.data?.error || err.message || 'Failed to update certificate'
      setError(errorMessage)
    } finally {
      setIsUpdatingCertificate(false)
    }
  }

  const handleDeleteCertificateManagement = async (certificateId) => {
    if (window.confirm('Are you sure you want to delete this certificate?')) {
      try {
        await apiClient.delete(`/api/certificates/management/${certificateId}`)
        setCertificates(certificates.filter(cert => cert.certificate_id !== certificateId))
        // Refresh parent categories to handle auto-cleanup
        await refreshParentCategories()
      } catch (err) {
        console.error('Error deleting certificate:', err)
        
        // Check if it's a certificate assignment error
        if (err.response?.data?.code === 'CERTIFICATE_ASSIGNED_TO_EMPLOYEES') {
          const errorMessage = err.response.data.error
          const assignedCount = err.response.data.assigned_count
          const certificateName = err.response.data.certificate_name
          
          // Show a user-friendly popup message
          alert(`Cannot delete certificate "${certificateName}" because it is assigned to ${assignedCount} employee(s).\n\nPlease remove this certificate from all employees first before deleting it.`)
        } else {
          // Generic error for other cases
          setError('Failed to delete certificate')
        }
      }
    }
  }

  // Handle certificate cell click in matrix
  const handleCertificateCellClick = (employee, certificate) => {
    setSelectedEmployee(employee)
    setSelectedCertificate(certificate)
    setError(null) // Clear any previous errors
    
    // Find existing certificate status
    const existingStatus = employeeCertificateAssignments.find(assignment => 
      assignment.emp_id === employee.id && assignment.certificate_id === certificate.certificate_id
    )
    
    if (existingStatus) {
      setEditingCertificateStatus(existingStatus)
      setCertificateStatusForm({
        emp_id: existingStatus.emp_id,
        certificate_id: existingStatus.certificate_id,
        status: existingStatus.status || 'Not Started',
        start_date: existingStatus.start_date || '',
        expiry_date: existingStatus.expiry_date || ''
      })
    } else {
      setEditingCertificateStatus(null)
      setCertificateStatusForm({
        emp_id: employee.id,
        certificate_id: certificate.certificate_id,
        status: 'Not Started',
        start_date: '',
        expiry_date: ''
      })
    }
    
    setError(null) // Clear any previous errors
    setIsCreatingCertificateStatus(false)
    setIsUpdatingCertificateStatus(false)
    setIsDeletingCertificateStatus(false)
    setShowCertificateStatusModal(true)
  }

  // Handle certificate status creation/update
  const handleCertificateStatusSubmit = async (e) => {
    e.preventDefault()
    if (isCreatingCertificateStatus || isUpdatingCertificateStatus) return
    
    try {
      if (editingCertificateStatus) {
        setIsUpdatingCertificateStatus(true)
        
        const response = await apiClient.put(`/api/certificates/employee-certificates/${editingCertificateStatus.id}`, certificateStatusForm)
        
        // Update local state
        setEmployeeCertificateAssignments(prev => 
          prev.map(assignment => 
            assignment.id === editingCertificateStatus.id ? response.data.certificate_status : assignment
          )
        )
        
        setEditingCertificateStatus(null)
      } else {
        setIsCreatingCertificateStatus(true)
        
        const response = await apiClient.post('/api/certificates/employee-certificates', certificateStatusForm)
        
        // Add to local state
        setEmployeeCertificateAssignments(prev => [...prev, response.data.certificate_status])
      }
      
      setCertificateStatusForm({
        emp_id: '',
        certificate_id: '',
        status: 'Not Started',
        start_date: '',
        expiry_date: ''
      })
      setShowCertificateStatusModal(false)
    } catch (err) {
      console.error('Error updating certificate status:', err)
      const errorMessage = err.response?.data?.error || err.message || 'Failed to update certificate status'
      setError(errorMessage)
    } finally {
      setIsCreatingCertificateStatus(false)
      setIsUpdatingCertificateStatus(false)
    }
  }

  // Handle certificate status deletion
  const handleDeleteCertificateStatus = async () => {
    if (window.confirm('Are you sure you want to delete this certificate status?')) {
      try {
        setIsDeletingCertificateStatus(true)
        setError(null) // Clear any previous errors
        
        await apiClient.delete(`/api/certificates/employee-certificates/${editingCertificateStatus.id}`)
        
        // Remove from local state
        setEmployeeCertificateAssignments(prev => 
          prev.filter(assignment => assignment.id !== editingCertificateStatus.id)
        )
        
        setShowCertificateStatusModal(false)
        setEditingCertificateStatus(null)
      } catch (err) {
        console.error('Error deleting certificate status:', err)
        const errorMessage = err.response?.data?.error || err.message || 'Failed to delete certificate status'
        setError(errorMessage)
      } finally {
        setIsDeletingCertificateStatus(false)
      }
    }
  }

  // Get certificate status for display
  const getCertificateStatus = (employeeId, certificateId) => {
    return employeeCertificateAssignments.find(assignment => 
      assignment.emp_id === employeeId && assignment.certificate_id === certificateId
    )
  }

  // Employee skill management functions
  const handleCreateEmployeeSkill = async (e) => {
    e.preventDefault()
    if (isCreatingEmployeeSkill) return // Prevent multiple submissions
    
    try {
      setIsCreatingEmployeeSkill(true)
      setError(null) // Clear any previous errors
      
      // Validate required fields
      if (!employeeSkillForm.emp_id || !employeeSkillForm.skill_id) {
        setError('Please select both employee and skill')
        setIsCreatingEmployeeSkill(false)
        return
      }
      
      // Determine certification name based on selection
      const certificationName = employeeSkillForm.selected_certification === 'Others' 
        ? employeeSkillForm.custom_certification_name 
        : employeeSkillForm.selected_certification
      
      // Prepare data for API
      const skillData = {
        emp_id: parseInt(employeeSkillForm.emp_id),
        skill_id: parseInt(employeeSkillForm.skill_id),
        proficiency_level: employeeSkillForm.proficiency_level,
        certified: Boolean(employeeSkillForm.certified),
        certification_name: certificationName || null,
        last_assessed: employeeSkillForm.last_assessed || null,
        start_date: employeeSkillForm.start_date || null,
        expiry_date: employeeSkillForm.expiry_date || null
      }
      
      console.log('Sending employee skill data:', skillData)
      console.log('Available employees:', employees.map(e => ({id: e.id, name: `${e.first_name} ${e.last_name}`})))
      console.log('Available skills:', skills.map(s => ({id: s.skill_id, name: s.skill_name})))
      const response = await apiClient.post('/api/employee-skills', skillData)
      console.log('Employee skill created successfully:', response.data)
      
      // Add the new employee skill to the state
      setEmployeeSkills([...employeeSkills, response.data.employee_skill])
      
      setEmployeeSkillForm({
        emp_id: '',
        skill_id: '',
        proficiency_level: 'Beginner',
        certified: false,
        certification_name: '',
        last_assessed: '',
        selected_certification: '',
        custom_certification_name: '',
        start_date: '',
        expiry_date: ''
      })
      setShowEmployeeSkillModal(false)
    } catch (err) {
      console.error('Error creating employee skill:', err)
      console.error('Error response:', err.response?.data)
      const errorMessage = err.response?.data?.error || err.message || 'Failed to create employee skill'
      setError(errorMessage)
      
      // If it's a validation error, show available options
      if (err.response?.data?.available_employees) {
        console.log('Available employees:', err.response.data.available_employees)
      }
      if (err.response?.data?.available_skills) {
        console.log('Available skills:', err.response.data.available_skills)
      }
    } finally {
      setIsCreatingEmployeeSkill(false)
    }
  }

  const handleUpdateEmployeeSkill = async (e) => {
    e.preventDefault()
    if (isUpdatingEmployeeSkill) return // Prevent multiple submissions
    
    try {
      setIsUpdatingEmployeeSkill(true)
      setError(null) // Clear any previous errors
      
      // Validate required fields
      if (!employeeSkillForm.emp_id || !employeeSkillForm.skill_id) {
        setError('Please select both employee and skill')
        setIsUpdatingEmployeeSkill(false)
        return
      }
      
      // Determine certification name based on selection
      const certificationName = employeeSkillForm.selected_certification === 'Others' 
        ? employeeSkillForm.custom_certification_name 
        : employeeSkillForm.selected_certification
      
      // Prepare data for API
      const skillData = {
        emp_id: parseInt(employeeSkillForm.emp_id),
        skill_id: parseInt(employeeSkillForm.skill_id),
        proficiency_level: employeeSkillForm.proficiency_level,
        certified: Boolean(employeeSkillForm.certified),
        certification_name: certificationName || null,
        last_assessed: employeeSkillForm.last_assessed || null,
        start_date: employeeSkillForm.start_date || null,
        expiry_date: employeeSkillForm.expiry_date || null
      }
      
      const response = await apiClient.put(`/api/employee-skills/${editingEmployeeSkill.employee_skill_id}`, skillData)
      setEmployeeSkills(employeeSkills.map(es => 
        es.employee_skill_id === editingEmployeeSkill.employee_skill_id ? response.data.employee_skill : es
      ))
      
      setEditingEmployeeSkill(null)
      setEmployeeSkillForm({
        emp_id: '',
        skill_id: '',
        proficiency_level: 'Beginner',
        certified: false,
        certification_name: '',
        last_assessed: '',
        selected_certification: '',
        custom_certification_name: '',
        start_date: '',
        expiry_date: ''
      })
      setShowEmployeeSkillModal(false)
    } catch (err) {
      console.error('Error updating employee skill:', err)
      const errorMessage = err.response?.data?.error || err.message || 'Failed to update employee skill'
      setError(errorMessage)
    } finally {
      setIsUpdatingEmployeeSkill(false)
    }
  }

  const handleDeleteEmployeeSkill = async (employeeSkillId) => {
    if (window.confirm('Are you sure you want to delete this employee skill?')) {
      try {
        setIsDeletingEmployeeSkill(true)
        setError(null) // Clear any previous errors
        
        await apiClient.delete(`/api/employee-skills/${employeeSkillId}`)
        setEmployeeSkills(employeeSkills.filter(es => es.employee_skill_id !== employeeSkillId))
        
        // Close the modal after successful deletion
        setShowEmployeeSkillModal(false)
        setEditingEmployeeSkill(null)
      } catch (err) {
        console.error('Error deleting employee skill:', err)
        const errorMessage = err.response?.data?.error || err.message || 'Failed to delete employee skill'
        setError(errorMessage)
      } finally {
        setIsDeletingEmployeeSkill(false)
      }
    }
  }

  // Multi-allocation skill handler
  const handleCreateMultiAllocSkill = async (e) => {
    e.preventDefault()
    if (isCreatingMultiAllocSkill) return // Prevent multiple submissions
    
    try {
      setIsCreatingMultiAllocSkill(true)
      setError(null) // Clear any previous errors
      
      // Validate required fields
      if (!multiAllocSkillForm.emp_ids.length || !multiAllocSkillForm.skill_id) {
        setError('Please select at least one employee and a skill')
        setIsCreatingMultiAllocSkill(false)
        return
      }
      
      // Determine certification name based on selection
      const certificationName = multiAllocSkillForm.selected_certification === 'Others' 
        ? multiAllocSkillForm.custom_certification_name 
        : multiAllocSkillForm.selected_certification
      
      // Create employee skills for all selected employees
      const promises = multiAllocSkillForm.emp_ids.map(empId => {
        const skillData = {
          emp_id: parseInt(empId),
          skill_id: parseInt(multiAllocSkillForm.skill_id),
          proficiency_level: multiAllocSkillForm.proficiency_level,
          certified: Boolean(multiAllocSkillForm.certified),
          certification_name: certificationName || null,
          last_assessed: multiAllocSkillForm.last_assessed || null,
          start_date: multiAllocSkillForm.start_date || null,
          expiry_date: multiAllocSkillForm.expiry_date || null
        }
        
        return apiClient.post('/api/employee-skills', skillData)
      })
      
      console.log('Creating multi-allocation skills for employees:', multiAllocSkillForm.emp_ids)
      const responses = await Promise.all(promises)
      console.log('Multi-allocation skills created successfully:', responses.length, 'skills')
      
      // Add all new employee skills to the state
      const newEmployeeSkills = responses.map(response => response.data.employee_skill)
      setEmployeeSkills([...employeeSkills, ...newEmployeeSkills])
      
      // Reset form and close modal
      setMultiAllocSkillForm({
        emp_ids: [],
        skill_id: '',
        proficiency_level: 'Beginner',
        certified: false,
        certification_name: '',
        last_assessed: '',
        selected_certification: '',
        custom_certification_name: '',
        start_date: '',
        expiry_date: ''
      })
      setShowMultiAllocSkillModal(false)
    } catch (err) {
      console.error('Error creating multi-allocation skills:', err)
      console.error('Error response:', err.response?.data)
      const errorMessage = err.response?.data?.error || err.message || 'Failed to create multi-allocation skills'
      setError(errorMessage)
    } finally {
      setIsCreatingMultiAllocSkill(false)
    }
  }

  // Get employee skill for a specific employee and skill
  const getEmployeeSkill = (employeeId, skillId) => {
    return employeeSkills.find(es => es.emp_id === employeeId && es.skill_id === skillId)
  }

  // Multi-select employee helper functions
  const filteredEmployeesForMultiSelect = employees.filter(emp => {
    const fullName = `${emp.first_name} ${emp.last_name}`.toLowerCase()
    const designation = emp.designation.toLowerCase()
    const searchTerm = employeeSearchTerm.toLowerCase()
    return fullName.includes(searchTerm) || designation.includes(searchTerm)
  })

  const handleEmployeeToggle = (empId) => {
    setMultiAllocSkillForm(prev => ({
      ...prev,
      emp_ids: prev.emp_ids.includes(empId)
        ? prev.emp_ids.filter(id => id !== empId)
        : [...prev.emp_ids, empId]
    }))
  }

  const handleSelectAllEmployees = () => {
    const allFilteredIds = filteredEmployeesForMultiSelect.map(emp => emp.id)
    setMultiAllocSkillForm(prev => ({
      ...prev,
      emp_ids: allFilteredIds
    }))
  }

  const handleDeselectAllEmployees = () => {
    setMultiAllocSkillForm(prev => ({
      ...prev,
      emp_ids: []
    }))
  }

  const removeSelectedEmployee = (empId) => {
    setMultiAllocSkillForm(prev => ({
      ...prev,
      emp_ids: prev.emp_ids.filter(id => id !== empId)
    }))
  }

  const getSelectedEmployeeNames = () => {
    return multiAllocSkillForm.emp_ids.map(empId => {
      const emp = employees.find(e => e.id === empId)
      return emp ? `${emp.first_name} ${emp.last_name}` : ''
    }).filter(name => name)
  }

  // Skill dropdown helper functions
  const filteredSkillsForMultiSelect = skills.filter(skill => {
    const skillName = skill.skill_name.toLowerCase()
    const searchTerm = multiAllocSkillSearchTerm.toLowerCase()
    return skillName.includes(searchTerm)
  })

  const handleSkillSelect = (skillId) => {
    const selectedSkill = skills.find(s => s.skill_id === skillId)
    setMultiAllocSkillForm(prev => ({
      ...prev,
      skill_id: skillId,
      // Auto-populate certification name with selected skill when certified
      certification_name: prev.certified ? selectedSkill.skill_name : prev.certification_name,
      selected_certification: prev.certified ? selectedSkill.skill_name : prev.selected_certification
    }))
    setShowSkillDropdown(false)
    setMultiAllocSkillSearchTerm('')
  }

  const getSelectedSkillName = () => {
    const skill = skills.find(s => s.skill_id === multiAllocSkillForm.skill_id)
    return skill ? `${skill.skill_name} (${skill.skill_category})` : ''
  }

  // Multi-allocate certificate helper functions
  const filteredEmployeesForMultiAllocCert = employees.filter(emp => {
    const fullName = `${emp.first_name} ${emp.last_name}`.toLowerCase()
    const designation = emp.designation.toLowerCase()
    const searchTerm = multiAllocEmployeeSearchTerm.toLowerCase()
    return fullName.includes(searchTerm) || designation.includes(searchTerm)
  })

  const filteredCertificatesForMultiAlloc = certificates.filter(cert => {
    const certName = cert.certificate_name.toLowerCase()
    const searchTerm = multiAllocCertificateSearchTerm.toLowerCase()
    return certName.includes(searchTerm)
  })

  const handleMultiAllocEmployeeToggle = (empId) => {
    setMultiAllocCertificateForm(prev => ({
      ...prev,
      emp_ids: prev.emp_ids.includes(empId)
        ? prev.emp_ids.filter(id => id !== empId)
        : [...prev.emp_ids, empId]
    }))
  }

  const handleMultiAllocCertificateSelect = (certificateId) => {
    setMultiAllocCertificateForm(prev => ({
      ...prev,
      certificate_id: certificateId
    }))
    setShowMultiAllocCertificateDropdown(false)
    setMultiAllocCertificateSearchTerm('')
  }

  const getSelectedMultiAllocEmployeeNames = () => {
    return multiAllocCertificateForm.emp_ids.map(empId => {
      const emp = employees.find(e => e.id === empId)
      return emp ? `${emp.first_name} ${emp.last_name}` : ''
    }).filter(name => name)
  }

  const getSelectedMultiAllocCertificateName = () => {
    const certificate = certificates.find(c => c.certificate_id === multiAllocCertificateForm.certificate_id)
    return certificate ? certificate.certificate_name : ''
  }

  const removeSelectedMultiAllocEmployee = (empId) => {
    setMultiAllocCertificateForm(prev => ({
      ...prev,
      emp_ids: prev.emp_ids.filter(id => id !== empId)
    }))
  }

  // Multi-allocation certificate handler
  const handleCreateMultiAllocCertificate = async (e) => {
    e.preventDefault()
    if (isCreatingMultiAllocCertificate) return // Prevent multiple submissions
    
    try {
      setIsCreatingMultiAllocCertificate(true)
      setError(null) // Clear any previous errors
      
      // Validate required fields
      if (!multiAllocCertificateForm.emp_ids.length || !multiAllocCertificateForm.certificate_id) {
        setError('Please select at least one employee and a certificate')
        setIsCreatingMultiAllocCertificate(false)
        return
      }
      
      // Create certificate statuses for all selected employees
      const promises = multiAllocCertificateForm.emp_ids.map(empId => {
        const certificateData = {
          emp_id: parseInt(empId),
          certificate_id: parseInt(multiAllocCertificateForm.certificate_id),
          status: multiAllocCertificateForm.status,
          start_date: multiAllocCertificateForm.start_date || null,
          expiry_date: multiAllocCertificateForm.expiry_date || null
        }
        
        return apiClient.post('/api/certificates/employee-certificates', certificateData)
      })
      
      console.log('Creating multi-allocation certificates for employees:', multiAllocCertificateForm.emp_ids)
      const responses = await Promise.all(promises)
      console.log('Multi-allocation certificates created successfully:', responses.length, 'certificates')
      
      // Add all new certificate statuses to the state
      const newCertificateStatuses = responses.map(response => response.data.certificate_status)
      setEmployeeCertificateAssignments([...employeeCertificateAssignments, ...newCertificateStatuses])
      
      // Reset form and close modal
      setMultiAllocCertificateForm({
        emp_ids: [],
        certificate_id: '',
        status: 'Not Started',
        start_date: '',
        expiry_date: ''
      })
      setShowMultiAllocCertificateModal(false)
    } catch (err) {
      console.error('Error creating multi-allocation certificates:', err)
      console.error('Error response:', err.response?.data)
      const errorMessage = err.response?.data?.error || err.message || 'Failed to create multi-allocation certificates'
      setError(errorMessage)
    } finally {
      setIsCreatingMultiAllocCertificate(false)
    }
  }

  // Handle accordion toggle for skill categories
  const toggleAccordion = (category) => {
    setAccordionState(prev => ({
      ...prev,
      [category]: !prev[category]
    }))
  }







  // Handle cell click in the matrix
  const handleCellClick = (employee, skill) => {
    setSelectedEmployee(employee)
    setSelectedSkill(skill)
    setError(null) // Clear any previous errors
    setIsMatrixCellClick(true) // Mark that this modal was opened from matrix cell click
    
    const existingEmployeeSkill = getEmployeeSkill(employee.id, skill.skill_id)
    
    if (existingEmployeeSkill) {
      setEditingEmployeeSkill(existingEmployeeSkill)
      setEmployeeSkillForm({
        emp_id: existingEmployeeSkill.emp_id,
        skill_id: existingEmployeeSkill.skill_id,
        proficiency_level: existingEmployeeSkill.proficiency_level,
        certified: existingEmployeeSkill.certified,
        certification_name: existingEmployeeSkill.certification_name || '',
        last_assessed: existingEmployeeSkill.last_assessed || '',
        selected_certification: existingEmployeeSkill.certification_name || '',
        custom_certification_name: '',
        start_date: existingEmployeeSkill.start_date || '',
        expiry_date: existingEmployeeSkill.expiry_date || ''
      })
    } else {
      setEditingEmployeeSkill(null)
      setEmployeeSkillForm({
        emp_id: employee.id,
        skill_id: skill.skill_id,
        proficiency_level: 'Beginner',
        certified: false,
        certification_name: '',
        last_assessed: '',
        selected_certification: '',
        custom_certification_name: '',
        start_date: '',
        expiry_date: ''
      })
    }
    setError(null) // Clear any previous errors
    setIsCreatingEmployeeSkill(false)
    setIsUpdatingEmployeeSkill(false)
    setIsDeletingEmployeeSkill(false)
    setShowEmployeeSkillModal(true)
  }



  const clearAllFilters = () => {
    setDepartmentFilter('All Departments')
    setCategoryFilter('All Categories')
    setSkillLevelFilter('All Categories')
    setCertificateFilter('All Skills')
    setSkillsFilter('All Skills')
    setCertificatesFilter('All Certificates')
    setCertificateStatusFilter('All Statuses')
    setColumnFilter('All Columns')
    setSkillsParentCategoryFilter('All Categories')
    setCertificateParentCategoryFilter('All Categories')
    setSearchTerm('')
    setShowFilters(false)
  }

  // Filter employees based on search, department, certificate, and skill level
  const filteredEmployees = employees.filter(employee => {
    const fullName = `${employee.first_name} ${employee.last_name}`.toLowerCase()
    const matchesSearch = fullName.includes(searchTerm.toLowerCase()) ||
                         employee.designation.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesDepartment = departmentFilter === 'All Departments' || 
                             employee.department === departmentFilter
    
    // Filter by selected skill - show employees who have the selected skill
    let matchesSelectedSkill = true
    if (skillsFilter !== 'All Skills') {
      const skill = skills.find(s => s.skill_name === skillsFilter)
      matchesSelectedSkill = skill && employeeSkills.some(es => 
        es.emp_id === employee.id && es.skill_id === skill.skill_id
      )
    }
    
    // Filter by selected certificate - show employees who have the selected certificate with any status
    let matchesSelectedCertificate = true
    if (certificatesFilter !== 'All Certificates') {
      // Find the certificate by name
      const selectedCertificate = certificates.find(cert => cert.certificate_name === certificatesFilter)
      
      if (selectedCertificate) {
        // Check if employee has this certificate assigned with any status (Not Started, In-Progress, or Completed)
        const certificateStatus = employeeCertificateAssignments.find(assignment => 
          assignment.emp_id === employee.id && assignment.certificate_id === selectedCertificate.certificate_id
        )
        matchesSelectedCertificate = !!certificateStatus
        
        // Debug logging
        if (certificateStatus) {
          console.log(`Employee ${employee.id} has certificate ${selectedCertificate.certificate_name} with status:`, certificateStatus.status)
        }
      } else {
        // If certificate not found, don't show any employees
        matchesSelectedCertificate = false
      }
    }
    
    // Filter by certificate status - show employees who have certificates with the selected status
    let matchesCertificateStatus = true
    if (certificateStatusFilter !== 'All Statuses') {
      // Check if employee has any certificate with the selected status
      const hasCertificateWithStatus = employeeCertificateAssignments.some(assignment => 
        assignment.emp_id === employee.id && assignment.status === certificateStatusFilter
      )
      matchesCertificateStatus = hasCertificateWithStatus
    }
    
    // Filter by certificate if selected (legacy single select)
    let matchesCertificate = true
    if (certificateFilter !== 'All Skills') {
      // Check if employee has the skill certificate
      const employeeHasSkillCertificate = employeeSkills.some(es => {
        const skill = skills.find(s => s.skill_id === es.skill_id)
        return es.emp_id === employee.id && 
               skill && skill.skill_name === certificateFilter && 
               es.certified === true
      })
      
      // Check if employee has uploaded certificate for this skill
      const employeeHasUploadedCertificate = certificates.some(cert => 
        cert.emp_id === employee.id && 
        cert.certificate_name === certificateFilter
      )
      
      matchesCertificate = employeeHasSkillCertificate || employeeHasUploadedCertificate
    }
    
    // Filter by skill level if selected - show employees who have skills at the selected level
    let matchesSkillLevel = true
    if (skillLevelFilter !== 'All Categories') {
      const employeeHasSkillAtLevel = employeeSkills.some(es => 
        es.emp_id === employee.id && es.proficiency_level === skillLevelFilter
      )
      matchesSkillLevel = employeeHasSkillAtLevel
    }
    
    // Filter by skills parent category - show employees who have skills under the selected parent category
    let matchesSkillsParentCategory = true
    if (skillsParentCategoryFilter !== 'All Categories') {
      const employeeHasSkillInParentCategory = employeeSkills.some(es => {
        const skill = skills.find(s => s.skill_id === es.skill_id)
        if (!skill) return false
        
        // Handle "Others" category - skills without parent_skill or with empty parent_skill
        if (skillsParentCategoryFilter === 'Others') {
          return es.emp_id === employee.id && (!skill.parent_skill || skill.parent_skill.trim() === '')
        }
        
        return es.emp_id === employee.id && skill.parent_skill === skillsParentCategoryFilter
      })
      matchesSkillsParentCategory = employeeHasSkillInParentCategory
    }
    
    // Filter by certificate parent category - show employees who have certificates under the selected parent category
    let matchesCertificateParentCategory = true
    if (certificateParentCategoryFilter !== 'All Categories') {
      const employeeHasCertificateInParentCategory = employeeCertificateAssignments.some(assignment => {
        const certificate = certificates.find(cert => cert.certificate_id === assignment.certificate_id)
        if (!certificate) return false
        
        // Handle "Others" category - certificates without certificate_category or with empty certificate_category
        if (certificateParentCategoryFilter === 'Others') {
          return assignment.emp_id === employee.id && (!certificate.certificate_category || certificate.certificate_category.trim() === '')
        }
        
        return assignment.emp_id === employee.id && certificate.certificate_category === certificateParentCategoryFilter
      })
      matchesCertificateParentCategory = employeeHasCertificateInParentCategory
    }
    
    return matchesSearch && matchesDepartment && matchesCertificate && matchesSkillLevel && matchesSelectedSkill && matchesSelectedCertificate && matchesCertificateStatus && matchesSkillsParentCategory && matchesCertificateParentCategory
  })

  // Filter skills based on category and skill level
  const filteredSkills = skills.filter(skill => {
    const matchesCategory = categoryFilter === 'All Categories' || skill.skill_category === categoryFilter
    
    // If skill level filter is active, only show skills that have employees at that level
    let matchesSkillLevel = true
    if (skillLevelFilter !== 'All Categories') {
      const skillHasLevel = employeeSkills.some(es => 
        es.skill_id === skill.skill_id && es.proficiency_level === skillLevelFilter
      )
      matchesSkillLevel = skillHasLevel
    }
    
    return matchesCategory && matchesSkillLevel
  })
  
  // Filter skills for Skills Management tab
  const getFilteredSkillsForManagement = () => {
    let filtered = skills
    
    // Filter by search term
    if (skillSearchTerm.trim()) {
      filtered = filtered.filter(skill =>
        skill.skill_name.toLowerCase().includes(skillSearchTerm.toLowerCase())
      )
    }
    
    // Filter by parent skill category
    if (parentSkillFilter !== 'All Categories') {
      filtered = filtered.filter(skill => {
        // Handle "Others" category - skills without parent_skill or with empty parent_skill
        if (parentSkillFilter === 'Others') {
          return !skill.parent_skill || skill.parent_skill.trim() === ''
        }
        
        // Check if the skill has a parent_skill field that matches
        return skill.parent_skill === parentSkillFilter
      })
    }
    
    return filtered
  }
  
  const filteredSkillsForManagement = getFilteredSkillsForManagement()
  
  // Filter certificates for Certificate Management tab
  const getFilteredCertificatesForManagement = () => {
    let filtered = certificates
    
    // Filter by search term
    if (certificateSearchTerm.trim()) {
      filtered = filtered.filter(cert =>
        cert.certificate_name.toLowerCase().includes(certificateSearchTerm.toLowerCase()) ||
        (cert.issued_by && cert.issued_by.toLowerCase().includes(certificateSearchTerm.toLowerCase())) ||
        (cert.description && cert.description.toLowerCase().includes(certificateSearchTerm.toLowerCase()))
      )
    }
    
    // Filter by category
    if (certificateCategoryFilter !== 'All Categories') {
      filtered = filtered.filter(cert => cert.certificate_category === certificateCategoryFilter)
    }
    
    // Filter by difficulty
    if (certificateDifficultyFilter !== 'All Difficulties') {
      filtered = filtered.filter(cert => cert.difficulty_level === certificateDifficultyFilter)
    }
    
    return filtered
  }
  
  const filteredCertificatesForManagement = getFilteredCertificatesForManagement()

  // Get unique departments for filter dropdown
  const departments = ['All Departments', ...new Set(employees.map(emp => emp.department))]

  // Calculate summary statistics
  const totalEmployees = employees.length
  const totalSkills = skills.length
  const hardSkillsCount = skills.filter(s => s.skill_category === 'Hard Skill').length
  const softSkillsCount = skills.filter(s => s.skill_category === 'Soft Skill').length
  
  // Calculate skill coverage statistics
  const totalPossibleSkills = totalEmployees * totalSkills
  const assignedSkills = employeeSkills.length
  const skillsCoverage = totalPossibleSkills > 0 ? Math.round((assignedSkills / totalPossibleSkills) * 100) : 0
  
  // Count experts by skill
  const javaExperts = employeeSkills.filter(es => {
    const skill = skills.find(s => s.skill_id === es.skill_id)
    return skill && skill.skill_name === 'Java' && es.proficiency_level === 'Expert'
  }).length
  
  const teamLeads = employeeSkills.filter(es => {
    const skill = skills.find(s => s.skill_id === es.skill_id)
    return skill && skill.skill_name === 'Team Lead' && es.proficiency_level === 'Expert'
  }).length
  
  // Count valid certifications
  const validCerts = employeeSkills.filter(es => 
    es.certified && (!es.expiry_date || new Date(es.expiry_date) > new Date())
  ).length
  
  // Count skills gaps (employees with no skills in a category)
  const skillsGaps = 0 // This would need more complex logic to calculate actual gaps

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="w-[97%] mx-auto px-6 py-8">
          <LoadingSpinner message="Loading skills data..." fullScreen={false} />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Header />
        <div className="w-[97%] mx-auto px-6 py-8">
          <div className="card p-6 bg-red-50 border-red-200">
            <p className="text-red-800 font-medium">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      
      <div className="w-[97%] mx-auto px-6 py-8">
        {/* Page Header */}
        <div className="mb-8 animate-fade-in">
          <h1 className="page-title">Skills & Certifications Matrix</h1>
          <p className="page-subtitle">Manage and track employee skills across the organization</p>
        </div>

        {/* Tab Navigation */}
        <div className="mb-6 animate-fade-in">
          <div className="border-b border-slate-200">
            <nav className="-mb-px flex space-x-8">
              <button
                onClick={() => setActiveTab('skills-management')}
                className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors duration-200 ${
                  activeTab === 'skills-management'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                  Skills Management
                </div>
              </button>
              <button
                onClick={() => setActiveTab('certificate-management')}
                className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors duration-200 ${
                  activeTab === 'certificate-management'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                  Certificate Management
                </div>
              </button>
              <button
                onClick={() => setActiveTab('skills-matrix')}
                className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors duration-200 ${
                  activeTab === 'skills-matrix'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                  </svg>
                  Skills & Certificates Matrix
                </div>
              </button>
            </nav>
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'skills-management' && (
          <div className="animate-fade-in">
            {/* Skills Management Section */}
            <div className="card p-6 mb-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-slate-900">Skills Management</h3>
                {hasPermission('skill-add') && (
                  <button
                    onClick={() => {
                      setEditingSkill(null)
                      setSkillForm({ skill_name: '', skill_category: 'Hard Skill', parent_skill: '', custom_parent_skill: '' })
                      setIsCreatingSkill(false)
                      setIsUpdatingSkill(false)
                      setShowSkillModal(true)
                    }}
                    className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-all duration-200 flex items-center gap-2"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                    </svg>
                    Add Skill
                  </button>
                )}
              </div>
              
              {/* Search and Filter Controls */}
              <div className="mb-6 space-y-4">
                <div className="flex flex-row gap-4">
                  {/* Search Box */}
                  <div className="flex-1">
                    <input
                      type="text"
                      placeholder="Search skills..."
                      value={skillSearchTerm}
                      onChange={(e) => setSkillSearchTerm(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                    />
                  </div>
                  
                  {/* Filters and View Toggle */}
                  <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center">
                    {/* Parent Skill Filter */}
                    <div className="flex-1 sm:w-64">
                      <select
                        value={parentSkillFilter}
                        onChange={(e) => setParentSkillFilter(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                      >
                        <option value="All Categories">All Categories</option>
                        {parentSkillCategories.map(category => (
                          <option key={category} value={category}>{category}</option>
                        ))}
                        <option value="Others">Others</option>
                      </select>
                    </div>
                    
                    {/* View Toggle Buttons */}
                    <div className="flex items-center gap-2 self-center sm:self-auto">
                      <button
                        onClick={() => setViewMode('grid')}
                        className={`p-2 rounded-lg transition-all duration-200 ${
                          viewMode === 'grid'
                            ? 'bg-blue-600 text-white shadow-md'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                        title="Grid View"
                      >
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => setViewMode('list')}
                        className={`p-2 rounded-lg transition-all duration-200 ${
                          viewMode === 'list'
                            ? 'bg-blue-600 text-white shadow-md'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                        title="List View"
                      >
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              
              {filteredSkillsForManagement.length > 0 ? (
                viewMode === 'grid' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredSkillsForManagement.map(skill => (
                      <div key={skill.skill_id} className="border border-slate-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                        <div className="flex justify-between items-start mb-2">
                          <h4 className="font-semibold text-slate-900">{skill.skill_name}</h4>
                          <div className="flex gap-1">
                            {hasPermission('skill-edit') && (
                              <button
                              onClick={() => {
                                setEditingSkill(skill)
                            setSkillForm({
                              skill_name: skill.skill_name,
                              skill_category: skill.skill_category,
                              parent_skill: skill.parent_skill || '',
                              custom_parent_skill: ''
                            })
                                setIsCreatingSkill(false)
                                setIsUpdatingSkill(false)
                                setShowSkillModal(true)
                              }}
                                className="text-blue-600 hover:text-blue-800 text-sm"
                              >
                                Edit
                              </button>
                            )}
                            {hasPermission('skill-delete') && (
                              <button
                                onClick={() => handleDeleteSkill(skill.skill_id)}
                                className="text-red-600 hover:text-red-800 text-sm ml-2"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            skill.skill_category === 'Hard Skill' ? 'bg-blue-100 text-blue-800' :
                            skill.skill_category === 'Soft Skill' ? 'bg-green-100 text-green-800' :
                            'bg-purple-100 text-purple-800'
                          }`}>
                            {skill.skill_category}
                          </span>
                          <span className="text-sm text-slate-500">
                            {employeeSkills.filter(es => es.skill_id === skill.skill_id).length} employees
                          </span>
                        </div>
                        {skill.parent_skill && (
                          <div className="mt-2">
                            <span className="text-xs text-slate-500">Parent: {skill.parent_skill}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredSkillsForManagement.map(skill => (
                      <div key={skill.skill_id} className="border border-slate-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                        <div className="flex justify-between items-center">
                          <div className="flex-1">
                            <div className="flex items-center gap-4">
                              <h4 className="font-semibold text-slate-900 text-lg">{skill.skill_name}</h4>
                              <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                                skill.skill_category === 'Hard Skill' ? 'bg-blue-100 text-blue-800' :
                                skill.skill_category === 'Soft Skill' ? 'bg-green-100 text-green-800' :
                                'bg-purple-100 text-purple-800'
                              }`}>
                                {skill.skill_category}
                              </span>
                              <span className="text-sm text-slate-500">
                                {employeeSkills.filter(es => es.skill_id === skill.skill_id).length} employees
                              </span>
                              {skill.parent_skill && (
                                <span className="text-sm text-slate-600 bg-slate-100 px-2 py-1 rounded">
                                  {skill.parent_skill}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            {hasPermission('skill-edit') && (
                              <button
                                onClick={() => {
                                  setEditingSkill(skill)
                                  setSkillForm({
                                    skill_name: skill.skill_name,
                                    skill_category: skill.skill_category,
                                    parent_skill: skill.parent_skill || '',
                                    custom_parent_skill: ''
                                  })
                                  setIsCreatingSkill(false)
                                  setIsUpdatingSkill(false)
                                  setShowSkillModal(true)
                                }}
                                className="px-3 py-1 text-blue-600 hover:text-blue-800 text-sm border border-blue-200 rounded hover:bg-blue-50"
                              >
                                Edit
                              </button>
                            )}
                            {hasPermission('skill-delete') && (
                              <button
                                onClick={() => handleDeleteSkill(skill.skill_id)}
                                className="px-3 py-1 text-red-600 hover:text-red-800 text-sm border border-red-200 rounded hover:bg-red-50"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <svg className="w-12 h-12 mx-auto mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                  <p className="text-lg font-medium mb-2">No skills found</p>
                  <p className="text-sm">
                    {skillSearchTerm.trim() || parentSkillFilter !== 'All Categories' 
                      ? 'Try adjusting your search or filter criteria.' 
                      : 'No skills have been created yet.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'certificate-management' && (
          <div className="animate-fade-in">
            {/* Certificate Management Section */}
            <div className="card p-6 mb-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-slate-900">Certificate Management</h3>
                {hasPermission('certificate-add') && (
                  <button 
                    onClick={() => {
                      setEditingCertificate(null)
                      setCertificateManagementForm({
                        certificate_name: '',
                        certificate_category: 'Web Development',
                        difficulty_level: 'Easy',
                        issued_by: '',
                        certificate_number: '',
                        custom_parent_category: ''
                      })
                      setIsCreatingCertificate(false)
                      setIsUpdatingCertificate(false)
                      setShowCertificateManagementModal(true)
                    }}
                    className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-all duration-200 flex items-center gap-2"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                    </svg>
                    Add Certificate
                  </button>
                )}
              </div>
              
              {/* Search and Filter Controls */}
              <div className="mb-6 space-y-4">
                <div className="flex flex-row gap-4">
                  {/* Search Box */}
                  <div className="flex-1">
                    <input
                      type="text"
                      placeholder="Search certificates..."
                      value={certificateSearchTerm}
                      onChange={(e) => setCertificateSearchTerm(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                    />
                  </div>
                  
                  {/* Filters and View Toggle */}
                  <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center">
                    {/* Category Filter */}
                    <div className="flex-1 sm:w-64">
                      <select
                        value={certificateCategoryFilter}
                        onChange={(e) => setCertificateCategoryFilter(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                      >
                        <option value="All Categories">All Categories</option>
                        {parentCertificateCategories.map(category => (
                          <option key={category} value={category}>{category}</option>
                        ))}
                        <option value="Others">Others</option>
                      </select>
                    </div>
                    
                    {/* Difficulty Filter */}
                    <div className="flex-1 sm:w-48">
                      <select
                        value={certificateDifficultyFilter}
                        onChange={(e) => setCertificateDifficultyFilter(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                      >
                        <option value="All Difficulties">All Difficulties</option>
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Tough">Tough</option>
                      </select>
                    </div>
                    
                    {/* View Toggle Buttons */}
                    <div className="flex items-center gap-2 self-center sm:self-auto">
                      <button
                        onClick={() => setCertificateViewMode('grid')}
                        className={`p-2 rounded-lg transition-all duration-200 ${
                          certificateViewMode === 'grid'
                            ? 'bg-blue-600 text-white shadow-md'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                        title="Grid View"
                      >
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => setCertificateViewMode('list')}
                        className={`p-2 rounded-lg transition-all duration-200 ${
                          certificateViewMode === 'list'
                            ? 'bg-blue-600 text-white shadow-md'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                        title="List View"
                      >
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              
              {filteredCertificatesForManagement.length > 0 ? (
                certificateViewMode === 'grid' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredCertificatesForManagement.map(certificate => (
                      <div key={certificate.certificate_id} className="border border-slate-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                        <div className="flex justify-between items-start mb-2">
                          <h4 className="font-semibold text-slate-900">{certificate.certificate_name}</h4>
                          <div className="flex gap-1">
                            {hasPermission('certificate-edit') && (
                              <button
                                onClick={() => {
                                  setEditingCertificate(certificate)
                                  setCertificateManagementForm({
                                    certificate_name: certificate.certificate_name,
                                    certificate_category: certificate.certificate_category || 'Web Development',
                                    difficulty_level: certificate.difficulty_level || 'Easy',
                                    issued_by: certificate.issued_by || '',
                                    certificate_number: certificate.certificate_number || '',
                                    custom_parent_category: ''
                                  })
                                  setIsCreatingCertificate(false)
                                  setIsUpdatingCertificate(false)
                                  setShowCertificateManagementModal(true)
                                }}
                                className="text-blue-600 hover:text-blue-800 text-sm"
                              >
                                Edit
                              </button>
                            )}
                            {hasPermission('certificate-delete') && (
                              <button
                                onClick={() => handleDeleteCertificateManagement(certificate.certificate_id)}
                                className="text-red-600 hover:text-red-800 text-sm ml-2"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            certificate.certificate_category === 'Web Development' ? 'bg-blue-100 text-blue-800' :
                            certificate.certificate_category === 'Mobile Development' ? 'bg-green-100 text-green-800' :
                            certificate.certificate_category === 'Database Management' ? 'bg-purple-100 text-purple-800' :
                            certificate.certificate_category === 'Elastic' ? 'bg-yellow-100 text-yellow-800' :
                            certificate.certificate_category === 'Networking' ? 'bg-red-100 text-red-800' :
                            certificate.certificate_category === 'Security' ? 'bg-cyan-100 text-cyan-800' :
                            certificate.certificate_category === 'Cloud Technologies' ? 'bg-orange-100 text-orange-800' :
                            certificate.certificate_category === 'AI/ML' ? 'bg-pink-100 text-pink-800' :
                            certificate.certificate_category === 'Data Science' ? 'bg-indigo-100 text-indigo-800' :
                            certificate.certificate_category === 'Blockchain' ? 'bg-teal-100 text-teal-800' :
                            certificate.certificate_category === 'Cybersecurity' ? 'bg-rose-100 text-rose-800' :
                            certificate.certificate_category === 'Game Development' ? 'bg-violet-100 text-violet-800' :
                            certificate.certificate_category === 'Data Engineering' ? 'bg-emerald-100 text-emerald-800' :
                            certificate.certificate_category === 'Data Visualization' ? 'bg-amber-100 text-amber-800' :
                            'bg-gray-100 text-gray-800'
                          }`}>
                            {certificate.certificate_category}
                          </span>
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            certificate.difficulty_level === 'Easy' ? 'bg-green-100 text-green-800' :
                            certificate.difficulty_level === 'Medium' ? 'bg-yellow-100 text-yellow-800' :
                            certificate.difficulty_level === 'Tough' ? 'bg-red-100 text-red-800' :
                            'bg-gray-100 text-gray-800'
                          }`}>
                            {certificate.difficulty_level || 'Easy'}
                          </span>
                          <span className="text-sm text-slate-500">
                            {employeeCertificateAssignments.filter(assignment => assignment.certificate_id === certificate.certificate_id).length} employees
                          </span>
                        </div>
                        {certificate.description && (
                          <div className="mt-2">
                            <span className="text-xs text-slate-500">{certificate.description}</span>
                          </div>
                        )}
                        {certificate.expiry_date && (
                          <div className="mt-2">
                            <span className="text-xs text-slate-500">
                              Expires: {new Date(certificate.expiry_date).toLocaleDateString()}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredCertificatesForManagement.map(certificate => (
                      <div key={certificate.certificate_id} className="border border-slate-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                        <div className="flex justify-between items-center">
                          <div className="flex-1">
                            <div className="flex items-center gap-4">
                              <h6 className="font-semibold text-slate-900 text-lg">{certificate.certificate_name}</h6>
                              <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                                certificate.certificate_category === 'Web Development' ? 'bg-blue-100 text-blue-800' :
                                certificate.certificate_category === 'Mobile Development' ? 'bg-green-100 text-green-800' :
                                certificate.certificate_category === 'Database Management' ? 'bg-purple-100 text-purple-800' :
                                certificate.certificate_category === 'Elastic' ? 'bg-yellow-100 text-yellow-800' :
                                certificate.certificate_category === 'Networking' ? 'bg-red-100 text-red-800' :
                                certificate.certificate_category === 'Security' ? 'bg-cyan-100 text-cyan-800' :
                                certificate.certificate_category === 'Cloud Technologies' ? 'bg-orange-100 text-orange-800' :
                                certificate.certificate_category === 'AI/ML' ? 'bg-pink-100 text-pink-800' :
                                certificate.certificate_category === 'Data Science' ? 'bg-indigo-100 text-indigo-800' :
                                certificate.certificate_category === 'Blockchain' ? 'bg-teal-100 text-teal-800' :
                                certificate.certificate_category === 'Cybersecurity' ? 'bg-rose-100 text-rose-800' :
                                certificate.certificate_category === 'Game Development' ? 'bg-violet-100 text-violet-800' :
                                certificate.certificate_category === 'Data Engineering' ? 'bg-emerald-100 text-emerald-800' :
                                certificate.certificate_category === 'Data Visualization' ? 'bg-amber-100 text-amber-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {certificate.certificate_category}
                              </span>
                              <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                                certificate.difficulty_level === 'Easy' ? 'bg-green-100 text-green-800' :
                                certificate.difficulty_level === 'Medium' ? 'bg-yellow-100 text-yellow-800' :
                                certificate.difficulty_level === 'Tough' ? 'bg-red-100 text-red-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {certificate.difficulty_level || 'Easy'}
                              </span>
                              <span className="text-sm text-slate-500">
                                {employeeCertificateAssignments.filter(assignment => assignment.certificate_id === certificate.certificate_id).length} employees
                              </span>
                              {certificate.certificate_number && (
                                <span className="text-sm text-slate-600 bg-slate-100 px-2 py-1 rounded">
                                  #{certificate.certificate_number}
                                </span>
                              )}
                              {certificate.expiry_date && (
                                <span className="text-sm text-slate-600 bg-slate-100 px-2 py-1 rounded">
                                  Expires: {new Date(certificate.expiry_date).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                            {certificate.description && (
                              <div className="mt-2">
                                <span className="text-sm text-slate-600">{certificate.description}</span>
                              </div>
                            )}
                          </div>
                          <div className="flex gap-2">
                            {hasPermission('certificate-edit') && (
                              <button
                                onClick={() => {
                                  setEditingCertificate(certificate)
                                  setCertificateManagementForm({
                                    certificate_name: certificate.certificate_name,
                                    certificate_category: certificate.certificate_category || 'Web Development',
                                    difficulty_level: certificate.difficulty_level || 'Easy',
                                    issued_by: certificate.issued_by || '',
                                    certificate_number: certificate.certificate_number || '',
                                    custom_parent_category: ''
                                  })
                                  setIsCreatingCertificate(false)
                                  setIsUpdatingCertificate(false)
                                  setShowCertificateManagementModal(true)
                                }}
                                className="px-3 py-1 text-blue-600 hover:text-blue-800 text-sm border border-blue-200 rounded hover:bg-blue-50"
                              >
                                Edit
                              </button>
                            )}
                            {hasPermission('certificate-delete') && (
                              <button
                                onClick={() => handleDeleteCertificateManagement(certificate.certificate_id)}
                                className="px-3 py-1 text-red-600 hover:text-red-800 text-sm border border-red-200 rounded hover:bg-red-50"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <svg className="w-12 h-12 mx-auto mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                  <p className="text-lg font-medium mb-2">No certificates found</p>
                  <p className="text-sm">
                    {certificateSearchTerm.trim() || certificateCategoryFilter !== 'All Categories' 
                      ? 'Try adjusting your search or filter criteria.' 
                      : 'No certificates have been created yet.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'skills-matrix' && (
          <div className="animate-fade-in">
        {/* Header Bar */}
        <div className="card p-4 sm:p-6 mb-6">
          <div className="flex flex-col gap-4">
            {/* Search and Primary Controls */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              {/* Search Box */}
              <div className="flex-1">
                <input
                  type="text"
                  placeholder="Search employees, skills..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                />
              </div>

              {/* Filter Button */}
            <div className="flex justify-center">
              <button
                onClick={() => setShowFilters(!showFilters)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-all duration-200 flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.207A1 1 0 013 6.5V4z"/>
                </svg>
                Filters
                <svg 
                  className={`w-4 h-4 transition-transform duration-200 ${showFilters ? 'rotate-180' : ''}`} 
                  fill="none" 
                  stroke="currentColor" 
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                </svg>
              </button>
            </div>
            
            {/* Multi Alloc Skill Button */}
            <div className="flex justify-center">
              {hasPermission('skill-add') && (
                <button
                  onClick={() => {
                    setMultiAllocSkillForm({
                      emp_ids: [],
                      skill_id: '',
                      proficiency_level: 'Beginner',
                      certified: false,
                      certification_name: '',
                      last_assessed: '',
                      selected_certification: '',
                      custom_certification_name: '',
                      start_date: '',
                      expiry_date: ''
                    })
                    setEmployeeSearchTerm('')
                    setShowEmployeeDropdown(false)
                    setMultiAllocSkillSearchTerm('')
                    setShowSkillDropdown(false)
                    setIsCreatingMultiAllocSkill(false)
                    setShowMultiAllocSkillModal(true)
                  }}
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 transition-all duration-200 flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                  </svg>
                  Multi Alloc Skill
                </button>
              )}
            </div>
            
            {/* Multi Allocate Certificate Button */}
            <div className="flex justify-center">
              {hasPermission('certificate-add') && (
                <button
                  onClick={() => {
                    setMultiAllocCertificateForm({
                      emp_ids: [],
                      certificate_id: '',
                      status: 'Not Started',
                      start_date: '',
                      expiry_date: ''
                    })
                    setMultiAllocEmployeeSearchTerm('')
                    setShowMultiAllocEmployeeDropdown(false)
                    setMultiAllocCertificateSearchTerm('')
                    setShowMultiAllocCertificateDropdown(false)
                    setIsCreatingMultiAllocCertificate(false)
                    setShowMultiAllocCertificateModal(true)
                  }}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition-all duration-200 flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                  Multi Alloc Certificate
                </button>
              )}
            </div>
              
              {/* Action Buttons - Mobile First */}
              <div className="flex gap-2 flex-wrap">
                {hasPermission('matrix-export') && (
                  <button className="px-3 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition-all duration-200 flex items-center gap-2 flex-1 sm:flex-none justify-center">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                    </svg>
                    <span className="hidden sm:inline">Export</span>
                  </button>
                )}
                {hasPermission('matrix-import') && (
                  <button className="px-3 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition-all duration-200 flex items-center gap-2 flex-1 sm:flex-none justify-center">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10"/>
                    </svg>
                    <span className="hidden sm:inline">Import</span>
                  </button>
                )}
                {hasPermission('skill-add') && (
                  <button 
                    onClick={() => {
                      setEditingSkill(null)
                      setSkillForm({ skill_name: '', skill_category: 'Hard Skill', parent_skill: '', custom_parent_skill: '' })
                      setShowSkillModal(true)
                    }}
                    className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-all duration-200 flex items-center gap-2 flex-1 sm:flex-none justify-center"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                    </svg>
                    <span className="hidden sm:inline">Add Skill</span>
                  </button>
                )}
              </div>
            </div>
            
            
            {/* Filter Options Panel - Collapsible */}
            {showFilters && (
              <div className="border-t border-slate-200 pt-4 animate-fade-in">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-sm font-semibold text-slate-900">Filter Options</h3>
                  <button
                    onClick={() => setShowFilters(false)}
                    className="text-slate-400 hover:text-slate-600 transition-colors duration-200"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                </div>
                
                {/* Filter Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-8 gap-3 relative" style={{ zIndex: 100000 }}>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                    <select
                      value={departmentFilter}
                      onChange={(e) => setDepartmentFilter(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                    >
                      {departments.map(dept => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Skill Level</label>
                    <select
                      value={skillLevelFilter}
                      onChange={(e) => setSkillLevelFilter(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                    >
                      <option value="All Categories">All Categories</option>
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                      <option value="Expert">Expert</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Skills</label>
                    <select
                      value={skillsFilter}
                      onChange={(e) => setSkillsFilter(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                    >
                      <option value="All Skills">All Skills</option>
                      {skills.map(skill => (
                        <option key={skill.skill_id} value={skill.skill_name}>{skill.skill_name}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Certificates</label>
                    <select
                      value={certificatesFilter}
                      onChange={(e) => setCertificatesFilter(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                    >
                      <option value="All Certificates">All Certificates</option>
                      {certificates.map(certificate => (
                        <option key={certificate.certificate_id} value={certificate.certificate_name}>
                          {certificate.certificate_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Certificate Status</label>
                    <select
                      value={certificateStatusFilter}
                      onChange={(e) => setCertificateStatusFilter(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                    >
                      <option value="All Statuses">All Statuses</option>
                      <option value="Not Started">Not Started</option>
                      <option value="In-Progress">In-Progress</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Show Columns</label>
                    <select
                      value={columnFilter}
                      onChange={(e) => setColumnFilter(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                    >
                      <option value="All Columns">All Columns</option>
                      <option value="Hard Skills">Hard Skills Only</option>
                      <option value="Soft Skills">Soft Skills Only</option>
                      <option value="Certificates List">Certificates Only</option>
                      <option value="Hard & Soft Skills">Hard & Soft Skills</option>
                      <option value="Hard Skills & Certificates">Hard Skills & Certificates</option>
                      <option value="Soft Skills & Certificates">Soft Skills & Certificates</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Skills Parent Category</label>
                    <select
                      value={skillsParentCategoryFilter}
                      onChange={(e) => setSkillsParentCategoryFilter(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                    >
                      <option value="All Categories">All Categories</option>
                      {parentSkillCategories.map(category => (
                        <option key={category} value={category}>{category}</option>
                      ))}
                      <option value="Others">Others</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Certificate Parent Category</label>
                    <select
                      value={certificateParentCategoryFilter}
                      onChange={(e) => setCertificateParentCategoryFilter(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                    >
                      <option value="All Categories">All Categories</option>
                      {parentCertificateCategories.map(category => (
                        <option key={category} value={category}>{category}</option>
                      ))}
                      <option value="Others">Others</option>
                    </select>
                  </div>
                </div>
                
                {/* Clear All Filters Button */}
                {(departmentFilter !== 'All Departments' || 
                  categoryFilter !== 'All Categories' || 
                  skillLevelFilter !== 'All Categories' || 
                  certificateFilter !== 'All Skills' || 
                  skillsFilter !== 'All Skills' ||
                  certificatesFilter !== 'All Certificates' ||
                  certificateStatusFilter !== 'All Statuses' ||
                  columnFilter !== 'All Columns' ||
                  skillsParentCategoryFilter !== 'All Categories' ||
                  certificateParentCategoryFilter !== 'All Categories' ||
                  searchTerm.trim()) && (
                  <div className="flex justify-end mt-4">
                    <button
                      onClick={clearAllFilters}
                      className="text-sm text-blue-600 hover:text-blue-800 font-medium transition-colors duration-200"
                    >
                      Clear all filters
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Skills Matrix Container */}
        <div className="card overflow-hidden animate-fade-in">
          {/* Matrix Header */}
          <div className="card-header">
            <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between">
              <span className="section-title">
                <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                </svg>
                Skills & Certifications Matrix 
              </span>
              
              {/* Instructions and Legend - Responsive */}
              <div className="flex flex-col lg:flex-row gap-4 text-xs text-slate-500 font-medium w-full lg:w-auto">
                <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center">
                  <span className="hidden sm:inline">Click any cell to edit • Popup editor • Auto-saves on Save • ESC to cancel</span>
                  <span className="sm:hidden">Tap any cell to edit</span>
                  
                  {/* Legend - Responsive */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="hidden sm:inline">Legend:</span>
                    <div className="flex flex-wrap items-center gap-1">
                      <div className="flex items-center gap-1">
                        <div className="w-3 h-3 bg-green-100 text-green-800 rounded-full text-xs flex items-center justify-center font-semibold">E</div>
                        <span className="hidden sm:inline">Expert</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="w-3 h-3 bg-blue-100 text-blue-800 rounded-full text-xs flex items-center justify-center font-semibold">A</div>
                        <span className="hidden sm:inline">Advanced</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="w-3 h-3 bg-yellow-100 text-yellow-800 rounded-full text-xs flex items-center justify-center font-semibold">I</div>
                        <span className="hidden sm:inline">Intermediate</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="w-3 h-3 bg-gray-100 text-gray-800 rounded-full text-xs flex items-center justify-center font-semibold">B</div>
                        <span className="hidden sm:inline">Beginner</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="text-green-600">✓</div>
                        <span className="hidden sm:inline">Certified</span>
                      </div>
                    </div>
                  </div>
                </div>
                
                {/* Filter summaries */}
                {certificateFilter !== 'All Skills' && (
                  <div className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-medium self-start lg:self-center">
                    {filteredEmployees.length} employees with {certificateFilter} certificates
                  </div>
                )}
                {skillLevelFilter !== 'All Categories' && (
                  <div className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-xs font-medium self-start lg:self-center">
                    {filteredEmployees.length} employees, {filteredSkills.length} skills at {skillLevelFilter} level
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Skills Matrix Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm min-w-[800px]">
                <thead>
                  <tr>
                    <th className="bg-slate-50 border border-slate-200 p-2 sm:p-4 text-left font-semibold text-slate-900 min-w-48 sm:min-w-56 sticky left-0 z-10">
                      <div className="flex items-center gap-2">
                        <span className="hidden sm:inline">Employee</span>
                        <span className="sm:hidden">Emp</span>
                      </div>
                    </th>
                  
                  {/* Hard Skills Category Header */}
                  {(categoryFilter === 'All Categories' || categoryFilter === 'Hard Skill') && 
                   filteredSkills.filter(s => s.skill_category === 'Hard Skill').length > 0 && 
                   (columnFilter === 'All Columns' || columnFilter === 'Hard Skills' || columnFilter === 'Hard & Soft Skills' || columnFilter === 'Hard Skills & Certificates') &&
                   // Only show header if there are skills to display (considering skill filter)
                   (skillsFilter === 'All Skills' || filteredSkills.filter(s => s.skill_category === 'Hard Skill' && s.skill_name === skillsFilter).length > 0) && (
                    <>
                      <th 
                        className="bg-slate-200 border border-slate-200 p-1 sm:p-2 text-center font-bold text-slate-700 text-xs uppercase tracking-wider min-w-12 sm:min-w-16 cursor-pointer hover:bg-slate-300 transition-colors duration-200"
                        onClick={() => toggleAccordion('hardSkills')}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span className="hidden sm:inline">HARD SKILLS</span>
                          <span className="sm:hidden">HARD</span>
                          <svg 
                            className="w-3 h-3 sm:w-4 sm:h-4" 
                            fill="none" 
                            stroke="currentColor" 
                            viewBox="0 0 24 24"
                          >
                            {accordionState.hardSkills ? (
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 12H4"/>
                            ) : (
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                            )}
                          </svg>
                        </div>
                      </th>
                      
                      {/* Hard Skills Headers */}
                      {accordionState.hardSkills && filteredSkills.filter(s => s.skill_category === 'Hard Skill').map(skill => {
                        // If a specific skill is selected, only show that skill column
                        if (skillsFilter !== 'All Skills' && skill.skill_name !== skillsFilter) {
                          return null
                        }
                        return (
                          <th key={skill.skill_id} className="bg-slate-50 border border-slate-200 p-1 sm:p-2 text-center font-semibold text-slate-900 min-w-16 sm:min-w-24">
                            <div className="text-xs sm:text-sm max-w-16 sm:max-w-24 overflow-hidden whitespace-nowrap hover:overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
                              {skill.skill_name}
                            </div>
                          </th>
                        )
                      })}
                    </>
                  )}
                  
                  {/* Soft Skills Category Header */}
                  {(categoryFilter === 'All Categories' || categoryFilter === 'Soft Skill') && 
                   filteredSkills.filter(s => s.skill_category === 'Soft Skill').length > 0 && 
                   (columnFilter === 'All Columns' || columnFilter === 'Soft Skills' || columnFilter === 'Hard & Soft Skills' || columnFilter === 'Soft Skills & Certificates') &&
                   // Only show header if there are skills to display (considering skill filter)
                   (skillsFilter === 'All Skills' || filteredSkills.filter(s => s.skill_category === 'Soft Skill' && s.skill_name === skillsFilter).length > 0) && (
                    <>
                      <th 
                        className="bg-slate-200 border border-slate-200 p-1 sm:p-2 text-center font-bold text-slate-700 text-xs uppercase tracking-wider min-w-12 sm:min-w-16 cursor-pointer hover:bg-slate-300 transition-colors duration-200"
                        onClick={() => toggleAccordion('softSkills')}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span className="hidden sm:inline">SOFT SKILLS</span>
                          <span className="sm:hidden">SOFT</span>
                          <svg 
                            className="w-3 h-3 sm:w-4 sm:h-4" 
                            fill="none" 
                            stroke="currentColor" 
                            viewBox="0 0 24 24"
                          >
                            {accordionState.softSkills ? (
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 12H4"/>
                            ) : (
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                            )}
                          </svg>
                        </div>
                      </th>
                      
                      {/* Soft Skills Headers */}
                      {accordionState.softSkills && filteredSkills.filter(s => s.skill_category === 'Soft Skill').map(skill => {
                        // If a specific skill is selected, only show that skill column
                        if (skillsFilter !== 'All Skills' && skill.skill_name !== skillsFilter) {
                          return null
                        }
                        return (
                          <th key={skill.skill_id} className="bg-slate-50 border border-slate-200 p-1 sm:p-2 text-center font-semibold text-slate-900 min-w-16 sm:min-w-24">
                            <div className="text-xs sm:text-sm max-w-16 sm:max-w-24 overflow-hidden whitespace-nowrap hover:overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
                              {skill.skill_name}
                            </div>
                          </th>
                        )
                      })}
                    </>
                  )}
                  
                  {/* Certificates List Category Header */}
                  {(categoryFilter === 'All Categories' || categoryFilter === 'Certification') && 
                   certificates.length > 0 && 
                   (columnFilter === 'All Columns' || columnFilter === 'Certificates List' || columnFilter === 'Hard Skills & Certificates' || columnFilter === 'Soft Skills & Certificates') &&
                   // Only show header if there are certificates to display (considering certificate filter)
                   (certificatesFilter === 'All Certificates' || certificates.filter(cert => cert.certificate_name === certificatesFilter).length > 0) && (
                    <>
                      <th 
                        className="bg-slate-200 border border-slate-200 p-1 sm:p-2 text-center font-bold text-slate-700 text-xs uppercase tracking-wider min-w-12 sm:min-w-16 cursor-pointer hover:bg-slate-300 transition-colors duration-200"
                        onClick={() => toggleAccordion('certificatesList')}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span className="hidden sm:inline">CERTIFICATES LIST</span>
                          <span className="sm:hidden">CERTS</span>
                          <svg 
                            className="w-3 h-3 sm:w-4 sm:h-4" 
                            fill="none" 
                            stroke="currentColor" 
                            viewBox="0 0 24 24"
                          >
                            {accordionState.certificatesList ? (
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 12H4"/>
                            ) : (
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                            )}
                          </svg>
                        </div>
                      </th>
                      
                      {/* Certificates List Headers */}
                      {accordionState.certificatesList && certificates.map(certificate => {
                        // If a specific certificate is selected, only show that certificate column
                        if (certificatesFilter !== 'All Certificates' && certificate.certificate_name !== certificatesFilter) {
                          return null
                        }
                        return (
                          <th key={certificate.certificate_id} className="bg-slate-50 border border-slate-200 p-1 sm:p-2 text-center font-semibold text-slate-900 min-w-16 sm:min-w-24">
                            <div className="text-xs sm:text-sm max-w-16 sm:max-w-24 overflow-hidden whitespace-nowrap hover:overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
                              {certificate.certificate_name}
                            </div>
                          </th>
                        )
                      })}
                    </>
                  )}
                  
                  
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map(employee => (
                  <tr key={employee.id} className="hover:bg-slate-50 transition-colors border-b border-slate-200">
                    {/* Employee Cell */}
                    <td className="border border-slate-200 p-2 sm:p-4 bg-slate-50 border-r-2 border-r-slate-400 sticky left-0 z-10">
                      <div className="flex items-center gap-2 sm:gap-3">
                        <div className="avatar avatar-sm bg-blue-600 flex-shrink-0">
                          <span className="text-xs font-semibold">
                            {employee.first_name?.[0]}{employee.last_name?.[0]}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-slate-900 text-xs sm:text-sm truncate">
                            {employee.first_name} {employee.last_name}
                          </div>
                          <div className="text-xs text-slate-500 font-medium truncate">
                            {employee.designation}
                          </div>
                          {/* Certificate indicator when filter is active */}
                          {certificateFilter !== 'All Skills' && (
                            <div className="mt-1">
                              {(employeeSkills.some(es => {
                                const skill = skills.find(s => s.skill_id === es.skill_id)
                                return es.emp_id === employee.id && 
                                       skill && skill.skill_name === certificateFilter && 
                                       es.certified === true
                              }) || certificates.some(cert => 
                                cert.emp_id === employee.id && 
                                cert.certificate_name === certificateFilter
                              )) ? (
                                <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                  </svg>
                                  {certificateFilter} Certified
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-800 text-xs rounded-full">
                                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                  </svg>
                                  Not Certified
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    
                    {/* Hard Skills Category Spacer */}
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Hard Skill') && 
                     filteredSkills.filter(s => s.skill_category === 'Hard Skill').length > 0 && 
                     (columnFilter === 'All Columns' || columnFilter === 'Hard Skills' || columnFilter === 'Hard & Soft Skills' || columnFilter === 'Hard Skills & Certificates') &&
                     // Only show spacer if there are skills to display (considering skill filter)
                     (skillsFilter === 'All Skills' || filteredSkills.filter(s => s.skill_category === 'Hard Skill' && s.skill_name === skillsFilter).length > 0) && (
                      <td className="bg-slate-200 border border-slate-200"></td>
                    )}
                    
                    {/* Hard Skills Cells */}
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Hard Skill') && 
                     accordionState.hardSkills && 
                     (columnFilter === 'All Columns' || columnFilter === 'Hard Skills' || columnFilter === 'Hard & Soft Skills' || columnFilter === 'Hard Skills & Certificates') &&
                     filteredSkills.filter(s => s.skill_category === 'Hard Skill').map(skill => {
                      // If a specific skill is selected, only show that skill column
                      if (skillsFilter !== 'All Skills' && skill.skill_name !== skillsFilter) {
                        return null
                      }
                      const employeeSkill = getEmployeeSkill(employee.id, skill.skill_id)
                      return (
                        <td 
                          key={skill.skill_id} 
                          onClick={hasPermission('matrix-table-cells') ? () => handleCellClick(employee, skill) : undefined}
                          className={`border border-slate-200 p-1 sm:p-2 text-center transition-all duration-200 group min-w-16 sm:min-w-24 ${
                            hasPermission('matrix-table-cells') 
                              ? 'cursor-pointer hover:bg-blue-50 hover:border-blue-300' 
                              : 'cursor-default'
                          }`}
                        >
                          {employeeSkill ? (
                            <div className="flex flex-col items-center gap-1">
                              <div className={`px-1 sm:px-2 py-1 rounded-full text-xs font-medium ${
                                employeeSkill.proficiency_level === 'Expert' ? 'bg-green-100 text-green-800' :
                                employeeSkill.proficiency_level === 'Advanced' ? 'bg-blue-100 text-blue-800' :
                                employeeSkill.proficiency_level === 'Intermediate' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {employeeSkill.proficiency_level.charAt(0)}
                              </div>
                              {employeeSkill.certified && (
                                <div className="text-xs text-green-600" title="Certified">
                                  ✓
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-slate-400 group-hover:text-slate-600 font-medium text-xs">-</div>
                          )}
                        </td>
                      )
                    })}
                    
                    {/* Soft Skills Category Spacer */}
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Soft Skill') && 
                     filteredSkills.filter(s => s.skill_category === 'Soft Skill').length > 0 && 
                     (columnFilter === 'All Columns' || columnFilter === 'Soft Skills' || columnFilter === 'Hard & Soft Skills' || columnFilter === 'Soft Skills & Certificates') &&
                     // Only show spacer if there are skills to display (considering skill filter)
                     (skillsFilter === 'All Skills' || filteredSkills.filter(s => s.skill_category === 'Soft Skill' && s.skill_name === skillsFilter).length > 0) && (
                      <td className="bg-slate-200 border border-slate-200"></td>
                    )}
                    
                    {/* Soft Skills Cells */}
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Soft Skill') && 
                     accordionState.softSkills && 
                     (columnFilter === 'All Columns' || columnFilter === 'Soft Skills' || columnFilter === 'Hard & Soft Skills' || columnFilter === 'Soft Skills & Certificates') &&
                     filteredSkills.filter(s => s.skill_category === 'Soft Skill').map(skill => {
                      // If a specific skill is selected, only show that skill column
                      if (skillsFilter !== 'All Skills' && skill.skill_name !== skillsFilter) {
                        return null
                      }
                      const employeeSkill = getEmployeeSkill(employee.id, skill.skill_id)
                      return (
                        <td 
                          key={skill.skill_id} 
                          onClick={hasPermission('matrix-table-cells') ? () => handleCellClick(employee, skill) : undefined}
                          className={`border border-slate-200 p-1 sm:p-2 text-center transition-all duration-200 group min-w-16 sm:min-w-24 ${
                            hasPermission('matrix-table-cells') 
                              ? 'cursor-pointer hover:bg-blue-50 hover:border-blue-300' 
                              : 'cursor-default'
                          }`}
                        >
                          {employeeSkill ? (
                            <div className="flex flex-col items-center gap-1">
                              <div className={`px-1 sm:px-2 py-1 rounded-full text-xs font-medium ${
                                employeeSkill.proficiency_level === 'Expert' ? 'bg-green-100 text-green-800' :
                                employeeSkill.proficiency_level === 'Advanced' ? 'bg-blue-100 text-blue-800' :
                                employeeSkill.proficiency_level === 'Intermediate' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {employeeSkill.proficiency_level.charAt(0)}
                              </div>
                              {employeeSkill.certified && (
                                <div className="text-xs text-green-600" title="Certified">
                                  ✓
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-slate-400 group-hover:text-slate-600 font-medium text-xs">-</div>
                          )}
                        </td>
                      )
                    })}
                    
                    {/* Certificates List Category Spacer */}
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Certification') && 
                     certificates.length > 0 && 
                     (columnFilter === 'All Columns' || columnFilter === 'Certificates List' || columnFilter === 'Hard Skills & Certificates' || columnFilter === 'Soft Skills & Certificates') &&
                     // Only show spacer if there are certificates to display (considering certificate filter)
                     (certificatesFilter === 'All Certificates' || certificates.filter(cert => cert.certificate_name === certificatesFilter).length > 0) && (
                      <td className="bg-slate-200 border border-slate-200"></td>
                    )}
                    
                    {/* Certificates List Cells */}
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Certification') && 
                     accordionState.certificatesList && 
                     (columnFilter === 'All Columns' || columnFilter === 'Certificates List' || columnFilter === 'Hard Skills & Certificates' || columnFilter === 'Soft Skills & Certificates') &&
                     certificates.map(certificate => {
                      // If a specific certificate is selected, only show that certificate column
                      if (certificatesFilter !== 'All Certificates' && certificate.certificate_name !== certificatesFilter) {
                        return null
                      }
                      const certificateStatus = getCertificateStatus(employee.id, certificate.certificate_id)
                      
                      return (
                        <td 
                          key={certificate.certificate_id} 
                          onClick={() => handleCertificateCellClick(employee, certificate)}
                          className="border border-slate-200 p-1 sm:p-2 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-all duration-200 group min-w-16 sm:min-w-24"
                        >
                          {certificateStatus ? (
                            <div className="flex flex-col items-center gap-1">
                              <div className={`px-1 sm:px-2 py-1 rounded-full text-xs font-medium ${
                                certificateStatus.status === 'Completed' ? 'bg-green-100 text-green-800' :
                                certificateStatus.status === 'In-Progress' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {certificateStatus.status === 'Completed' ? 'Completed' :
                                 certificateStatus.status === 'In-Progress' ? 'In-Progress' : '-'}
                              </div>
                              {certificateStatus.status === 'In-Progress' && certificateStatus.start_date && certificateStatus.expiry_date && (
                                <div 
                                  className="text-xs text-slate-600 bg-yellow-50 rounded px-1 py-1 text-center cursor-help whitespace-nowrap"
                                  title={`${new Date(certificateStatus.start_date).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })} to ${new Date(certificateStatus.expiry_date).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })}`}
                                >
                                  <span className="font-medium">{new Date(certificateStatus.start_date).toLocaleDateString('en-US', { month: 'short', day: '2-digit' })}</span>
                                  <span className="text-slate-400 mx-1">to</span>
                                  <span className="font-medium">{new Date(certificateStatus.expiry_date).toLocaleDateString('en-US', { month: 'short', day: '2-digit' })}</span>
                                </div>
                              )}
                              {certificateStatus.status === 'Completed' && certificateStatus.expiry_date && (
                                <div className="text-xs text-slate-500 bg-red-500 text-white rounded-full px-2 py-1" title={`Expires: ${new Date(certificateStatus.expiry_date).toLocaleDateString()}`}>
                                  {new Date(certificateStatus.expiry_date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-slate-400 group-hover:text-slate-600 font-medium text-xs">-</div>
                          )}
                        </td>
                      )
                    })}
                    
                    
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary Stats */}
          <div className="bg-slate-100 border-t-2 border-slate-300 p-4 sm:p-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-6 text-center">
              <div className="hover-lift">
                <div className="text-lg sm:text-2xl font-bold text-blue-600 mb-1">{totalEmployees}</div>
                <div className="text-xs sm:text-sm text-slate-600 font-semibold">Total Employees</div>
              </div>
              <div className="hover-lift">
                <div className="text-lg sm:text-2xl font-bold text-blue-600 mb-1">{hardSkillsCount}</div>
                <div className="text-xs sm:text-sm text-slate-600 font-semibold">Hard Skills</div>
              </div>
              <div className="hover-lift">
                <div className="text-lg sm:text-2xl font-bold text-blue-600 mb-1">{softSkillsCount}</div>
                <div className="text-xs sm:text-sm text-slate-600 font-semibold">Soft Skills</div>
              </div>
              <div className="hover-lift">
                <div className="text-lg sm:text-2xl font-bold text-blue-600 mb-1">{certificates.length}</div>
                <div className="text-xs sm:text-sm text-slate-600 font-semibold">Certificates</div>
              </div>
            </div>
          </div>
        </div>
          </div>
        )}

        {/* Skill Management Modal */}
        {showSkillModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg p-4 sm:p-6 w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-semibold mb-4">
                {editingSkill ? 'Edit Skill' : 'Add New Skill'}
              </h3>
              <form onSubmit={editingSkill ? handleUpdateSkill : handleCreateSkill}>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Skill Name
                  </label>
                  <input
                    type="text"
                    value={skillForm.skill_name}
                    onChange={(e) => setSkillForm({...skillForm, skill_name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Category
                  </label>
                  <select
                    value={skillForm.skill_category}
                    onChange={(e) => setSkillForm({...skillForm, skill_category: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="Hard Skill">Hard Skill</option>
                    <option value="Soft Skill">Soft Skill</option>
                  </select>
                </div>
                <div className="mb-6">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Parent Skill Category
                  </label>
                  <select
                    value={skillForm.parent_skill}
                    onChange={(e) => setSkillForm({...skillForm, parent_skill: e.target.value, custom_parent_skill: ''})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select Parent Category</option>
                    {parentSkillCategories.map(category => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                    <option value="Others">Others</option>
                  </select>
                  
                  {skillForm.parent_skill === 'Others' && (
                    <div className="mt-3">
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        Custom Parent Category
                      </label>
                      <input
                        type="text"
                        value={skillForm.custom_parent_skill}
                        onChange={(e) => setSkillForm({...skillForm, custom_parent_skill: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Enter custom parent category name"
                        required
                      />
                    </div>
                  )}
                </div>
                <div className="flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSkillModal(false)
                      setIsCreatingSkill(false)
                      setIsUpdatingSkill(false)
                    }}
                    className="px-4 py-2 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingSkill || isUpdatingSkill}
                    className={`px-4 py-2 text-white rounded-lg flex items-center gap-2 ${
                      isCreatingSkill || isUpdatingSkill
                        ? 'bg-blue-400 cursor-not-allowed'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {(isCreatingSkill || isUpdatingSkill) && (
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    )}
                    {isCreatingSkill ? 'Creating...' : isUpdatingSkill ? 'Updating...' : (editingSkill ? 'Update' : 'Create')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Employee Skill Modal */}
        {showEmployeeSkillModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg p-4 sm:p-6 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-semibold mb-4">
                {editingEmployeeSkill ? 'Edit Employee Skill' : 'Add Employee Skill'}
              </h3>
              
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-red-800 text-sm">{error}</p>
                </div>
              )}
              
              <form onSubmit={editingEmployeeSkill ? handleUpdateEmployeeSkill : handleCreateEmployeeSkill}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Employee
                    </label>
                    {isMatrixCellClick ? (
                      <input
                        type="text"
                        value={selectedEmployee ? `${selectedEmployee.first_name} ${selectedEmployee.last_name}` : ''}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-600"
                        disabled
                      />
                    ) : (
                      <select
                        value={employeeSkillForm.emp_id}
                        onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, emp_id: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        required
                        disabled={editingEmployeeSkill ? true : false}
                      >
                        <option value="">Select Employee</option>
                        {employees.map(emp => (
                          <option key={emp.id} value={emp.id}>
                            {emp.first_name} {emp.last_name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Skill
                    </label>
                    {isMatrixCellClick ? (
                      <input
                        type="text"
                        value={selectedSkill ? `${selectedSkill.skill_name} (${selectedSkill.skill_category})` : ''}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-600"
                        disabled
                      />
                    ) : (
                      <select
                        value={employeeSkillForm.skill_id}
                        onChange={(e) => {
                          const selectedSkill = skills.find(s => s.skill_id === e.target.value)
                          setEmployeeSkillForm(prev => ({
                            ...prev,
                            skill_id: e.target.value,
                            // Auto-populate certification name with selected skill when certified
                            certification_name: prev.certified && selectedSkill ? selectedSkill.skill_name : prev.certification_name,
                            selected_certification: prev.certified && selectedSkill ? selectedSkill.skill_name : prev.selected_certification
                          }))
                        }}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        required
                        disabled={editingEmployeeSkill ? true : false}
                      >
                        <option value="">Select Skill</option>
                        {skills.map(skill => (
                          <option key={skill.skill_id} value={skill.skill_id}>
                            {skill.skill_name} ({skill.skill_category})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Proficiency Level
                    </label>
                    <select
                      value={employeeSkillForm.proficiency_level}
                      onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, proficiency_level: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    >
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                      <option value="Expert">Expert</option>
                    </select>
                  </div>
                  <div className="flex items-center">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={employeeSkillForm.certified}
                        onChange={(e) => {
                          const isCertified = e.target.checked
                          const selectedSkill = skills.find(s => s.skill_id === employeeSkillForm.skill_id)
                          setEmployeeSkillForm(prev => ({
                            ...prev,
                            certified: isCertified,
                            // Auto-populate certification name with selected skill when certified
                            certification_name: isCertified && selectedSkill ? selectedSkill.skill_name : '',
                            selected_certification: isCertified && selectedSkill ? selectedSkill.skill_name : ''
                          }))
                        }}
                        className="mr-2"
                      />
                      <span className="text-sm font-medium text-slate-700">Certified</span>
                    </label>
                  </div>
                </div>

                {employeeSkillForm.certified && (
                  <>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        Certification Name
                      </label>
                      {employeeSkillForm.skill_id ? (
                        <div className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-600">
                          {employeeSkillForm.certification_name || (() => {
                            const skill = skills.find(s => s.skill_id === employeeSkillForm.skill_id)
                            return skill ? skill.skill_name : ''
                          })()}
                          <span className="text-xs text-slate-500 ml-2">(Auto-filled from selected skill)</span>
                        </div>
                      ) : (
                        <div className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-400">
                          Please select a skill first
                        </div>
                      )}
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Start Date
                        </label>
                        <input
                          type="date"
                          value={employeeSkillForm.start_date}
                          onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, start_date: e.target.value})}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Expiry Date
                        </label>
                        <input
                          type="date"
                          value={employeeSkillForm.expiry_date}
                          onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, expiry_date: e.target.value})}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="mb-6">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Last Assessed
                  </label>
                  <input
                    type="date"
                    value={employeeSkillForm.last_assessed}
                    onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, last_assessed: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowEmployeeSkillModal(false)
                      setError(null)
                      setIsCreatingEmployeeSkill(false)
                      setIsUpdatingEmployeeSkill(false)
                      setIsDeletingEmployeeSkill(false)
                    }}
                    className="px-4 py-2 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  {editingEmployeeSkill && (
                    <button
                      type="button"
                      onClick={() => handleDeleteEmployeeSkill(editingEmployeeSkill.employee_skill_id)}
                      disabled={isDeletingEmployeeSkill}
                      className={`px-4 py-2 text-white rounded-lg flex items-center gap-2 ${
                        isDeletingEmployeeSkill
                          ? 'bg-red-400 cursor-not-allowed'
                          : 'bg-red-600 hover:bg-red-700'
                      }`}
                    >
                      {isDeletingEmployeeSkill && (
                        <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                      )}
                      {isDeletingEmployeeSkill ? 'Deleting...' : 'Delete'}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isCreatingEmployeeSkill || isUpdatingEmployeeSkill}
                    className={`px-4 py-2 text-white rounded-lg flex items-center gap-2 ${
                      isCreatingEmployeeSkill || isUpdatingEmployeeSkill
                        ? 'bg-blue-400 cursor-not-allowed'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {(isCreatingEmployeeSkill || isUpdatingEmployeeSkill) && (
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    )}
                    {isCreatingEmployeeSkill ? 'Creating...' : isUpdatingEmployeeSkill ? 'Updating...' : (editingEmployeeSkill ? 'Update' : 'Create')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}


        {/* Certificate Management Modal */}
        {showCertificateManagementModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg p-4 sm:p-6 w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-semibold mb-4">
                {editingCertificate ? 'Edit Certificate' : 'Add New Certificate'}
              </h3>
              <form onSubmit={editingCertificate ? handleUpdateCertificate : handleCreateCertificate}>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Certificate Name
                  </label>
                  <input
                    type="text"
                    value={certificateManagementForm.certificate_name}
                    onChange={(e) => setCertificateManagementForm({...certificateManagementForm, certificate_name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Category
                  </label>
                  <select
                    value={certificateManagementForm.certificate_category}
                    onChange={(e) => setCertificateManagementForm({...certificateManagementForm, certificate_category: e.target.value, custom_parent_category: ''})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    {parentCertificateCategories.map(category => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                    <option value="Others">Others</option>
                  </select>
                  
                  {certificateManagementForm.certificate_category === 'Others' && (
                    <div className="mt-3">
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        Custom Parent Category
                      </label>
                      <input
                        type="text"
                        value={certificateManagementForm.custom_parent_category}
                        onChange={(e) => setCertificateManagementForm({...certificateManagementForm, custom_parent_category: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Enter custom parent category name"
                        required
                      />
                    </div>
                  )}
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Difficulty Level
                  </label>
                  <select
                    value={certificateManagementForm.difficulty_level}
                    onChange={(e) => setCertificateManagementForm({...certificateManagementForm, difficulty_level: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Tough">Tough</option>
                  </select>
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Issued By
                  </label>
                  <input
                    type="text"
                    value={certificateManagementForm.issued_by}
                    onChange={(e) => setCertificateManagementForm({...certificateManagementForm, issued_by: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g., Microsoft, AWS, Google"
                  />
                </div>
                <div className="flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCertificateManagementModal(false)
                      setIsCreatingCertificate(false)
                      setIsUpdatingCertificate(false)
                    }}
                    className="px-4 py-2 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingCertificate || isUpdatingCertificate}
                    className={`px-4 py-2 text-white rounded-lg flex items-center gap-2 ${
                      isCreatingCertificate || isUpdatingCertificate
                        ? 'bg-blue-400 cursor-not-allowed'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {(isCreatingCertificate || isUpdatingCertificate) && (
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    )}
                    {isCreatingCertificate ? 'Creating...' : isUpdatingCertificate ? 'Updating...' : (editingCertificate ? 'Update' : 'Create')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Certificate Status Modal */}
        {showCertificateStatusModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg p-4 sm:p-6 w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-semibold mb-4">
                {editingCertificateStatus ? 'Edit Certificate Status' : 'Add Certificate Status'}
              </h3>
              
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-red-800 text-sm">{error}</p>
                </div>
              )}
              
              <form onSubmit={handleCertificateStatusSubmit}>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Employee
                  </label>
                  <input
                    type="text"
                    value={selectedEmployee ? `${selectedEmployee.first_name} ${selectedEmployee.last_name}` : ''}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-600"
                    disabled
                  />
                </div>
                
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Certificate
                  </label>
                  <input
                    type="text"
                    value={selectedCertificate ? selectedCertificate.certificate_name : ''}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-600"
                    disabled
                  />
                </div>
                
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Status
                  </label>
                  <select
                    value={certificateStatusForm.status}
                    onChange={(e) => setCertificateStatusForm({...certificateStatusForm, status: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="Not Started">Not Started</option>
                    <option value="In-Progress">In-Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                
                {/* Only show Start Date and Expiry Date when status is not "Not Started" */}
                {certificateStatusForm.status !== 'Not Started' && (
                  <>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={certificateStatusForm.start_date}
                        onChange={(e) => setCertificateStatusForm({...certificateStatusForm, start_date: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    
                    <div className="mb-6">
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        {certificateStatusForm.status === 'In-Progress' ? 'End Date' : 'Expiry Date'}
                      </label>
                      <input
                        type="date"
                        value={certificateStatusForm.expiry_date}
                        onChange={(e) => setCertificateStatusForm({...certificateStatusForm, expiry_date: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </>
                )}

                <div className="flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCertificateStatusModal(false)
                      setError(null)
                      setIsCreatingCertificateStatus(false)
                      setIsUpdatingCertificateStatus(false)
                      setIsDeletingCertificateStatus(false)
                    }}
                    className="px-4 py-2 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  {editingCertificateStatus && (
                    <button
                      type="button"
                      onClick={handleDeleteCertificateStatus}
                      disabled={isDeletingCertificateStatus}
                      className={`px-4 py-2 text-white rounded-lg flex items-center gap-2 ${
                        isDeletingCertificateStatus
                          ? 'bg-red-400 cursor-not-allowed'
                          : 'bg-red-600 hover:bg-red-700'
                      }`}
                    >
                      {isDeletingCertificateStatus && (
                        <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                      )}
                      {isDeletingCertificateStatus ? 'Deleting...' : 'Delete'}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isCreatingCertificateStatus || isUpdatingCertificateStatus}
                    className={`px-4 py-2 text-white rounded-lg flex items-center gap-2 ${
                      isCreatingCertificateStatus || isUpdatingCertificateStatus
                        ? 'bg-blue-400 cursor-not-allowed'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {(isCreatingCertificateStatus || isUpdatingCertificateStatus) && (
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    )}
                    {isCreatingCertificateStatus ? 'Creating...' : isUpdatingCertificateStatus ? 'Updating...' : (editingCertificateStatus ? 'Update' : 'Create')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Multi Alloc Skill Modal */}
        {showMultiAllocSkillModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg p-4 sm:p-6 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-semibold mb-4">
                Multi Allocate Skill
              </h3>
              
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-red-800 text-sm">{error}</p>
                </div>
              )}
              
              <form onSubmit={handleCreateMultiAllocSkill}>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Select Employees (Multiple)
                  </label>
                  
                  {/* Custom Multi-Select Dropdown */}
                  <div className="relative employee-dropdown-container">
                    {/* Input Field with Selected Tags */}
                    <div 
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[40px] cursor-pointer flex flex-wrap items-center gap-1"
                      onClick={() => setShowEmployeeDropdown(!showEmployeeDropdown)}
                    >
                      {multiAllocSkillForm.emp_ids.length > 0 ? (
                        <>
                          {getSelectedEmployeeNames().map((name, index) => {
                            const empId = multiAllocSkillForm.emp_ids[index]
                            return (
                              <span
                                key={empId}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-800 text-xs rounded-full"
                              >
                                {name}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    removeSelectedEmployee(empId)
                                  }}
                                  className="text-purple-600 hover:text-purple-800"
                                >
                                  ×
                                </button>
                              </span>
                            )
                          })}
                        </>
                      ) : (
                        <span className="text-slate-400">Select employees...</span>
                      )}
                      <svg 
                        className={`w-4 h-4 ml-auto transition-transform duration-200 ${showEmployeeDropdown ? 'rotate-180' : ''}`} 
                        fill="none" 
                        stroke="currentColor" 
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                      </svg>
                    </div>

                    {/* Dropdown Panel */}
                    {showEmployeeDropdown && (
                      <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-64 overflow-hidden">
                        {/* Search Bar */}
                        <div className="p-3 border-b border-slate-200">
                          <div className="relative">
                            <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                            </svg>
                            <input
                              type="text"
                              placeholder="Filter employees..."
                              value={employeeSearchTerm}
                              onChange={(e) => setEmployeeSearchTerm(e.target.value)}
                              className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                              onClick={(e) => e.stopPropagation()}
                            />
                          </div>
                        </div>

                        {/* Select All/None Options */}
                        <div className="p-2 border-b border-slate-200">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleSelectAllEmployees()
                              }}
                              className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                            >
                              Select All
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDeselectAllEmployees()
                              }}
                              className="text-xs text-red-600 hover:text-red-800 font-medium"
                            >
                              Select None
                            </button>
                          </div>
                        </div>

                        {/* Employee List */}
                        <div className="max-h-48 overflow-y-auto">
                          {filteredEmployeesForMultiSelect.length > 0 ? (
                            filteredEmployeesForMultiSelect.map(emp => (
                              <div
                                key={emp.id}
                                className="flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEmployeeToggle(emp.id)
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={multiAllocSkillForm.emp_ids.includes(emp.id)}
                                  onChange={() => {}} // Handled by parent onClick
                                  className="w-4 h-4 text-purple-600 border-slate-300 rounded focus:ring-purple-500"
                                />
                                <div className="flex-1">
                                  <div className="text-sm font-medium text-slate-900">
                                    {emp.first_name} {emp.last_name}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {emp.designation}
                                  </div>
                                </div>
                              </div>
                            ))
                          ) : (
                            <div className="p-3 text-sm text-slate-500 text-center">
                              No employees found
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  
                  {multiAllocSkillForm.emp_ids.length > 0 && (
                    <p className="text-xs text-slate-500 mt-1">
                      {multiAllocSkillForm.emp_ids.length} employee(s) selected
                    </p>
                  )}
                </div>
                
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Skill
                  </label>
                  
                  {/* Custom Searchable Skill Dropdown */}
                  <div className="relative skill-dropdown-container">
                    {/* Input Field */}
                    <div 
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[40px] cursor-pointer flex items-center"
                      onClick={() => setShowSkillDropdown(!showSkillDropdown)}
                    >
                      <span className={multiAllocSkillForm.skill_id ? "text-slate-900" : "text-slate-400"}>
                        {multiAllocSkillForm.skill_id ? getSelectedSkillName() : "Select Skill"}
                      </span>
                      <svg 
                        className={`w-4 h-4 ml-auto transition-transform duration-200 ${showSkillDropdown ? 'rotate-180' : ''}`} 
                        fill="none" 
                        stroke="currentColor" 
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                      </svg>
                    </div>

                    {/* Dropdown Panel */}
                    {showSkillDropdown && (
                      <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-64 overflow-hidden">
                        {/* Search Bar */}
                        <div className="p-3 border-b border-slate-200">
                          <div className="relative">
                            <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                            </svg>
                            <input
                              type="text"
                              placeholder="Filter skills..."
                              value={multiAllocSkillSearchTerm}
                              onChange={(e) => setMultiAllocSkillSearchTerm(e.target.value)}
                              className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                              onClick={(e) => e.stopPropagation()}
                            />
                          </div>
                        </div>

                        {/* Skill List */}
                        <div className="max-h-48 overflow-y-auto">
                          {filteredSkillsForMultiSelect.length > 0 ? (
                            filteredSkillsForMultiSelect.map(skill => (
                              <div
                                key={skill.skill_id}
                                className="flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleSkillSelect(skill.skill_id)
                                }}
                              >
                                <div className="flex-1">
                                  <div className="text-sm font-medium text-slate-900">
                                    {skill.skill_name}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {skill.skill_category}
                                  </div>
                                </div>
                              </div>
                            ))
                          ) : (
                            <div className="p-3 text-sm text-slate-500 text-center">
                              No skills found
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Proficiency Level
                    </label>
                    <select
                      value={multiAllocSkillForm.proficiency_level}
                      onChange={(e) => setMultiAllocSkillForm({...multiAllocSkillForm, proficiency_level: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    >
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                      <option value="Expert">Expert</option>
                    </select>
                  </div>
                  <div className="flex items-center">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={multiAllocSkillForm.certified}
                        onChange={(e) => {
                          const isCertified = e.target.checked
                          const selectedSkill = skills.find(s => s.skill_id === multiAllocSkillForm.skill_id)
                          setMultiAllocSkillForm(prev => ({
                            ...prev,
                            certified: isCertified,
                            // Auto-populate certification name with selected skill when certified
                            certification_name: isCertified && selectedSkill ? selectedSkill.skill_name : '',
                            selected_certification: isCertified && selectedSkill ? selectedSkill.skill_name : ''
                          }))
                        }}
                        className="mr-2"
                      />
                      <span className="text-sm font-medium text-slate-700">Certified</span>
                    </label>
                  </div>
                </div>

                {multiAllocSkillForm.certified && (
                  <>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        Certification Name
                      </label>
                      {multiAllocSkillForm.skill_id ? (
                        <div className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-600">
                          {multiAllocSkillForm.certification_name || getSelectedSkillName().split(' (')[0]}
                          <span className="text-xs text-slate-500 ml-2">(Auto-filled from selected skill)</span>
                        </div>
                      ) : (
                        <div className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-400">
                          Please select a skill first
                        </div>
                      )}
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Start Date
                        </label>
                        <input
                          type="date"
                          value={multiAllocSkillForm.start_date}
                          onChange={(e) => setMultiAllocSkillForm({...multiAllocSkillForm, start_date: e.target.value})}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Expiry Date
                        </label>
                        <input
                          type="date"
                          value={multiAllocSkillForm.expiry_date}
                          onChange={(e) => setMultiAllocSkillForm({...multiAllocSkillForm, expiry_date: e.target.value})}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="mb-6">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Last Assessed
                  </label>
                  <input
                    type="date"
                    value={multiAllocSkillForm.last_assessed}
                    onChange={(e) => setMultiAllocSkillForm({...multiAllocSkillForm, last_assessed: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMultiAllocSkillModal(false)
                      setError(null)
                      setIsCreatingMultiAllocSkill(false)
                      setEmployeeSearchTerm('')
                      setShowEmployeeDropdown(false)
                      setMultiAllocSkillSearchTerm('')
                      setShowSkillDropdown(false)
                    }}
                    className="px-4 py-2 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingMultiAllocSkill}
                    className={`px-4 py-2 text-white rounded-lg flex items-center gap-2 ${
                      isCreatingMultiAllocSkill
                        ? 'bg-purple-400 cursor-not-allowed'
                        : 'bg-purple-600 hover:bg-purple-700'
                    }`}
                  >
                    {isCreatingMultiAllocSkill && (
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    )}
                    {isCreatingMultiAllocSkill ? 'Creating...' : 'Create'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Multi Allocate Certificate Modal */}
        {showMultiAllocCertificateModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg p-4 sm:p-6 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-semibold mb-4">
                Multi Allocate Certificate
              </h3>
              
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-red-800 text-sm">{error}</p>
                </div>
              )}
              
              <form onSubmit={handleCreateMultiAllocCertificate}>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Select Employees (Multiple)
                  </label>
                  
                  {/* Custom Multi-Select Employee Dropdown */}
                  <div className="relative multi-alloc-employee-dropdown-container">
                    {/* Input Field with Selected Tags */}
                    <div 
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[40px] cursor-pointer flex flex-wrap items-center gap-1"
                      onClick={() => setShowMultiAllocEmployeeDropdown(!showMultiAllocEmployeeDropdown)}
                    >
                      {multiAllocCertificateForm.emp_ids.length > 0 ? (
                        <>
                          {getSelectedMultiAllocEmployeeNames().map((name, index) => {
                            const empId = multiAllocCertificateForm.emp_ids[index]
                            return (
                              <span
                                key={empId}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full"
                              >
                                {name}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    removeSelectedMultiAllocEmployee(empId)
                                  }}
                                  className="text-green-600 hover:text-green-800"
                                >
                                  ×
                                </button>
                              </span>
                            )
                          })}
                        </>
                      ) : (
                        <span className="text-slate-400">Select employees...</span>
                      )}
                      <svg 
                        className={`w-4 h-4 ml-auto transition-transform duration-200 ${showMultiAllocEmployeeDropdown ? 'rotate-180' : ''}`} 
                        fill="none" 
                        stroke="currentColor" 
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                      </svg>
                    </div>

                    {/* Dropdown Panel */}
                    {showMultiAllocEmployeeDropdown && (
                      <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-64 overflow-hidden">
                        {/* Search Bar */}
                        <div className="p-3 border-b border-slate-200">
                          <div className="relative">
                            <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                            </svg>
                            <input
                              type="text"
                              placeholder="Filter employees..."
                              value={multiAllocEmployeeSearchTerm}
                              onChange={(e) => setMultiAllocEmployeeSearchTerm(e.target.value)}
                              className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                              onClick={(e) => e.stopPropagation()}
                            />
                          </div>
                        </div>

                        {/* Employee List */}
                        <div className="max-h-48 overflow-y-auto">
                          {filteredEmployeesForMultiAllocCert.length > 0 ? (
                            filteredEmployeesForMultiAllocCert.map(emp => (
                              <div
                                key={emp.id}
                                className="flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleMultiAllocEmployeeToggle(emp.id)
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={multiAllocCertificateForm.emp_ids.includes(emp.id)}
                                  onChange={() => {}} // Handled by parent onClick
                                  className="w-4 h-4 text-green-600 border-slate-300 rounded focus:ring-green-500"
                                />
                                <div className="flex-1">
                                  <div className="text-sm font-medium text-slate-900">
                                    {emp.first_name} {emp.last_name}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {emp.designation}
                                  </div>
                                </div>
                              </div>
                            ))
                          ) : (
                            <div className="p-3 text-sm text-slate-500 text-center">
                              No employees found
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  
                  {multiAllocCertificateForm.emp_ids.length > 0 && (
                    <p className="text-xs text-slate-500 mt-1">
                      {multiAllocCertificateForm.emp_ids.length} employee(s) selected
                    </p>
                  )}
                </div>
                
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Certificate
                  </label>
                  
                  {/* Custom Searchable Certificate Dropdown */}
                  <div className="relative multi-alloc-certificate-dropdown-container">
                    {/* Input Field */}
                    <div 
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[40px] cursor-pointer flex items-center"
                      onClick={() => setShowMultiAllocCertificateDropdown(!showMultiAllocCertificateDropdown)}
                    >
                      <span className={multiAllocCertificateForm.certificate_id ? "text-slate-900" : "text-slate-400"}>
                        {multiAllocCertificateForm.certificate_id ? getSelectedMultiAllocCertificateName() : "Select Certificate"}
                      </span>
                      <svg 
                        className={`w-4 h-4 ml-auto transition-transform duration-200 ${showMultiAllocCertificateDropdown ? 'rotate-180' : ''}`} 
                        fill="none" 
                        stroke="currentColor" 
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                      </svg>
                    </div>

                    {/* Dropdown Panel */}
                    {showMultiAllocCertificateDropdown && (
                      <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-64 overflow-hidden">
                        {/* Search Bar */}
                        <div className="p-3 border-b border-slate-200">
                          <div className="relative">
                            <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                            </svg>
                            <input
                              type="text"
                              placeholder="Filter certificates..."
                              value={multiAllocCertificateSearchTerm}
                              onChange={(e) => setMultiAllocCertificateSearchTerm(e.target.value)}
                              className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                              onClick={(e) => e.stopPropagation()}
                            />
                          </div>
                        </div>

                        {/* Certificate List */}
                        <div className="max-h-48 overflow-y-auto">
                          {filteredCertificatesForMultiAlloc.length > 0 ? (
                            filteredCertificatesForMultiAlloc.map(certificate => (
                              <div
                                key={certificate.certificate_id}
                                className="flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleMultiAllocCertificateSelect(certificate.certificate_id)
                                }}
                              >
                                <div className="flex-1">
                                  <div className="text-sm font-medium text-slate-900">
                                    {certificate.certificate_name}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {certificate.certificate_category}
                                  </div>
                                </div>
                              </div>
                            ))
                          ) : (
                            <div className="p-3 text-sm text-slate-500 text-center">
                              No certificates found
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Status
                  </label>
                  <select
                    value={multiAllocCertificateForm.status}
                    onChange={(e) => setMultiAllocCertificateForm({...multiAllocCertificateForm, status: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="Not Started">Not Started</option>
                    <option value="In-Progress">In-Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                
                {/* Only show Start Date and Expiry Date when status is not "Not Started" */}
                {multiAllocCertificateForm.status !== 'Not Started' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={multiAllocCertificateForm.start_date}
                        onChange={(e) => setMultiAllocCertificateForm({...multiAllocCertificateForm, start_date: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        {multiAllocCertificateForm.status === 'In-Progress' ? 'End Date' : 'Expiry Date'}
                      </label>
                      <input
                        type="date"
                        value={multiAllocCertificateForm.expiry_date}
                        onChange={(e) => setMultiAllocCertificateForm({...multiAllocCertificateForm, expiry_date: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                )}

                <div className="flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMultiAllocCertificateModal(false)
                      setError(null)
                      setIsCreatingMultiAllocCertificate(false)
                      setMultiAllocEmployeeSearchTerm('')
                      setShowMultiAllocEmployeeDropdown(false)
                      setMultiAllocCertificateSearchTerm('')
                      setShowMultiAllocCertificateDropdown(false)
                    }}
                    className="px-4 py-2 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingMultiAllocCertificate}
                    className={`px-4 py-2 text-white rounded-lg flex items-center gap-2 ${
                      isCreatingMultiAllocCertificate
                        ? 'bg-green-400 cursor-not-allowed'
                        : 'bg-green-600 hover:bg-green-700'
                    }`}
                  >
                    {isCreatingMultiAllocCertificate && (
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    )}
                    {isCreatingMultiAllocCertificate ? 'Creating...' : 'Create'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

export default Skills