/**
 * Shared page header component
 * Standardizes page titles and descriptions across the application
 */

/**
 * Page header with title and description
 * @param {Object} props - Component props
 * @param {string} props.title - Page title
 * @param {string} props.description - Page description
 * @param {React.ReactNode} props.actions - Optional action buttons
 */
const PageHeader = ({ title, description, actions }) => {
  return (
    <div className="mb-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
          {description && (
            <p className="text-slate-600 mt-2">{description}</p>
          )}
        </div>
        {actions && (
          <div className="flex gap-2">
            {actions}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Page header with back button
 * @param {Object} props - Component props
 * @param {string} props.title - Page title
 * @param {string} props.description - Page description
 * @param {Function} props.onBack - Back button handler
 * @param {string} props.backLabel - Back button label
 */
export const PageHeaderWithBack = ({ title, description, onBack, backLabel = '← Back' }) => {
  return (
    <div className="mb-6">
      <button onClick={onBack} className="btn-secondary mb-4">
        {backLabel}
      </button>
      <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
      {description && (
        <p className="text-slate-600 mt-2">{description}</p>
      )}
    </div>
  )
}

export default PageHeader
