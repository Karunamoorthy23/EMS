/**
 * Shared error message component
 * Standardizes error display across the application
 */

/**
 * Error message banner
 * @param {Object} props - Component props
 * @param {string} props.message - Error message
 * @param {Function} props.onDismiss - Optional dismiss handler
 */
const ErrorMessage = ({ message, onDismiss }) => {
  if (!message) return null

  return (
    <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 flex justify-between items-center">
      <span>{message}</span>
      {onDismiss && (
        <button 
          onClick={onDismiss}
          className="ml-4 text-red-400 hover:text-red-600"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </button>
      )}
    </div>
  )
}

/**
 * Success message banner
 * @param {Object} props - Component props
 * @param {string} props.message - Success message
 * @param {Function} props.onDismiss - Optional dismiss handler
 */
export const SuccessMessage = ({ message, onDismiss }) => {
  if (!message) return null

  return (
    <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-green-600 flex justify-between items-center">
      <span>{message}</span>
      {onDismiss && (
        <button 
          onClick={onDismiss}
          className="ml-4 text-green-400 hover:text-green-600"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </button>
      )}
    </div>
  )
}

/**
 * Warning message banner
 * @param {Object} props - Component props
 * @param {string} props.message - Warning message
 * @param {Function} props.onDismiss - Optional dismiss handler
 */
export const WarningMessage = ({ message, onDismiss }) => {
  if (!message) return null

  return (
    <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-600 flex justify-between items-center">
      <span>{message}</span>
      {onDismiss && (
        <button 
          onClick={onDismiss}
          className="ml-4 text-yellow-400 hover:text-yellow-600"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </button>
      )}
    </div>
  )
}

export default ErrorMessage
