import { cn } from '@utils/helpers'

export const Select = ({
  label,
  options = [],
  error,
  required = false,
  placeholder = 'Select an option',
  className = '',
  containerClassName = '',
  ...props
}) => {
  return (
    <div className={cn('flex flex-col', containerClassName)}>
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-2">
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      <select
        className={cn(
          'w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-800 focus:border-primary-800 transition-colors bg-white',
          error ? 'border-red-500' : 'border-slate-300',
          className
        )}
        {...props}
      >
        {placeholder && (
          <option value="">{placeholder}</option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <span className="text-sm text-red-500 mt-1">{error}</span>
      )}
    </div>
  )
}
