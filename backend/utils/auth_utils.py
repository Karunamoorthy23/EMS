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

# Database-based authentication (no mock users)

def validate_email_domain(email):
    """Validate if email domain is allowed"""
    if not ALLOWED_DOMAIN:
        return True
    return email.lower().endswith(ALLOWED_DOMAIN.lower())

def create_user_payload(email, name=None, picture=None, login_method='email', google_sub=None, role=None, permissions=None):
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
        'permissions': permissions or [],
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

def get_user_role_from_employee(email):
    """Get user role from employee table by email"""
    from database.models import Employee, Role
    
    employee = Employee.query.filter_by(email=email.lower()).first()
    if employee and employee.user_role:
        role = Role.query.get(employee.user_role)
        if role:
            return role.role_name
    return None

def get_user_permissions_from_role(email):
    """Get user permissions from role via employee table by email"""
    from database.models import Employee, Role, Permission, RolePermission, db
    
    employee = Employee.query.filter_by(email=email.lower()).first()
    if employee and employee.user_role:
        # Get all permissions for this role
        permissions = db.session.query(Permission.permission_name).join(
            RolePermission, Permission.id == RolePermission.permission_id
        ).filter(
            RolePermission.role_id == employee.user_role
        ).all()
        
        # Extract permission names from the query result
        return [permission[0] for permission in permissions]
    return []

def authenticate_user(email, password):
    """Authenticate user with email and password using database"""
    from database.models import User
    
    user = User.query.filter_by(email=email.lower()).first()
    if user and user.check_password(password):
        return {
            'email': user.email,
            'name': user.name,
            'role': user.role
        }
    return None


