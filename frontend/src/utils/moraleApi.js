import apiClient from './auth.js'

/**
 * Morale Tracker API Service
 * Centralized API functions for Morale Tracker feature
 */

/**
 * Get list of employees user can record entries for
 * @returns {Promise<Array>} List of accessible employees
 */
export const getAccessibleEmployees = async () => {
  try {
    const response = await apiClient.get('/api/culture/morale-entries/accessible-employees')
    return response.data.employees || []
  } catch (error) {
    console.error('Error fetching accessible employees:', error)
    throw error
  }
}

/**
 * Get all peer questions with categories
 * @returns {Promise<Object>} Questions and categories
 */
export const getPeerQuestions = async () => {
  try {
    const response = await apiClient.get('/api/culture/peer-questions')
    return {
      questions: response.data.questions || [],
      categories: response.data.categories || []
    }
  } catch (error) {
    console.error('Error fetching peer questions:', error)
    throw error
  }
}

/**
 * Get employee history (4 months)
 * @param {number} employeeId - Employee ID
 * @param {number} periodMonth - Month (1-12)
 * @param {number} periodYear - Year
 * @returns {Promise<Object>} History data
 */
export const getEmployeeHistory = async (employeeId, periodMonth, periodYear) => {
  try {
    const response = await apiClient.get(
      `/api/culture/morale-entries/employee/${employeeId}/history`,
      {
        params: {
          period_month: periodMonth,
          period_year: periodYear
        }
      }
    )
    return response.data
  } catch (error) {
    console.error('Error fetching employee history:', error)
    throw error
  }
}

/**
 * Get single entry by ID
 * @param {number} entryId - Entry ID
 * @returns {Promise<Object>} Entry data
 */
export const getEntry = async (entryId) => {
  try {
    const response = await apiClient.get(`/api/culture/morale-entries/${entryId}`)
    return response.data
  } catch (error) {
    console.error('Error fetching entry:', error)
    throw error
  }
}

/**
 * Create or update morale entry
 * @param {Object} entryData - Entry data
 * @returns {Promise<Object>} Response with entry_id
 */
export const saveEntry = async (entryData) => {
  try {
    const response = await apiClient.post('/api/culture/morale-entries', entryData)
    return response.data
  } catch (error) {
    console.error('Error saving entry:', error)
    throw error
  }
}

/**
 * Get analytics data
 * @param {Object} filters - Filter options (employee_id, period_month, period_year)
 * @returns {Promise<Object>} Analytics data
 */
export const getAnalytics = async (filters = {}) => {
  try {
    const response = await apiClient.get('/api/culture/morale-entries/analytics', {
      params: filters
    })
    return response.data
  } catch (error) {
    console.error('Error fetching analytics:', error)
    throw error
  }
}

/**
 * Export entries to CSV
 * @param {Object} filters - Filter options
 * @returns {Promise<Object>} CSV data and filename
 */
export const exportToCSV = async (filters = {}) => {
  try {
    const response = await apiClient.get('/api/culture/morale-entries/export', {
      params: filters
    })
    return response.data
  } catch (error) {
    console.error('Error exporting entries:', error)
    throw error
  }
}


