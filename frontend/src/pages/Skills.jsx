import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import Header from '../components/Header.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import apiClient, { uploadFile } from '../utils/auth.js'

const Skills = () => {
  const { user } = useAuth()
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
  
  // Tab state
  const [activeTab, setActiveTab] = useState('skills-management')
  
  // Skills Management tab states
  const [skillSearchTerm, setSkillSearchTerm] = useState('')
  const [parentSkillFilter, setParentSkillFilter] = useState('All Categories')
  const [viewMode, setViewMode] = useState('grid') // 'grid' or 'list'
  
  // Certificate Management tab states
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
  const [showCertificateUploadModal, setShowCertificateUploadModal] = useState(false)
  const [showCertificateViewModal, setShowCertificateViewModal] = useState(false)
  const [showCertificateManagementModal, setShowCertificateManagementModal] = useState(false)
  const [editingSkill, setEditingSkill] = useState(null)
  const [editingEmployeeSkill, setEditingEmployeeSkill] = useState(null)
  const [editingCertificate, setEditingCertificate] = useState(null)
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [selectedSkill, setSelectedSkill] = useState(null)
  const [selectedEmployeeForCert, setSelectedEmployeeForCert] = useState(null)
  
  // Loading states
  const [isCreatingSkill, setIsCreatingSkill] = useState(false)
  const [isUpdatingSkill, setIsUpdatingSkill] = useState(false)
  const [isCreatingEmployeeSkill, setIsCreatingEmployeeSkill] = useState(false)
  const [isUpdatingEmployeeSkill, setIsUpdatingEmployeeSkill] = useState(false)
  const [isDeletingEmployeeSkill, setIsDeletingEmployeeSkill] = useState(false)
  const [isUploadingCertificate, setIsUploadingCertificate] = useState(false)
  const [isDeletingCertificate, setIsDeletingCertificate] = useState(false)
  const [isDownloadingCertificate, setIsDownloadingCertificate] = useState(false)
  const [isCreatingCertificate, setIsCreatingCertificate] = useState(false)
  const [isUpdatingCertificate, setIsUpdatingCertificate] = useState(false)
  const [isUpdatingCertificateSelection, setIsUpdatingCertificateSelection] = useState({})
  const [uploadProgress, setUploadProgress] = useState(0)
  
  
  // Form states
  const [skillForm, setSkillForm] = useState({
    skill_name: '',
    skill_category: 'Hard Skill',
    parent_skill: ''
  })
  const [employeeSkillForm, setEmployeeSkillForm] = useState({
    emp_id: '',
    skill_id: '',
    proficiency_level: 'Beginner',
    certified: false,
    certification_name: '',
    certification_file: null,
    last_assessed: '',
    selected_certification: '',
    custom_certification_name: ''
  })
  
  // Certificate form state
  const [certificateForm, setCertificateForm] = useState({
    certificate_name: '',
    certificate_file: null,
    certificate_url: '',
    selected_skill: '',
    custom_certificate_name: ''
  })
  
  // Certificate management form state
  const [certificateManagementForm, setCertificateManagementForm] = useState({
    certificate_name: '',
    certificate_category: 'Web Development',
    difficulty_level: 'Easy',
    issued_by: ''
  })
  
  // Certificates state - loaded from API
  const [certificates, setCertificates] = useState([])
  
  // Employee certificates state for matrix
  const [employeeCertificates, setEmployeeCertificates] = useState({})
  const [employeeCertificateAssignments, setEmployeeCertificateAssignments] = useState([])
  
  // Helper function to get the full certificate URL
  const getCertificateUrl = (certificateUrl) => {
    // If it's already a full URL (Google Cloud Storage), return as is
    if (certificateUrl.startsWith('http://') || certificateUrl.startsWith('https://')) {
      return certificateUrl
    }
    // Otherwise, construct the backend URL for local files
    const baseUrl = import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:5000'
    return `${baseUrl}${certificateUrl}`
  }

  useEffect(() => {
    if (user) {
      fetchData()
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
        setEmployeeCertificateAssignments(assignments)
        
        // Convert assignments to the format expected by the matrix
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
      
      // If no parent skill is selected, assign to "Others" category
      const skillData = {
        ...skillForm,
        parent_skill: skillForm.parent_skill || 'Others'
      }
      
      const response = await apiClient.post('/api/skills', skillData)
      setSkills([...skills, response.data.skill])
      setSkillForm({ skill_name: '', skill_category: 'Hard Skill', parent_skill: '' })
      setShowSkillModal(false)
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
      
      // If no parent skill is selected, assign to "Others" category
      const skillData = {
        ...skillForm,
        parent_skill: skillForm.parent_skill || 'Others'
      }
      
      const response = await apiClient.put(`/api/skills/${editingSkill.skill_id}`, skillData)
      setSkills(skills.map(skill => 
        skill.skill_id === editingSkill.skill_id ? response.data.skill : skill
      ))
      setEditingSkill(null)
      setSkillForm({ skill_name: '', skill_category: 'Hard Skill', parent_skill: '' })
      setShowSkillModal(false)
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
      } catch (err) {
        console.error('Error deleting skill:', err)
        setError('Failed to delete skill')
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
      
      console.log('Sending certificate data:', certificateManagementForm)
      const response = await apiClient.post('/api/certificates/management', certificateManagementForm)
      setCertificates([...certificates, response.data.certificate])
      setCertificateManagementForm({
        certificate_name: '',
        certificate_category: 'Web Development',
        difficulty_level: 'Easy',
        issued_by: ''
      })
      setShowCertificateManagementModal(false)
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
      
      const response = await apiClient.put(`/api/certificates/management/${editingCertificate.certificate_id}`, certificateManagementForm)
      setCertificates(certificates.map(cert => 
        cert.certificate_id === editingCertificate.certificate_id ? response.data.certificate : cert
      ))
      setEditingCertificate(null)
      setCertificateManagementForm({
        certificate_name: '',
        certificate_category: 'Web Development',
        difficulty_level: 'Easy',
        issued_by: ''
      })
      setShowCertificateManagementModal(false)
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
      } catch (err) {
        console.error('Error deleting certificate:', err)
        setError('Failed to delete certificate')
      }
    }
  }

  // Handle certificate selection in matrix
  const handleCertificateSelection = async (employeeId, certificateId, isSelected) => {
    const loadingKey = `${employeeId}-${certificateId}`
    
    try {
      // Set loading state for this specific checkbox
      setIsUpdatingCertificateSelection(prev => ({
        ...prev,
        [loadingKey]: true
      }))
      
      if (isSelected) {
        // Assign certificate
        await apiClient.post('/api/certificates/employee-certificates', {
          emp_id: employeeId,
          certificate_id: certificateId
        })
      } else {
        // Unassign certificate
        await apiClient.delete(`/api/certificates/employee-certificates/${employeeId}/${certificateId}`)
      }
      
      // Update local state
      setEmployeeCertificates(prev => ({
        ...prev,
        [employeeId]: {
          ...prev[employeeId],
          [certificateId]: isSelected
        }
      }))
      
      console.log(`Certificate ${certificateId} ${isSelected ? 'assigned to' : 'unassigned from'} employee ${employeeId}`)
    } catch (error) {
      console.error('Error updating certificate assignment:', error)
      // Revert the checkbox state on error
      setEmployeeCertificates(prev => ({
        ...prev,
        [employeeId]: {
          ...prev[employeeId],
          [certificateId]: !isSelected
        }
      }))
    } finally {
      // Clear loading state
      setIsUpdatingCertificateSelection(prev => ({
        ...prev,
        [loadingKey]: false
      }))
    }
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
      
      // Prepare data for API (exclude file data)
      const skillData = {
        emp_id: parseInt(employeeSkillForm.emp_id),
        skill_id: parseInt(employeeSkillForm.skill_id),
        proficiency_level: employeeSkillForm.proficiency_level,
        certified: Boolean(employeeSkillForm.certified),
        certification_name: certificationName || null,
        last_assessed: employeeSkillForm.last_assessed || null
      }
      
      console.log('Sending employee skill data:', skillData)
      console.log('Available employees:', employees.map(e => ({id: e.id, name: `${e.first_name} ${e.last_name}`})))
      console.log('Available skills:', skills.map(s => ({id: s.skill_id, name: s.skill_name})))
      const response = await apiClient.post('/api/employee-skills', skillData)
      console.log('Employee skill created successfully:', response.data)
      
      // Add the new employee skill to the state
      setEmployeeSkills([...employeeSkills, response.data.employee_skill])
      
      // If certified and has certificate file, upload it separately
      if (employeeSkillForm.certified && employeeSkillForm.certification_file && certificationName) {
        try {
          const formData = new FormData()
          formData.append('emp_id', employeeSkillForm.emp_id)
          formData.append('certificate_name', certificationName)
          formData.append('certificate_file', employeeSkillForm.certification_file)
          
          const certResponse = await uploadFile('/api/certificates', formData)
          
          setCertificates([...certificates, certResponse.data.certificate])
        } catch (certErr) {
          console.error('Error uploading certificate:', certErr)
          // Don't fail the whole operation if certificate upload fails
        }
      }
      
      setEmployeeSkillForm({
        emp_id: '',
        skill_id: '',
        proficiency_level: 'Beginner',
        certified: false,
        certification_name: '',
        certification_file: null,
        last_assessed: '',
        selected_certification: '',
        custom_certification_name: ''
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
      
      // Prepare data for API (exclude file data)
      const skillData = {
        emp_id: parseInt(employeeSkillForm.emp_id),
        skill_id: parseInt(employeeSkillForm.skill_id),
        proficiency_level: employeeSkillForm.proficiency_level,
        certified: Boolean(employeeSkillForm.certified),
        certification_name: certificationName || null,
        last_assessed: employeeSkillForm.last_assessed || null
      }
      
      const response = await apiClient.put(`/api/employee-skills/${editingEmployeeSkill.employee_skill_id}`, skillData)
      setEmployeeSkills(employeeSkills.map(es => 
        es.employee_skill_id === editingEmployeeSkill.employee_skill_id ? response.data.employee_skill : es
      ))
      
      // If certified and has certificate file, upload it separately
      if (employeeSkillForm.certified && employeeSkillForm.certification_file && certificationName) {
        try {
          const formData = new FormData()
          formData.append('emp_id', employeeSkillForm.emp_id)
          formData.append('certificate_name', certificationName)
          formData.append('certificate_file', employeeSkillForm.certification_file)
          
          const certResponse = await uploadFile('/api/certificates', formData)
          
          setCertificates([...certificates, certResponse.data.certificate])
        } catch (certErr) {
          console.error('Error uploading certificate:', certErr)
          // Don't fail the whole operation if certificate upload fails
        }
      }
      
      setEditingEmployeeSkill(null)
      setEmployeeSkillForm({
        emp_id: '',
        skill_id: '',
        proficiency_level: 'Beginner',
        certified: false,
        certification_name: '',
        certification_file: null,
        last_assessed: '',
        selected_certification: '',
        custom_certification_name: ''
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

  // Get employee skill for a specific employee and skill
  const getEmployeeSkill = (employeeId, skillId) => {
    return employeeSkills.find(es => es.emp_id === employeeId && es.skill_id === skillId)
  }

  // Handle accordion toggle for skill categories
  const toggleAccordion = (category) => {
    setAccordionState(prev => ({
      ...prev,
      [category]: !prev[category]
    }))
  }

  // Certificate handlers
  const handleUploadCertificate = (employee) => {
    setSelectedEmployeeForCert(employee)
    setCertificateForm({
      certificate_name: '',
      certificate_file: null,
      certificate_url: '',
      selected_skill: '',
      custom_certificate_name: ''
    })
    setError(null) // Clear any previous errors
    setIsUploadingCertificate(false) // Reset loading state
    setShowCertificateUploadModal(true)
  }

  const handleViewCertificates = (employee) => {
    setSelectedEmployeeForCert(employee)
    setCertificateSearchTerm('') // Clear search when opening modal
    setShowCertificateViewModal(true)
  }

  const handleCertificateUpload = async (e) => {
    e.preventDefault()
    if (isUploadingCertificate) return // Prevent multiple submissions
    
    try {
      setIsUploadingCertificate(true)
      setError(null) // Clear any previous errors
      setUploadProgress(0) // Reset progress
      
      // Determine the certificate name based on selection
      const certificateName = certificateForm.selected_skill === 'Others' 
        ? certificateForm.custom_certificate_name 
        : certificateForm.selected_skill
      
      if (!certificateForm.certificate_file) {
        setError('Please select a file to upload')
        setIsUploadingCertificate(false)
        return
      }
      
      // Check file size (10MB limit)
      const maxSize = 10 * 1024 * 1024 // 10MB in bytes
      if (certificateForm.certificate_file.size > maxSize) {
        setError('File size too large. Please select a file smaller than 10MB.')
        setIsUploadingCertificate(false)
        return
      }
      
      // Create FormData for file upload
      const formData = new FormData()
      formData.append('emp_id', selectedEmployeeForCert.id)
      formData.append('certificate_name', certificateName)
      formData.append('certificate_file', certificateForm.certificate_file)
      
      // Upload certificate to API with progress tracking
      const response = await uploadFile('/api/certificates', formData, (progressEvent) => {
        const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total)
        setUploadProgress(percentCompleted)
      })
      
      // Add new certificate to state
      setCertificates([...certificates, response.data.certificate])
      
      setCertificateForm({
        certificate_name: '',
        certificate_file: null,
        certificate_url: '',
        selected_skill: '',
        custom_certificate_name: ''
      })
      setShowCertificateUploadModal(false)
      setUploadProgress(0) // Reset progress
    } catch (err) {
      console.error('Error uploading certificate:', err)
      let errorMessage = 'Failed to upload certificate'
      
      if (err.code === 'ECONNABORTED') {
        errorMessage = 'Upload timeout. Please try again with a smaller file or check your connection.'
      } else if (err.response?.data?.error) {
        errorMessage = err.response.data.error
      } else if (err.message) {
        errorMessage = err.message
      }
      
      setError(errorMessage)
      setUploadProgress(0) // Reset progress on error
    } finally {
      setIsUploadingCertificate(false)
    }
  }

  const handleFileChange = (e) => {
    const file = e.target.files[0]
    setCertificateForm({
      ...certificateForm,
      certificate_file: file
    })
    
    // Clear any previous file size errors
    if (file && file.size > 10 * 1024 * 1024) {
      setError('File size too large. Please select a file smaller than 10MB.')
    } else {
      setError(null)
    }
  }

  const handleEmployeeSkillFileChange = (e) => {
    const file = e.target.files[0]
    setEmployeeSkillForm({
      ...employeeSkillForm,
      certification_file: file
    })
  }

  // Get certificates for a specific employee
  const getEmployeeCertificates = (employeeId) => {
    return certificates.filter(cert => cert.emp_id === employeeId)
  }

  // Delete certificate handler
  const handleDeleteCertificate = async (certificateId) => {
    if (isDeletingCertificate) return // Prevent multiple submissions
    
    if (window.confirm('Are you sure you want to delete this certificate?')) {
      try {
        setIsDeletingCertificate(true)
        setError(null) // Clear any previous errors
        
        await apiClient.delete(`/api/certificates/${certificateId}`)
        setCertificates(certificates.filter(cert => cert.certificate_id !== certificateId))
      } catch (err) {
        console.error('Error deleting certificate:', err)
        const errorMessage = err.response?.data?.error || err.message || 'Failed to delete certificate'
        setError(errorMessage)
      } finally {
        setIsDeletingCertificate(false)
      }
    }
  }

  // Download certificate handler
  const handleDownloadCertificate = async (certificate) => {
    if (isDownloadingCertificate) return // Prevent multiple downloads
    
    try {
      setIsDownloadingCertificate(true)
      setError(null) // Clear any previous errors
      
      // Use the backend download endpoint
      const response = await apiClient.get(`/api/certificates/${certificate.certificate_id}/download`, {
        responseType: 'blob'
      })
      
      // Create blob URL and trigger download
      const blob = new Blob([response.data])
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      
      // Use stored file extension or extract from URL as fallback
      let fileExtension = '.pdf' // default
      
      if (certificate.file_extension) {
        fileExtension = `.${certificate.file_extension}`
      } else {
        // Fallback: try to extract extension from URL
        const url = certificate.certificate_url
        if (url.includes('.')) {
          const urlParts = url.split('.')
          const extension = urlParts[urlParts.length - 1].toLowerCase()
          // Check if it's a valid file extension
          if (['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx'].includes(extension)) {
            fileExtension = `.${extension}`
          }
        }
      }
      
      link.download = `${certificate.certificate_name}${fileExtension}`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      
    } catch (err) {
      console.error('Error downloading certificate:', err)
      const errorMessage = err.response?.data?.error || err.message || 'Failed to download certificate'
      setError(errorMessage)
    } finally {
      setIsDownloadingCertificate(false)
    }
  }

  // Filter certificates based on search term
  const getFilteredCertificates = (employeeId) => {
    const employeeCerts = getEmployeeCertificates(employeeId)
    if (!certificateSearchTerm.trim()) {
      return employeeCerts
    }
    return employeeCerts.filter(cert => 
      cert.certificate_name.toLowerCase().includes(certificateSearchTerm.toLowerCase())
    )
  }

  // Handle cell click in the matrix
  const handleCellClick = (employee, skill) => {
    setSelectedEmployee(employee)
    setSelectedSkill(skill)
    setError(null) // Clear any previous errors
    const existingEmployeeSkill = getEmployeeSkill(employee.id, skill.skill_id)
    
    if (existingEmployeeSkill) {
      setEditingEmployeeSkill(existingEmployeeSkill)
      setEmployeeSkillForm({
        emp_id: existingEmployeeSkill.emp_id,
        skill_id: existingEmployeeSkill.skill_id,
        proficiency_level: existingEmployeeSkill.proficiency_level,
        certified: existingEmployeeSkill.certified,
        certification_name: existingEmployeeSkill.certification_name || '',
        certification_file: null,
        last_assessed: existingEmployeeSkill.last_assessed || '',
        selected_certification: existingEmployeeSkill.certification_name || '',
        custom_certification_name: ''
      })
    } else {
      setEditingEmployeeSkill(null)
      setEmployeeSkillForm({
        emp_id: employee.id,
        skill_id: skill.skill_id,
        proficiency_level: 'Beginner',
        certified: false,
        certification_name: '',
        certification_file: null,
        last_assessed: '',
        selected_certification: '',
        custom_certification_name: ''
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
    setSearchTerm('')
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
    
    // Filter by selected certificate - show only employees who have the selected certificate (checked box)
    let matchesSelectedCertificate = true
    if (certificatesFilter !== 'All Certificates') {
      // Find the certificate by name
      const selectedCertificate = certificates.find(cert => cert.certificate_name === certificatesFilter)
      
      if (selectedCertificate) {
        // Check if employee has this certificate assigned (checked box in matrix)
        matchesSelectedCertificate = employeeCertificates[employee.id]?.[selectedCertificate.certificate_id] || false
      } else {
        // If certificate not found, don't show any employees
        matchesSelectedCertificate = false
      }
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
    
    return matchesSearch && matchesDepartment && matchesCertificate && matchesSkillLevel && matchesSelectedSkill && matchesSelectedCertificate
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
                <button 
                  onClick={() => {
                    setEditingSkill(null)
                    setSkillForm({ skill_name: '', skill_category: 'Hard Skill', parent_skill: '' })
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
              </div>
              
              {/* Search and Filter Controls */}
              <div className="mb-6 space-y-4">
                <div className="flex flex-col gap-4">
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
                        <option value="Web Development">Web Development</option>
                        <option value="Backend Development">Backend Development</option>
                    <option value="Mobile Development">Mobile Development</option>
                    <option value="Database Management">Database Management</option>
                    <option value="Elastic">Elastic</option>
                    <option value="Networking">Networking</option>
                    <option value="Security">Security</option>
                    <option value="Cloud Technologies">Cloud Technologies</option>
                    <option value="AI/ML">AI/ML</option>
                    <option value="Data Engineering">Data Engineering</option>
                    <option value="Data Science">Data Science</option>
                    <option value="Blockchain">Blockchain</option>
                    <option value="Cybersecurity">Cybersecurity</option>
                    <option value="Game Development">Game Development</option>
                    <option value="Blockchain">Blockchain</option>
                    <option value="Data Engineering">Data Engineering</option>
                    <option value="Data Visualization">Data Visualization</option>
                    <option value="Soft Skills">Soft Skills</option>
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
                            <button
                            onClick={() => {
                              setEditingSkill(skill)
                          setSkillForm({
                            skill_name: skill.skill_name,
                            skill_category: skill.skill_category,
                            parent_skill: skill.parent_skill || ''
                          })
                              setIsCreatingSkill(false)
                              setIsUpdatingSkill(false)
                              setShowSkillModal(true)
                            }}
                              className="text-blue-600 hover:text-blue-800 text-sm"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteSkill(skill.skill_id)}
                              className="text-red-600 hover:text-red-800 text-sm ml-2"
                            >
                              Delete
                            </button>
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
                            <button
                              onClick={() => {
                                setEditingSkill(skill)
                                setSkillForm({
                                  skill_name: skill.skill_name,
                                  skill_category: skill.skill_category,
                                  parent_skill: skill.parent_skill || ''
                                })
                                setIsCreatingSkill(false)
                                setIsUpdatingSkill(false)
                                setShowSkillModal(true)
                              }}
                              className="px-3 py-1 text-blue-600 hover:text-blue-800 text-sm border border-blue-200 rounded hover:bg-blue-50"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteSkill(skill.skill_id)}
                              className="px-3 py-1 text-red-600 hover:text-red-800 text-sm border border-red-200 rounded hover:bg-red-50"
                            >
                              Delete
                            </button>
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
                <button 
                  onClick={() => {
                    setEditingCertificate(null)
                    setCertificateManagementForm({
                      certificate_name: '',
                      certificate_category: 'Web Development',
                      difficulty_level: 'Easy',
                      issued_by: '',
                      certificate_number: '',
                      issue_date: '',
                      expiry_date: ''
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
              </div>
              
              {/* Search and Filter Controls */}
              <div className="mb-6 space-y-4">
                <div className="flex flex-col gap-4">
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
                        <option value="Web Development">Web Development</option>
                        <option value="Backend Development">Backend Development</option>
                        <option value="Mobile Development">Mobile Development</option>
                        <option value="Database Management">Database Management</option>
                        <option value="Elastic">Elastic</option>
                        <option value="Networking">Networking</option>
                        <option value="Security">Security</option>
                        <option value="Cloud Technologies">Cloud Technologies</option>
                        <option value="AI/ML">AI/ML</option>
                        <option value="Data Science">Data Science</option>
                        <option value="Blockchain">Blockchain</option>
                        <option value="Cybersecurity">Cybersecurity</option>
                        <option value="Game Development">Game Development</option>
                        <option value="Data Engineering">Data Engineering</option>
                        <option value="Data Visualization">Data Visualization</option>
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
                            <button
                              onClick={() => {
                                setEditingCertificate(certificate)
                                setCertificateManagementForm({
                                  certificate_name: certificate.certificate_name,
                                  certificate_category: certificate.certificate_category || 'Web Development',
                                  difficulty_level: certificate.difficulty_level || 'Easy',
                                  issued_by: certificate.issued_by || '',
                                  certificate_number: certificate.certificate_number || '',
                                  issue_date: certificate.issue_date || '',
                                  expiry_date: certificate.expiry_date || '',
                                })
                                setIsCreatingCertificate(false)
                                setIsUpdatingCertificate(false)
                                setShowCertificateManagementModal(true)
                              }}
                              className="text-blue-600 hover:text-blue-800 text-sm"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteCertificateManagement(certificate.certificate_id)}
                              className="text-red-600 hover:text-red-800 text-sm ml-2"
                            >
                              Delete
                            </button>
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
                            {certificate.issued_by ? `by ${certificate.issued_by}` : 'No issuer'}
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
                                {certificate.issued_by ? `by ${certificate.issued_by}` : 'No issuer'}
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
                            <button
                              onClick={() => {
                                setEditingCertificate(certificate)
                                setCertificateManagementForm({
                                  certificate_name: certificate.certificate_name,
                                  certificate_category: certificate.certificate_category || 'Web Development',
                                  difficulty_level: certificate.difficulty_level || 'Easy',
                                  issued_by: certificate.issued_by || '',
                                  certificate_number: certificate.certificate_number || '',
                                  issue_date: certificate.issue_date || '',
                                  expiry_date: certificate.expiry_date || '',
                                })
                                setIsCreatingCertificate(false)
                                setIsUpdatingCertificate(false)
                                setShowCertificateManagementModal(true)
                              }}
                              className="px-3 py-1 text-blue-600 hover:text-blue-800 text-sm border border-blue-200 rounded hover:bg-blue-50"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteCertificateManagement(certificate.certificate_id)}
                              className="px-3 py-1 text-red-600 hover:text-red-800 text-sm border border-red-200 rounded hover:bg-red-50"
                            >
                              Delete
                            </button>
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
            {/* Search and Primary Filters */}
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
              
              {/* Action Buttons - Mobile First */}
              <div className="flex gap-2 flex-wrap">
                <button className="px-3 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition-all duration-200 flex items-center gap-2 flex-1 sm:flex-none justify-center">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                  </svg>
                  <span className="hidden sm:inline">Export</span>
                </button>
                <button className="px-3 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition-all duration-200 flex items-center gap-2 flex-1 sm:flex-none justify-center">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10"/>
                  </svg>
                  <span className="hidden sm:inline">Import</span>
                </button>
                <button 
                  onClick={() => {
                    setEditingSkill(null)
                    setSkillForm({ skill_name: '', skill_category: 'Hard Skill', parent_skill: '' })
                    setShowSkillModal(true)
                  }}
                  className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-all duration-200 flex items-center gap-2 flex-1 sm:flex-none justify-center"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                  </svg>
                  <span className="hidden sm:inline">Add Skill</span>
                </button>
              </div>
            </div>
            
            {/* Filter Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 relative" style={{ zIndex: 100000 }}>
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
              >
                {departments.map(dept => (
                  <option key={dept} value={dept}>{dept}</option>
                ))}
              </select>
              
              <select
                value={skillLevelFilter}
                onChange={(e) => setSkillLevelFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
              >
                <option value="All Categories">All Categories</option>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert</option>
              </select>
              
              {/* Skills Single-Select Filter */}
              <select
                value={skillsFilter}
                onChange={(e) => setSkillsFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
              >
                <option value="All Skills">All Skills</option>
                {skills.map(skill => (
                  <option key={skill.skill_id} value={skill.skill_name}>{skill.skill_name}</option>
                ))}
              </select>
              
              {/* Certificates Single-Select Filter */}
              <select
                value={certificatesFilter}
                onChange={(e) => setCertificatesFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
              >
                <option value="All Certificates">All Certificates</option>
                {certificates.map(certificate => (
                  <option key={certificate.certificate_id} value={certificate.certificate_name}>
                    {certificate.certificate_name}
                  </option>
                ))}
              </select>
            </div>
            
            {/* Clear Filters Button */}
            {(departmentFilter !== 'All Departments' || 
              categoryFilter !== 'All Categories' || 
              skillLevelFilter !== 'All Categories' || 
              certificateFilter !== 'All Skills' || 
              skillsFilter !== 'All Skills' ||
              certificatesFilter !== 'All Certificates' ||
              searchTerm.trim()) && (
              <div className="flex justify-center mt-3">
                <button
                  onClick={clearAllFilters}
                  className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-200 transition-all duration-200 flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                  Clear All Filters
                </button>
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
                  {(categoryFilter === 'All Categories' || categoryFilter === 'Hard Skill') && filteredSkills.filter(s => s.skill_category === 'Hard Skill').length > 0 && (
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
                      {accordionState.hardSkills && filteredSkills.filter(s => s.skill_category === 'Hard Skill').map(skill => (
                        <th key={skill.skill_id} className="bg-slate-50 border border-slate-200 p-1 sm:p-2 text-center font-semibold text-slate-900 min-w-16 sm:min-w-24">
                          <div className="text-xs sm:text-sm max-w-16 sm:max-w-24 overflow-hidden whitespace-nowrap hover:overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
                            {skill.skill_name}
                          </div>
                        </th>
                      ))}
                    </>
                  )}
                  
                  {/* Soft Skills Category Header */}
                  {(categoryFilter === 'All Categories' || categoryFilter === 'Soft Skill') && filteredSkills.filter(s => s.skill_category === 'Soft Skill').length > 0 && (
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
                      {accordionState.softSkills && filteredSkills.filter(s => s.skill_category === 'Soft Skill').map(skill => (
                        <th key={skill.skill_id} className="bg-slate-50 border border-slate-200 p-1 sm:p-2 text-center font-semibold text-slate-900 min-w-16 sm:min-w-24">
                          <div className="text-xs sm:text-sm max-w-16 sm:max-w-24 overflow-hidden whitespace-nowrap hover:overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
                            {skill.skill_name}
                          </div>
                        </th>
                      ))}
                    </>
                  )}
                  
                  {/* Certificates List Category Header */}
                  {(categoryFilter === 'All Categories' || categoryFilter === 'Certification') && certificates.length > 0 && (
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
                      {accordionState.certificatesList && certificates.map(certificate => (
                        <th key={certificate.certificate_id} className="bg-slate-50 border border-slate-200 p-1 sm:p-2 text-center font-semibold text-slate-900 min-w-16 sm:min-w-24">
                          <div className="text-xs sm:text-sm max-w-16 sm:max-w-24 overflow-hidden whitespace-nowrap hover:overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
                            {certificate.certificate_name}
                          </div>
                        </th>
                      ))}
                    </>
                  )}
                  
                  {/* Certifications Actions Column */}
                  <th className="bg-slate-100 border border-slate-200 p-1 sm:p-2 text-center font-bold text-slate-700 text-xs uppercase tracking-wider min-w-20 sm:min-w-32">
                    <span className="hidden sm:inline">Actions</span>
                    <span className="sm:hidden">Act</span>
                  </th>
                  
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
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Hard Skill') && filteredSkills.filter(s => s.skill_category === 'Hard Skill').length > 0 && (
                      <td className="bg-slate-200 border border-slate-200"></td>
                    )}
                    
                    {/* Hard Skills Cells */}
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Hard Skill') && accordionState.hardSkills && filteredSkills.filter(s => s.skill_category === 'Hard Skill').map(skill => {
                      const employeeSkill = getEmployeeSkill(employee.id, skill.skill_id)
                      return (
                        <td 
                          key={skill.skill_id} 
                          onClick={() => handleCellClick(employee, skill)}
                          className="border border-slate-200 p-1 sm:p-2 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-all duration-200 group min-w-16 sm:min-w-24"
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
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Soft Skill') && filteredSkills.filter(s => s.skill_category === 'Soft Skill').length > 0 && (
                      <td className="bg-slate-200 border border-slate-200"></td>
                    )}
                    
                    {/* Soft Skills Cells */}
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Soft Skill') && accordionState.softSkills && filteredSkills.filter(s => s.skill_category === 'Soft Skill').map(skill => {
                      const employeeSkill = getEmployeeSkill(employee.id, skill.skill_id)
                      return (
                        <td 
                          key={skill.skill_id} 
                          onClick={() => handleCellClick(employee, skill)}
                          className="border border-slate-200 p-1 sm:p-2 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-all duration-200 group min-w-16 sm:min-w-24"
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
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Certification') && certificates.length > 0 && (
                      <td className="bg-slate-200 border border-slate-200"></td>
                    )}
                    
                    {/* Certificates List Cells */}
                    {(categoryFilter === 'All Categories' || categoryFilter === 'Certification') && accordionState.certificatesList && certificates.map(certificate => {
                      const isSelected = employeeCertificates[employee.id]?.[certificate.certificate_id] || false
                      const loadingKey = `${employee.id}-${certificate.certificate_id}`
                      const isLoading = isUpdatingCertificateSelection[loadingKey] || false
                      
                      return (
                        <td 
                          key={certificate.certificate_id} 
                          className="border border-slate-200 p-1 sm:p-2 text-center hover:bg-blue-50 transition-all duration-200 group min-w-16 sm:min-w-24"
                        >
                          <div className="flex items-center justify-center">
                            {isLoading ? (
                              <div className="flex items-center justify-center">
                                <svg className="animate-spin h-4 w-4 text-blue-600" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                              </div>
                            ) : (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => handleCertificateSelection(employee.id, certificate.certificate_id, e.target.checked)}
                                className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-2"
                              />
                            )}
                          </div>
                        </td>
                      )
                    })}
                    
                    {/* Certificates Actions Cell */}
                    <td className="border border-slate-200 p-1 sm:p-2 bg-slate-50 text-center">
                      <div className="flex flex-col sm:flex-row gap-1 sm:gap-2 justify-center">
                        <button
                          onClick={() => handleUploadCertificate(employee)}
                          className="px-2 sm:px-3 py-1 bg-blue-600 text-white text-xs rounded-md hover:bg-blue-700 transition-colors duration-200 flex items-center gap-1 justify-center"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                          </svg>
                          <span className="hidden sm:inline">Upload</span>
                        </button>
                        <button
                          onClick={() => handleViewCertificates(employee)}
                          className="px-2 sm:px-3 py-1 bg-green-600 text-white text-xs rounded-md hover:bg-green-700 transition-colors duration-200 flex items-center gap-1 justify-center"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
                          </svg>
                          <span className="hidden sm:inline">View</span>
                        </button>
                      </div>
                    </td>
                    
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary Stats */}
          <div className="bg-slate-100 border-t-2 border-slate-300 p-4 sm:p-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-9 gap-3 sm:gap-6 text-center">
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
                <div className="text-lg sm:text-2xl font-bold text-blue-600 mb-1">{javaExperts}</div>
                <div className="text-xs sm:text-sm text-slate-600 font-semibold">Java Experts</div>
              </div>
              <div className="hover-lift">
                <div className="text-lg sm:text-2xl font-bold text-blue-600 mb-1">{teamLeads}</div>
                <div className="text-xs sm:text-sm text-slate-600 font-semibold">Team Leads</div>
              </div>
              <div className="hover-lift">
                <div className="text-lg sm:text-2xl font-bold text-blue-600 mb-1">{skillsCoverage}%</div>
                <div className="text-xs sm:text-sm text-slate-600 font-semibold">Skills Coverage</div>
              </div>
              <div className="hover-lift">
                <div className="text-lg sm:text-2xl font-bold text-blue-600 mb-1">{validCerts}</div>
                <div className="text-xs sm:text-sm text-slate-600 font-semibold">Valid Certs</div>
              </div>
              <div className="hover-lift">
                <div className="text-lg sm:text-2xl font-bold text-blue-600 mb-1">{skillsGaps}</div>
                <div className="text-xs sm:text-sm text-slate-600 font-semibold">Skills Gaps</div>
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
                    onChange={(e) => setSkillForm({...skillForm, parent_skill: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select Parent Category</option>
                    <option value="Web Development">Web Development</option>
                    <option value="Backend Development">Backend Development</option>
                    <option value="Mobile Development">Mobile Development</option>
                    <option value="Database Management">Database Management</option>
                    <option value="Elastic">Elastic</option>
                    <option value="Networking">Networking</option>
                    <option value="Security">Security</option>
                    <option value="Cloud Technologies">Cloud Technologies</option>
                    <option value="AI/ML">AI/ML</option>
                    <option value="Data Engineering">Data Engineering</option>
                    <option value="Data Science">Data Science</option>
                    <option value="Blockchain">Blockchain</option>
                    <option value="Cybersecurity">Cybersecurity</option>
                    <option value="Game Development">Game Development</option>
                    <option value="Blockchain">Blockchain</option>
                    <option value="Data Engineering">Data Engineering</option>
                    <option value="Data Visualization">Data Visualization</option>
                    <option value="Soft Skills">Soft Skills</option>
                    <option value="Others">Others</option>
                  </select>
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
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Skill
                    </label>
                    <select
                      value={employeeSkillForm.skill_id}
                      onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, skill_id: e.target.value})}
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
                        onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, certified: e.target.checked})}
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
                        Select Certification
                      </label>
                      <select
                        value={employeeSkillForm.selected_certification}
                        onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, selected_certification: e.target.value, certification_name: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        required
                      >
                        <option value="">Select a certification</option>
                        {skills.map(skill => (
                          <option key={skill.skill_id} value={skill.skill_name}>
                            {skill.skill_name}
                          </option>
                        ))}
                        <option value="Others">Others (Custom Certification)</option>
                      </select>
                    </div>
                    
                    {employeeSkillForm.selected_certification === 'Others' && (
                      <div className="mb-4">
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Certification Name
                        </label>
                        <input
                          type="text"
                          value={employeeSkillForm.custom_certification_name}
                          onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, custom_certification_name: e.target.value, certification_name: e.target.value})}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="e.g., AWS Solutions Architect"
                          required
                        />
                      </div>
                    )}
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        Certificate File
                      </label>
                      <input
                        type="file"
                        onChange={handleEmployeeSkillFileChange}
                        accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <p className="text-xs text-slate-500 mt-1">
                        Supported formats: PDF, JPG, PNG, DOC, DOCX
                      </p>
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

        {/* Certificate Upload Modal */}
        {showCertificateUploadModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg p-4 sm:p-6 w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-semibold mb-4">
                Upload Certificate - {selectedEmployeeForCert?.first_name} {selectedEmployeeForCert?.last_name}
              </h3>
              <form onSubmit={handleCertificateUpload}>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Select Skill
                  </label>
                  <select
                    value={certificateForm.selected_skill}
                    onChange={(e) => setCertificateForm({...certificateForm, selected_skill: e.target.value, certificate_name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="">Select a skill</option>
                    {skills.map(skill => (
                      <option key={skill.skill_id} value={skill.skill_name}>
                        {skill.skill_name}
                      </option>
                    ))}
                    <option value="Others">Others (Custom Certificate)</option>
                  </select>
                </div>
                
                {certificateForm.selected_skill === 'Others' && (
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Certificate Name
                    </label>
                    <input
                      type="text"
                      value={certificateForm.custom_certificate_name}
                      onChange={(e) => setCertificateForm({...certificateForm, custom_certificate_name: e.target.value, certificate_name: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="e.g., AWS Solutions Architect"
                      required
                    />
                  </div>
                )}
                
                <div className="mb-6">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Certificate File
                  </label>
                  <input
                    type="file"
                    onChange={handleFileChange}
                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                    disabled={isUploadingCertificate}
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Supported formats: PDF, JPG, PNG, DOC, DOCX (Max 10MB)
                  </p>
                  {certificateForm.certificate_file && (
                    <p className="text-xs text-slate-600 mt-1">
                      Selected: {certificateForm.certificate_file.name} ({(certificateForm.certificate_file.size / 1024 / 1024).toFixed(2)} MB)
                    </p>
                  )}
                  
                  {/* Upload Progress Bar */}
                  {isUploadingCertificate && (
                    <div className="mt-3">
                      <div className="flex justify-between text-sm text-slate-600 mb-1">
                        <span>Uploading...</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="w-full bg-slate-200 rounded-full h-2">
                        <div 
                          className="bg-blue-600 h-2 rounded-full transition-all duration-300 ease-out"
                          style={{ width: `${uploadProgress}%` }}
                        ></div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCertificateUploadModal(false)
                      setIsUploadingCertificate(false)
                      setError(null)
                    }}
                    className="px-4 py-2 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUploadingCertificate}
                    className={`px-4 py-2 text-white rounded-lg flex items-center gap-2 ${
                      isUploadingCertificate
                        ? 'bg-blue-400 cursor-not-allowed'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {isUploadingCertificate && (
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    )}
                    {isUploadingCertificate ? 'Uploading...' : 'Upload Certificate'}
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
                    onChange={(e) => setCertificateManagementForm({...certificateManagementForm, certificate_category: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="Web Development">Web Development</option>
                    <option value="Backend Development">Backend Development</option>
                    <option value="Mobile Development">Mobile Development</option>
                    <option value="Database Management">Database Management</option>
                    <option value="Elastic">Elastic</option>
                    <option value="Networking">Networking</option>
                    <option value="Security">Security</option>
                    <option value="Cloud Technologies">Cloud Technologies</option>
                    <option value="AI/ML">AI/ML</option>
                    <option value="Data Engineering">Data Engineering</option>
                    <option value="Data Science">Data Science</option>
                    <option value="Blockchain">Blockchain</option>
                    <option value="Cybersecurity">Cybersecurity</option>
                    <option value="Game Development">Game Development</option>
                    <option value="Blockchain">Blockchain</option>
                    <option value="Data Engineering">Data Engineering</option>
                    <option value="Data Visualization">Data Visualization</option>
                    <option value="Others">Others</option>
                  </select>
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

        {/* Certificate View Modal */}
        {showCertificateViewModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg p-4 sm:p-6 w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-semibold mb-4">
                Certificates - {selectedEmployeeForCert?.first_name} {selectedEmployeeForCert?.last_name}
              </h3>
              
              <div className="mb-4 p-4 bg-slate-50 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="avatar avatar-sm bg-blue-600">
                    <span className="text-xs font-semibold">
                      {selectedEmployeeForCert?.first_name?.[0]}{selectedEmployeeForCert?.last_name?.[0]}
                    </span>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900">
                      {selectedEmployeeForCert?.first_name} {selectedEmployeeForCert?.last_name}
                    </div>
                    <div className="text-sm text-slate-500">
                      {selectedEmployeeForCert?.designation}
                    </div>
                  </div>
                </div>
              </div>

              {/* Search Box */}
              <div className="mb-4">
                <input
                  type="text"
                  placeholder="Search certificates by name..."
                  value={certificateSearchTerm}
                  onChange={(e) => setCertificateSearchTerm(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                />
              </div>

              <div className="space-y-3">
                {getFilteredCertificates(selectedEmployeeForCert?.id).length > 0 ? (
                  getFilteredCertificates(selectedEmployeeForCert?.id).map(certificate => (
                    <div key={certificate.certificate_id} className="border border-slate-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <h4 className="font-semibold text-slate-900 mb-2">{certificate.certificate_name}</h4>
                          <div className="text-sm text-slate-600 space-y-1">
                            <div>
                              <span className="font-medium">Upload Date:</span>
                              <span className="ml-2">{new Date(certificate.upload_date).toLocaleDateString()}</span>
                            </div>
                            {certificate.issued_by && (
                              <div>
                                <span className="font-medium">Issued by:</span>
                                <span className="ml-2">{certificate.issued_by}</span>
                              </div>
                            )}
                            {certificate.certificate_number && (
                              <div>
                                <span className="font-medium">Certificate #:</span>
                                <span className="ml-2">{certificate.certificate_number}</span>
                              </div>
                            )}
                            {certificate.expiry_date && (
                              <div>
                                <span className="font-medium">Expires:</span>
                                <span className="ml-2">{new Date(certificate.expiry_date).toLocaleDateString()}</span>
                              </div>
                            )}
                            {certificate.file_size && (
                              <div>
                                <span className="font-medium">File Size:</span>
                                <span className="ml-2">{(certificate.file_size / 1024 / 1024).toFixed(2)} MB</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-2 ml-4">
                          <a
                            href={getCertificateUrl(certificate.certificate_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1 bg-blue-600 text-white text-xs rounded-md hover:bg-blue-700 transition-colors duration-200 flex items-center gap-1"
                          >
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
                            </svg>
                            Open
                          </a>
                          <button
                            onClick={() => handleDownloadCertificate(certificate)}
                            disabled={isDownloadingCertificate}
                            className={`px-3 py-1 text-white text-xs rounded-md transition-colors duration-200 flex items-center gap-1 ${
                              isDownloadingCertificate
                                ? 'bg-green-400 cursor-not-allowed'
                                : 'bg-green-600 hover:bg-green-700'
                            }`}
                          >
                            {isDownloadingCertificate ? (
                              <svg className="animate-spin w-3 h-3" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                              </svg>
                            ) : (
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                              </svg>
                            )}
                            {isDownloadingCertificate ? 'Downloading...' : 'Download'}
                          </button>
                          <button
                            onClick={() => handleDeleteCertificate(certificate.certificate_id)}
                            disabled={isDeletingCertificate}
                            className={`px-3 py-1 text-white text-xs rounded-md transition-colors duration-200 flex items-center gap-1 ${
                              isDeletingCertificate
                                ? 'bg-red-400 cursor-not-allowed'
                                : 'bg-red-600 hover:bg-red-700'
                            }`}
                          >
                            {isDeletingCertificate ? (
                              <svg className="animate-spin w-3 h-3" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                              </svg>
                            ) : (
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                              </svg>
                            )}
                            {isDeletingCertificate ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8 text-slate-500">
                    <svg className="w-12 h-12 mx-auto mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                    </svg>
                    {certificateSearchTerm.trim() ? (
                      <>
                        <p className="text-lg font-medium mb-2">No certificates found</p>
                        <p className="text-sm">No certificates match your search term "{certificateSearchTerm}".</p>
                      </>
                    ) : (
                      <>
                        <p className="text-lg font-medium mb-2">No certificates uploaded</p>
                        <p className="text-sm">This employee hasn't uploaded any certificates yet.</p>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end mt-6">
                <button
                  onClick={() => {
                    setShowCertificateViewModal(false)
                    setIsDeletingCertificate(false)
                    setIsDownloadingCertificate(false)
                    setError(null)
                  }}
                  className="px-4 py-2 bg-slate-600 text-white rounded-lg hover:bg-slate-700"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default Skills