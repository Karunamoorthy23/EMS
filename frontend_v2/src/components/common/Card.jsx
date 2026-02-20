import React from 'react'
import { cn } from '@utils/helpers'

export const Card = ({ 
  children, 
  title, 
  icon, 
  className = '', 
  padding = 'p-4',
  variant = 'default',
  onClick,
  ...props 
}) => {
  const isStats = variant === 'stats'

  return (
    <div 
      className={cn(
        'card',
        padding,
        onClick && 'cursor-pointer hover:scale-[1.01] transition-transform',
        className
      )}
      onClick={onClick}
      {...props}
    >
      {isStats ? (
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1">
            {children}
          </div>
          {icon && (
            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center shrink-0 shadow-sm">
              {icon}
            </div>
          )}
        </div>
      ) : (
        <>
          {(title || icon) && (
            <div className="flex items-center justify-between mb-3">
              {title && <h4 className="font-semibold text-slate-900">{title}</h4>}
              {icon && (
                <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center shrink-0">
                  {icon}
                </div>
              )}
            </div>
          )}
          <div className="text-sm text-slate-600">
            {children}
          </div>
        </>
      )}
    </div>
  )
}
