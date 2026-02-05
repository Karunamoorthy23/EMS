import apiClient from './auth.js';

/**
 * Morale Tracker API Service
 * Centralized API functions for Morale Tracker feature
 * Optimized with consistent error handling and response formatting
 */

// Base path for morale API endpoints
const BASE_PATH = '/api/culture';

/**
 * Generic API call wrapper with error handling
 * @param {Function} apiCall - API call function
 * @param {string} errorContext - Context for error message
 * @returns {Promise<any>} - API response data
 */
const handleApiCall = async (apiCall, errorContext) => {
  try {
    const response = await apiCall();
    return response.data;
  } catch (error) {
    console.error(`Error ${errorContext}:`, error);
    throw error;
  }
};

/**
 * Get list of employees user can record entries for
 * @returns {Promise<Array>} List of accessible employees
 */
export const getAccessibleEmployees = () => {
  return handleApiCall(
    () => apiClient.get(`${BASE_PATH}/morale-entries/accessible-employees`),
    'fetching accessible employees'
  ).then(data => data.employees || []);
};

/**
 * Get all peer questions with categories
 * @returns {Promise<Object>} Questions and categories
 */
export const getPeerQuestions = () => {
  return handleApiCall(
    () => apiClient.get(`${BASE_PATH}/peer-questions`),
    'fetching peer questions'
  ).then(data => ({
    questions: data.questions || [],
    categories: data.categories || []
  }));
};

/**
 * Get employee history (4 months)
 * @param {number} employeeId - Employee ID
 * @param {number} periodMonth - Month (1-12)
 * @param {number} periodYear - Year
 * @returns {Promise<Object>} History data
 */
export const getEmployeeHistory = (employeeId, periodMonth, periodYear) => {
  return handleApiCall(
    () => apiClient.get(`${BASE_PATH}/morale-entries/employee/${employeeId}/history`, {
      params: {
        period_month: periodMonth,
        period_year: periodYear
      }
    }),
    'fetching employee history'
  );
};

/**
 * Get single entry by ID
 * @param {number} entryId - Entry ID
 * @returns {Promise<Object>} Entry data
 */
export const getEntry = (entryId) => {
  return handleApiCall(
    () => apiClient.get(`${BASE_PATH}/morale-entries/${entryId}`),
    'fetching entry'
  );
};

/**
 * Create or update morale entry
 * @param {Object} entryData - Entry data
 * @returns {Promise<Object>} Response with entry_id
 */
export const saveEntry = (entryData) => {
  return handleApiCall(
    () => apiClient.post(`${BASE_PATH}/morale-entries`, entryData),
    'saving entry'
  );
};

/**
 * Get analytics data
 * @param {Object} filters - Filter options (employee_id, period_month, period_year)
 * @returns {Promise<Object>} Analytics data
 */
export const getAnalytics = (filters = {}) => {
  return handleApiCall(
    () => apiClient.get(`${BASE_PATH}/morale-entries/analytics`, { params: filters }),
    'fetching analytics'
  );
};

/**
 * Export entries to CSV
 * @param {Object} filters - Filter options
 * @returns {Promise<Object>} CSV data and filename
 */
export const exportToCSV = (filters = {}) => {
  return handleApiCall(
    () => apiClient.get(`${BASE_PATH}/morale-entries/export`, { params: filters }),
    'exporting entries'
  );
};

// Export all functions as default object for convenience
export default {
  getAccessibleEmployees,
  getPeerQuestions,
  getEmployeeHistory,
  getEntry,
  saveEntry,
  getAnalytics,
  exportToCSV
};
