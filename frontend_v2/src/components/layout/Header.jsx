import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@hooks/useAuth'
import { Button } from '@components/common'

export const Header = () => {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
  }

  return (
    <header className="bg-white shadow-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center space-x-8">
            <Link to="/" className="flex items-center">
              <span className="text-2xl font-bold text-primary-800">SquareShift</span>
            </Link>
            
            <nav className="hidden md:flex space-x-4">
              <Link
                to="/workforce"
                className="px-3 py-2 text-sm font-medium text-slate-700 hover:text-primary-800 hover:bg-primary-50 rounded-lg transition-colors"
              >
                Dashboard
              </Link>
              <Link
                to="/directory"
                className="px-3 py-2 text-sm font-medium text-slate-700 hover:text-primary-800 hover:bg-primary-50 rounded-lg transition-colors"
              >
                Directory
              </Link>
              <Link
                to="/projects"
                className="px-3 py-2 text-sm font-medium text-slate-700 hover:text-primary-800 hover:bg-primary-50 rounded-lg transition-colors"
              >
                Projects
              </Link>
              <Link
                to="/skills"
                className="px-3 py-2 text-sm font-medium text-slate-700 hover:text-primary-800 hover:bg-primary-50 rounded-lg transition-colors"
              >
                Skills
              </Link>
              <Link
                to="/kra"
                className="px-3 py-2 text-sm font-medium text-slate-700 hover:text-primary-800 hover:bg-primary-50 rounded-lg transition-colors"
              >
                KRA
              </Link>
            </nav>
          </div>

          <div className="flex items-center space-x-4">
            {user && (
              <div className="flex items-center space-x-3">
                <div className="text-right">
                  <p className="text-sm font-medium text-slate-900">{user.name}</p>
                  <p className="text-xs text-slate-500">{user.email}</p>
                </div>
                {user.picture && (
                  <img
                    src={user.picture}
                    alt={user.name}
                    className="h-10 w-10 rounded-full"
                  />
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                >
                  Logout
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
