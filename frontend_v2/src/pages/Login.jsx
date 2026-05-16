import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../context/AuthContext.jsx';
import { COMPANY_CAPTION, IMAGE_URL } from '@constants/constants';

const Login = () => {
  const { login, handleSSOLogin, handleEmailLogin, loading, user, error, clearError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const from = location.state?.from?.pathname || '/workforce';

  // Redirect if already logged in
  useEffect(() => {
    if (user) {
      navigate(from, { replace: true });
    }
  }, [user, navigate, from]);

  // Additional check for authentication state
  useEffect(() => {
    const checkAuth = () => {
      if (user && !loading) {
        navigate(from, { replace: true });
      }
    };
    
    checkAuth();
    const timer = setTimeout(checkAuth, 200);
    
    return () => clearTimeout(timer);
  }, [user, loading, navigate, from]);

  const handleGoogleSSOSuccess = async (googleResponse) => {
    setIsLoggingIn(true);
    clearError();
    
    try {
      const result = await handleSSOLogin(googleResponse);
      
      if (result.success) {
        setTimeout(() => {
          navigate(from, { replace: true });
        }, 100);
      }
    } catch (error) {
      console.error('SSO login error:', error);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleSSOError = (error) => {
    console.error('Google SSO failed:', error);
    setIsLoggingIn(false);
  };

  const handleEmailLoginSubmit = async (e) => {
    e.preventDefault();
    setIsLoggingIn(true);
    clearError();
    
    try {
      const result = await handleEmailLogin({ email, password });
      
      if (result.success) {
        setTimeout(() => {
          navigate(from, { replace: true });
        }, 100);
      }
    } catch (err) {
      console.error('Email login error:', err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="bg-slate-100 min-h-screen flex flex-col font-outfit">
      <div className="flex-grow flex items-center justify-center px-4 py-8">
        <div className="max-w-md w-full">
          {/* Professional Login Card */}
          <div className="bg-white p-8 rounded-2xl shadow-xl animate-fade-in border border-slate-200">
            <div className="text-center mb-8">
              {/* Company Branding */}
              <div className="mb-4 flex justify-center">
                <div className="w-40">
                  <img 
                    src={IMAGE_URL} 
                    alt="SquareShift Logo" 
                    className="object-contain"
                    onError={(e) => {
                      e.target.style.display = 'none';
                      e.target.nextElementSibling.style.display = 'flex';
                    }}
                  />
                  <div 
                    className="w-16 h-16 bg-green-700 rounded-2xl flex items-center justify-center" 
                    style={{ display: 'none' }}
                  >
                    <span className="text-2xl font-bold text-white">SS</span>
                  </div>
                </div>
              </div>
              
              {/* Professional Header Design */}
              <div className="space-y-3">
                <h1 className="text-2xl font-bold text-slate-800">EMS Login</h1>
                <p className="text-slate-500 font-medium text-sm">{COMPANY_CAPTION}</p>
              </div>
            </div>
            
            {/* Error Message */}
            {error && (
              <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg animate-shake">
                <p className="text-red-600 text-sm font-medium flex items-center gap-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {error}
                </p>
              </div>
            )}

            {/* Manual Login Form */}
            <form onSubmit={handleEmailLoginSubmit} className="space-y-5 mb-6">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5 ml-1">
                  Username or Email
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                  </span>
                  <input
                    type="text"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-600/20 focus:border-green-600 transition-all text-slate-800 placeholder:text-slate-400"
                    placeholder="Enter username or email"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5 ml-1">
                  Password
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-600/20 focus:border-green-600 transition-all text-slate-800 placeholder:text-slate-400"
                    placeholder="••••••••"
                    required
                  />
                </div>
                <div className="flex justify-end mt-1">
                  <button 
                    type="button"
                    onClick={() => navigate('/forgot-password')}
                    className="text-sm font-semibold text-green-700 hover:text-green-800 transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn || loading}
                className="w-full py-3 px-4 bg-green-700 hover:bg-green-800 text-white font-bold rounded-xl shadow-lg shadow-green-700/20 transform active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {(isLoggingIn || loading) ? (
                  <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1"/>
                  </svg>
                )}
                {(isLoggingIn || loading) ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <div className="relative my-8">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                {/* <span className="px-3 bg-white text-slate-500 font-medium italic">OR continue with SSO</span> */}
              </div>
            </div>

            {/* Google SSO Login Section */}
            {/* <div className="flex justify-center mb-6">
              <GoogleLogin
                hosted_domain={import.meta.env.VITE_ALLOWED_DOMAIN || "@proeduvate.in"}
                onSuccess={handleGoogleSSOSuccess}
                onError={handleGoogleSSOError}
                width={320}
                theme="outline"
                size="large"
                text="signin_with"
                shape="rectangular"
                logo_alignment="left"
                useOneTap={false}
                auto_select={false}
                cancel_on_tap_outside={true}
              />
            </div> */}
            
            {/* Professional Footer Elements */}
            <div className="mt-8 text-center">
              <div className="flex items-center justify-center space-x-2 text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 004.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 003.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/>
                </svg>
                <span>Enterprise Security</span>
                <span>•</span>
                <span>SOC2 Compliant</span>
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
  );
};

export default Login;
