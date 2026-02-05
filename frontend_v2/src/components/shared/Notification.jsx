/**
 * Notification Component
 * Extracted from tab components for reusability
 * Shows success, error, or info notifications
 */

import { useEffect } from 'react';

const Notification = ({ type, message, onClose, isVisible, autoHideDuration = 5000 }) => {
  useEffect(() => {
    if (isVisible && autoHideDuration > 0) {
      const timer = setTimeout(() => {
        onClose();
      }, autoHideDuration);
      return () => clearTimeout(timer);
    }
  }, [isVisible, autoHideDuration, onClose]);

  if (!isVisible) return null;

  const bgColor = type === 'success' ? 'bg-green-50 border-green-200' : 
                  type === 'info' ? 'bg-blue-50 border-blue-200' : 
                  'bg-red-50 border-red-200';
  const textColor = type === 'success' ? 'text-green-800' : 
                    type === 'info' ? 'text-blue-800' : 
                    'text-red-800';
  const iconColor = type === 'success' ? 'text-green-700' : 
                    type === 'info' ? 'text-blue-700' : 
                    'text-red-400';
  const titleColor = type === 'success' ? 'text-green-900' : 
                     type === 'info' ? 'text-blue-900' : 
                     'text-red-900';
  const focusRing = type === 'success' ? 'focus:ring-green-700' : 
                    type === 'info' ? 'focus:ring-blue-700' : 
                    'focus:ring-red-500';

  return (
    <div className={`fixed top-4 right-4 z-[9999] max-w-sm w-full bg-white border-l-4 ${bgColor} shadow-lg rounded-lg p-4 transform transition-all duration-300 ease-in-out`}>
      <div className="flex items-start">
        <div className="flex-shrink-0">
          {type === 'success' ? (
            <svg className={`h-6 w-6 ${iconColor}`} fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
          ) : type === 'info' ? (
            <svg className={`h-6 w-6 ${iconColor}`} fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
            </svg>
          ) : (
            <svg className={`h-6 w-6 ${iconColor}`} fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
          )}
        </div>
        <div className="ml-3 w-0 flex-1">
          <p className={`text-sm font-semibold ${titleColor}`}>
            {type === 'success' ? 'Success!' : type === 'info' ? 'Info' : 'Error'}
          </p>
          <p className={`text-sm ${textColor} mt-1`}>
            {message}
          </p>
        </div>
        <div className="ml-4 flex-shrink-0 flex">
          <button
            onClick={onClose}
            className={`inline-flex ${textColor} hover:opacity-75 focus:outline-none focus:ring-2 focus:ring-offset-2 ${focusRing}`}
          >
            <span className="sr-only">Close</span>
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

export default Notification;
