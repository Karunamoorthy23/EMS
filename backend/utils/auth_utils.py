"""
Authentication utility functions
"""
import os
import datetime
import base64
import logging
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

logger = logging.getLogger(__name__)

# Configuration constants
ALLOWED_DOMAIN = os.getenv('ALLOWED_DOMAIN', '@squareshift.co')
GOOGLE_CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID')

# Mock user database for email/password authentication
MOCK_USERS = [
    {'email': 'admin@squareshift.co', 'password': 'admin123', 'name': 'Admin User', 'role': 'admin'},
    {'email': 'user@squareshift.co', 'password': 'user123', 'name': 'Regular User', 'role': 'user'},
    {'email': 'demo@squareshift.co', 'password': 'demo123', 'name': 'Demo User', 'role': 'demo'},
]

def validate_email_domain(email):
    """Validate if email domain is allowed"""
    if not ALLOWED_DOMAIN:
        return True
    return email.lower().endswith(ALLOWED_DOMAIN.lower())

def create_user_payload(email, name=None, picture=None, login_method='email', google_sub=None):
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
        'iat': datetime.datetime.utcnow().timestamp()
    }

def verify_google_token(token):
    """Verify Google OAuth token"""
    try:
        if not GOOGLE_CLIENT_ID:
            raise ValueError("Google Client ID not configured")
        
        # Verify the token
        idinfo = id_token.verify_oauth2_token(
            token, google_requests.Request(), GOOGLE_CLIENT_ID
        )
        
        # Verify the issuer
        if idinfo['iss'] not in ['accounts.google.com', 'https://accounts.google.com']:
            raise ValueError('Invalid issuer')
        
        return idinfo
    except Exception as e:
        logger.error(f"Google token verification failed: {str(e)}")
        raise e

def authenticate_user(email, password):
    """Authenticate user with email and password"""
    for user in MOCK_USERS:
        if user['email'].lower() == email.lower() and user['password'] == password:
            return user
    return None


