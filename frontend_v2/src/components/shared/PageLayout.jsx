/**
 * Shared page layout component
 * Reduces duplication of common page structure across all pages
 */

import Header from '../layout/Header.jsx'

/**
 * Standard page layout with header and main content area
 * @param {Object} props - Component props
 * @param {React.ReactNode} props.children - Page content
 * @param {string} props.className - Additional classes for main content
 */
const PageLayout = ({ children, className = '' }) => {
  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className={`max-w-7xl mx-auto px-4 py-8 ${className}`}>
        {children}
      </main>
    </div>
  )
}

/**
 * Full-width page layout (for dashboard-style pages)
 * @param {Object} props - Component props
 * @param {React.ReactNode} props.children - Page content
 * @param {string} props.className - Additional classes
 */
export const PageLayoutFullWidth = ({ children, className = '' }) => {
  return (
    <div className="min-h-screen bg-slate-100 font-sans">
      <Header />
      <main className={`w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-4 ${className}`}>
        {children}
      </main>
    </div>
  )
}

/**
 * Page layout with loading state
 * @param {Object} props - Component props
 * @param {boolean} props.loading - Loading state
 * @param {string} props.loadingMessage - Loading message
 * @param {React.ReactNode} props.children - Page content
 */
export const PageLayoutWithLoading = ({ loading, loadingMessage = 'Loading...', children, className = '' }) => {
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <div className="w-12 h-12 border-4 border-green-200 border-t-green-700 rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-slate-600">{loadingMessage}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className={`max-w-7xl mx-auto px-4 py-8 ${className}`}>
        {children}
      </main>
    </div>
  )
}

export default PageLayout
