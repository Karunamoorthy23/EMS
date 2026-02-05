/**
 * Shared card component
 * Standardizes card styling across the application
 */

/**
 * Basic card component
 * @param {Object} props - Component props
 * @param {React.ReactNode} props.children - Card content
 * @param {string} props.className - Additional classes
 * @param {Function} props.onClick - Optional click handler
 */
const Card = ({ children, className = '', onClick }) => {
  const baseClasses = 'card p-6'
  const clickableClasses = onClick ? 'hover:shadow-lg transition-shadow cursor-pointer' : ''
  
  return (
    <div 
      className={`${baseClasses} ${clickableClasses} ${className}`}
      onClick={onClick}
    >
      {children}
    </div>
  )
}

/**
 * Card with title
 * @param {Object} props - Component props
 * @param {string} props.title - Card title
 * @param {React.ReactNode} props.children - Card content
 * @param {React.ReactNode} props.actions - Optional header actions
 * @param {string} props.className - Additional classes
 */
export const CardWithTitle = ({ title, children, actions, className = '' }) => {
  return (
    <Card className={className}>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
        {actions && <div className="flex gap-2">{actions}</div>}
      </div>
      {children}
    </Card>
  )
}

/**
 * Empty state card
 * @param {Object} props - Component props
 * @param {string} props.message - Empty state message
 * @param {string} props.description - Optional description
 * @param {React.ReactNode} props.icon - Optional icon
 * @param {React.ReactNode} props.action - Optional action button
 */
export const EmptyStateCard = ({ message, description, icon, action }) => {
  return (
    <Card>
      <div className="text-center py-12 text-slate-600">
        {icon && <div className="mb-4">{icon}</div>}
        <p className="text-lg font-medium text-slate-600 mb-1">{message}</p>
        {description && <p className="text-sm text-slate-400">{description}</p>}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </Card>
  )
}

export default Card
