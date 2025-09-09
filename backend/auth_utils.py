"""
Authentication utilities and services
"""
import base64
import datetime
import logging
from typing import Dict, Optional, Any

from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

logger = logging.getLogger(__name__)

class AuthService:
    """Authentication service class"""
    
    def __init__(self, google_client_id: Optional[str] = None, allowed_domain: Optional[str] = None):
        self.google_client_id = google_client_id
        self.allowed_domain = allowed_domain
        
        # Mock users for demo purposes
        self.mock_users = [
            {
                'email': 'admin@squareshift.co',
                'password': 'admin123',
                'name': 'Admin User',
                'role': 'admin',
                'department': 'Administration'
            },
            {
                'email': 'user@squareshift.co',
                'password': 'user123',
                'name': 'Regular User',
                'role': 'user',
                'department': 'Engineering'
            },
            {
                'email': 'demo@squareshift.co',
                'password': 'demo123',
                'name': 'Demo User',
                'role': 'demo',
                'department': 'Demo'
            },
            {
                'email': 'manager@squareshift.co',
                'password': 'manager123',
                'name': 'Manager User',
                'role': 'manager',
                'department': 'Management'
            }
        ]
    
    def validate_email_domain(self, email: str) -> bool:
        """Validate if email domain is allowed"""
        if not self.allowed_domain:
            return True
        return email.lower().endswith(self.allowed_domain.lower())
    
    def verify_google_token(self, token: str) -> Dict[str, Any]:
        """Verify Google OAuth token"""
        try:
            if not self.google_client_id:
                raise ValueError("Google Client ID not configured")
            
            # Verify the token
            idinfo = id_token.verify_oauth2_token(
                token, google_requests.Request(), self.google_client_id
            )
            
            # Verify the issuer
            if idinfo['iss'] not in ['accounts.google.com', 'https://accounts.google.com']:
                raise ValueError('Invalid issuer')
            
            return idinfo
            
        except Exception as e:
            logger.error(f"Google token verification failed: {str(e)}")
            raise e
    
    def authenticate_user(self, email: str, password: str) -> Optional[Dict[str, Any]]:
        """Authenticate user with email and password"""
        for user in self.mock_users:
            if user['email'].lower() == email.lower() and user['password'] == password:
                # Return user data without password
                user_data = user.copy()
                user_data.pop('password', None)
                return user_data
        return None
    
    def create_user_payload(self, 
                          email: str, 
                          name: Optional[str] = None,
                          picture: Optional[str] = None,
                          login_method: str = 'email',
                          google_sub: Optional[str] = None,
                          role: str = 'user',
                          department: Optional[str] = None) -> Dict[str, Any]:
        """Create standardized user payload for JWT token"""
        return {
            'email': email,
            'name': name or email.split('@')[0],
            'picture': picture,
            'email_verified': True,
            'iss': 'employee-app-backend',
            'aud': 'employee-app-frontend',
            'sub': google_sub or f'local_{base64.b64encode(email.encode()).decode()}',
            'login_method': login_method,
            'domain': email.split('@')[1],
            'role': role,
            'department': department,
            'iat': datetime.datetime.utcnow().timestamp()
        }
    
    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        """Get user by email address"""
        for user in self.mock_users:
            if user['email'].lower() == email.lower():
                user_data = user.copy()
                user_data.pop('password', None)
                return user_data
        return None

class TokenBlacklist:
    """Simple in-memory token blacklist (use Redis in production)"""
    
    def __init__(self):
        self.blacklisted_tokens = set()
    
    def add_token(self, jti: str):
        """Add token to blacklist"""
        self.blacklisted_tokens.add(jti)
    
    def is_token_blacklisted(self, jti: str) -> bool:
        """Check if token is blacklisted"""
        return jti in self.blacklisted_tokens
    
    def remove_expired_tokens(self, current_timestamp: float):
        """Remove expired tokens from blacklist (cleanup method)"""
        # In a real implementation, you would check token expiry
        # This is a simple placeholder
        pass

# Global instances (in production, use proper dependency injection)
token_blacklist = TokenBlacklist()
