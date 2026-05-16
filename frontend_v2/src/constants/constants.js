// SSO and Authentication Constants
export const COMPANY_CAPTION = "PEOPLE, PROJECTS AND POTENTIAL";
export const COMPANY_NAME = "Proeduvate Pvt. Ltd.";
export const IMAGE_URL = "./src/assets/title.png";
export const TOKEN = "auth_token";

// API Base URL
export const getApiBaseUrl = () => {
  // Priority: Environment Variable
  if (import.meta.env.VITE_BACKEND_BASE_URL) {
    return import.meta.env.VITE_BACKEND_BASE_URL;
  }

  // Fallback for development (only if window is defined and we are on localhost)
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0';
    if (isLocalhost) {
      return 'http://localhost:8080'; 
    }
  }

  // Final fallback (can be empty string if you want to use relative paths)
  return '';
};

// API Endpoints
export const API_ENDPOINTS = {
  SSO_SUCCESS: '/auth/sso-success',
  SSO_VALIDATE: '/auth/validate',
  AUTH_LOGIN: '/auth/login',
  AUTH_LOGOUT: '/auth/logout',
  AUTH_REFRESH: '/auth/refresh'
};

// OAuth Configuration
export const OAUTH_CONFIG = {
  HOSTED_DOMAIN: import.meta.env.VITE_ALLOWED_DOMAIN || "proeduvate.com",
  SCOPES: ['openid', 'email', 'profile']
};

// Error Messages
export const ERROR_MESSAGES = {
  LOGIN_FAILED: "Login failed. Please try again.",
  SSO_FAILED: "SSO authentication failed. Please try again.",
  TOKEN_EXPIRED: "Your session has expired. Please login again.",
  UNAUTHORIZED_DOMAIN: "Unauthorized domain. Please use your organization email.",
  NETWORK_ERROR: "Network error. Please check your connection and try again."
};

// Storage Keys
export const STORAGE_KEYS = {
  USER_DATA: 'user_data',
  AUTH_TOKEN: 'auth_token',
  REFRESH_TOKEN: 'refresh_token',
  LOGIN_METHOD: 'login_method'
};
