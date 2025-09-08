import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

const Login = () => {
  const { login, loading, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  const [loginMethod, setLoginMethod] = useState('email')
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  })
  const [errors, setErrors] = useState({})

  const from = location.state?.from?.pathname || '/dashboard'

  // Redirect if already logged in
  useEffect(() => {
    if (user) {
      navigate(from, { replace: true })
    }
  }, [user, navigate, from])

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
    
    // Clear error when user starts typing
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }))
    }
  }

  const validateForm = () => {
    const newErrors = {}
    
    if (!formData.email.trim()) {
      newErrors.email = 'Email is required'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address'
    }
    
    if (!formData.password.trim()) {
      newErrors.password = 'Password is required'
    } else if (formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters'
    }
    
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleEmailLogin = async (e) => {
    e.preventDefault()
    
    if (!validateForm()) {
      return
    }

    setIsLoggingIn(true)
    try {
      // Pass form data to login function
      const result = await login(formData)
      if (result.success) {
        navigate(from, { replace: true })
      }
    } catch (error) {
      console.error('Login error:', error)
      setErrors({ general: 'Invalid email or password' })
    } finally {
      setIsLoggingIn(false)
    }
  }

  const handleSSOLogin = async () => {
    setIsLoggingIn(true)
    try {
      const result = await login()
      if (result.success) {
        navigate(from, { replace: true })
      }
    } catch (error) {
      console.error('SSO Login error:', error)
    } finally {
      setIsLoggingIn(false)
    }
  }

  return (
    <div className="bg-slate-100 min-h-screen flex flex-col">
      <div className="flex-grow flex items-center justify-center px-4 py-8">
        <div className="max-w-md w-full">
          {/* Professional Login Card */}
          <div className="card p-8 animate-fade-in">
            <div className="text-center mb-8">
              {/* Company Branding */}
              <div className="mb-6 flex justify-center">
                <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center">
                  <span className="text-2xl font-bold text-white">ES</span>
                </div>
              </div>
              
              {/* Professional Header Design */}
              <div className="space-y-3">
                <h1 className="text-2xl font-semibold text-slate-800">Employee Management System</h1>
                <p className="text-slate-600 font-medium">Enterprise-grade workforce management platform</p>
                
                
                
                
              </div>
            </div>
            
            {/* Login Method Toggle */}
            <div className="flex bg-slate-100 rounded-xl p-1 mb-6">
              <button
                onClick={() => setLoginMethod('email')}
                className={`flex-1 py-2.5 px-4 rounded-lg font-semibold text-sm transition-all duration-300 ${
                  loginMethod === 'email'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                Email & Password
              </button>
              <button
                onClick={() => setLoginMethod('sso')}
                className={`flex-1 py-2.5 px-4 rounded-lg font-semibold text-sm transition-all duration-300 ${
                  loginMethod === 'sso'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                Single Sign-On
              </button>
            </div>

            {/* General Error Message */}
            {errors.general && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-red-600 text-sm font-medium">{errors.general}</p>
              </div>
            )}

            {/* Email & Password Login Form */}
            {loginMethod === 'email' && (
              <form onSubmit={handleEmailLogin} className="space-y-4 mb-6">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Email Address
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <svg className="h-5 w-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207"/>
                      </svg>
                    </div>
                    <input
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleInputChange}
                      className={`input-field pl-12 ${
                        errors.email ? 'border-red-300 focus:ring-red-500' : ''
                      }`}
                      placeholder="Enter your email address"
                      disabled={isLoggingIn}
                    />
                  </div>
                  {errors.email && (
                    <p className="text-red-500 text-xs mt-1">{errors.email}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <svg className="h-5 w-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
                      </svg>
                    </div>
                    <input
                      type="password"
                      name="password"
                      value={formData.password}
                      onChange={handleInputChange}
                      className={`input-field pl-12 ${
                        errors.password ? 'border-red-300 focus:ring-red-500' : ''
                      }`}
                      placeholder="Enter your password"
                      disabled={isLoggingIn}
                    />
                  </div>
                  {errors.password && (
                    <p className="text-red-500 text-xs mt-1">{errors.password}</p>
                  )}
                </div>

                {/* Additional Login Options */}
                <div className="flex items-center justify-between text-sm">
                  <label className="flex items-center">
                    <input type="checkbox" className="rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                    <span className="ml-2 text-slate-600 font-medium">Remember me</span>
                  </label>
                  <a href="#" className="text-blue-600 hover:text-blue-700 font-semibold transition-colors">
                    Forgot Password?
                  </a>
                </div>

                {/* Email Login Button */}
                <button
                  type="submit"
                  disabled={isLoggingIn || loading}
                  className="w-full bg-blue-600 text-white py-4 px-6 rounded-xl font-semibold hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed transition-all duration-300 flex items-center justify-center gap-3 shadow-lg hover:shadow-xl transform hover:scale-[1.02] disabled:transform-none"
                >
                  {isLoggingIn ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Signing in...
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1"/>
                      </svg>
                      Sign In
                    </>
                  )}
                </button>
              </form>
            )}

            {/* SSO Login Section */}
            {loginMethod === 'sso' && (
              <div className="space-y-4 mb-6">
                <div className="text-center mb-4">
                  <p className="text-sm text-slate-600 font-medium">Sign in with your organization's SSO provider</p>
                </div>
                
                {/* Google Workspace SSO Button */}
                <button 
                  onClick={handleSSOLogin}
                  disabled={isLoggingIn || loading}
                  className="w-full bg-white text-slate-700 py-4 px-6 rounded-xl font-semibold border-2 border-slate-300 hover:border-slate-400 hover:bg-slate-50 disabled:bg-slate-100 disabled:cursor-not-allowed transition-all duration-300 flex items-center justify-center gap-3 shadow-sm hover:shadow-md"
                >
                  {isLoggingIn ? (
                    <>
                      <div className="w-5 h-5 border-2 border-slate-400 border-t-transparent rounded-full animate-spin"></div>
                      Connecting...
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5" viewBox="0 0 24 24">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                      </svg>
                      Sign in with Google Workspace
                    </>
                  )}
                </button>

                {/* Microsoft SSO Button */}
                <button 
                  onClick={handleSSOLogin}
                  disabled={isLoggingIn || loading}
                  className="w-full bg-white text-slate-700 py-4 px-6 rounded-xl font-semibold border-2 border-slate-300 hover:border-slate-400 hover:bg-slate-50 disabled:bg-slate-100 disabled:cursor-not-allowed transition-all duration-300 flex items-center justify-center gap-3 shadow-sm hover:shadow-md"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path fill="#f25022" d="M1 1h10v10H1z"/>
                    <path fill="#00a4ef" d="M13 1h10v10H13z"/>
                    <path fill="#7fba00" d="M1 13h10v10H1z"/>
                    <path fill="#ffb900" d="M13 13h10v10H13z"/>
                  </svg>
                  Sign in with Microsoft 365
                </button>

                {/* SAML SSO Button */}
                <button 
                  onClick={handleSSOLogin}
                  disabled={isLoggingIn || loading}
                  className="w-full bg-white text-slate-700 py-4 px-6 rounded-xl font-semibold border-2 border-slate-300 hover:border-slate-400 hover:bg-slate-50 disabled:bg-slate-100 disabled:cursor-not-allowed transition-all duration-300 flex items-center justify-center gap-3 shadow-sm hover:shadow-md"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5-6v6a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2z"/>
                  </svg>
                  Sign in with SAML SSO
                </button>
              </div>
            )}
            
            {/* Professional Footer Elements */}
            <div className="mt-6 text-center">
              <div className="flex items-center justify-center space-x-2 text-xs text-slate-500 font-medium">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 004.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 003.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/>
                </svg>
                <span>Enterprise Security</span>
                <span>•</span>
                <span>SOC2 Compliant</span>
                <span>•</span>
                <span>24/7 Support</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      {/* Refined Footer */}
      <footer className="py-6 text-center">
        <div className="flex items-center justify-center space-x-6 text-sm text-slate-500 font-medium">
          <a href="#" className="hover:text-slate-700 hover:underline transition-colors">Terms of Service</a>
          <div className="w-1 h-1 bg-slate-300 rounded-full"></div>
          <a href="#" className="hover:text-slate-700 hover:underline transition-colors">Privacy Policy</a>
          <div className="w-1 h-1 bg-slate-300 rounded-full"></div>
          <a href="#" className="hover:text-slate-700 hover:underline transition-colors">Support</a>
        </div>
        <p className="text-xs text-slate-400 mt-2 font-medium">Secure Employee Management Platform</p>
      </footer>
    </div>
  )
}

export default Login