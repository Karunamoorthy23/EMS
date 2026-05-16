"""
Authentication utility functions
"""
import os
import base64
import logging
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

import logging
import requests
import random
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)

# Brevo Configuration
BREVO_API_KEY = os.getenv('BREVO_API_KEY')
BREVO_SENDER_EMAIL = os.getenv('MAIL_SENDER_EMAIL', 'noreply@gmail.com')
BREVO_SENDER_NAME = os.getenv('MAIL_SENDER_NAME', 'EMS Admin')

# Configuration constants
ALLOWED_DOMAIN = os.getenv('ALLOWED_DOMAIN', '@gmail.com')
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
        'iat': datetime.utcnow().timestamp()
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

# Simple in-memory cache for user role and permissions (5 minute TTL)
_user_cache = {}
_cache_ttl = 5 * 60  # 5 minutes in seconds

def get_user_role_from_employee(email):
    """Get user role from employee table by email - OPTIMIZED with caching"""
    import time
    from backend_v2.models.models import Employee, Role, db
    
    # Check cache first
    cache_key = f'role_{email.lower()}'
    if cache_key in _user_cache:
        cached_data, cached_time = _user_cache[cache_key]
        if time.time() - cached_time < _cache_ttl:
            return cached_data
    
    # OPTIMIZATION: Use JOIN to get role in single query instead of 2 separate queries
    result = db.session.query(Role.role_name).join(
        Employee, Employee.user_role == Role.id
    ).filter(
        Employee.email == email.lower(),
        Employee.user_role.isnot(None)
    ).first()
    
    role_name = result[0] if result else None
    
    # Cache the result
    if role_name:
        _user_cache[cache_key] = (role_name, time.time())
    
    return role_name

def get_employee_id_by_email(email):
    """Get employee table ID by email - OPTIMIZED with caching"""
    import time
    from backend_v2.models.models import Employee, db

    # Check cache first
    cache_key = f'employee_id_{email.lower()}'
    if cache_key in _user_cache:
        cached_data, cached_time = _user_cache[cache_key]
        if time.time() - cached_time < _cache_ttl:
            return cached_data

    result = db.session.query(Employee.id).filter(
        Employee.email == email.lower()
    ).first()

    employee_id = result[0] if result else None

    # Cache the result
    _user_cache[cache_key] = (employee_id, time.time())

    return employee_id


def get_user_permissions_from_role(email):
    """Get user permissions from role via employee table by email - OPTIMIZED with caching and single query"""
    import time
    from backend_v2.models.models import Employee, Role, Permission, RolePermission, db
    
    # Check cache first
    cache_key = f'permissions_{email.lower()}'
    if cache_key in _user_cache:
        cached_data, cached_time = _user_cache[cache_key]
        if time.time() - cached_time < _cache_ttl:
            return cached_data
    
    # OPTIMIZATION: Single query with JOINs instead of multiple queries
    # Get permissions in one query: Employee -> Role -> RolePermission -> Permission
    permissions = db.session.query(Permission.permission_name).join(
        RolePermission, Permission.id == RolePermission.permission_id
    ).join(
        Role, Role.id == RolePermission.role_id
    ).join(
        Employee, Employee.user_role == Role.id
    ).filter(
        Employee.email == email.lower(),
        Employee.user_role.isnot(None)
    ).all()
    
    # Extract permission names from the query result
    permission_list = [permission[0] for permission in permissions]
    
    # Cache the result
    _user_cache[cache_key] = (permission_list, time.time())
    
    return permission_list

def invalidate_user_cache(email=None):
    """Invalidate user cache - call this when user role/permissions/employee change"""
    if email:
        # Invalidate specific user cache (role, permissions, employee_id)
        keys_to_remove = [k for k in _user_cache.keys() if email.lower() in k]
        for key in keys_to_remove:
            _user_cache.pop(key, None)
    else:
        # Invalidate all cache
        _user_cache.clear()

def authenticate_user(email, password):
    """Authenticate user with email and password using database"""
    # # Hardcoded test credentials
    # if email.lower() == 'pass' and password == 'pass@welcome123':
    #     return {
    #         'email': 'karunamoorthy@squareshift.co',
    #         'name': 'Karunamoorthy',
    #         'role': 'Admin'
    #     }
        
    from backend_v2.models.models import User
    
    user = User.query.filter_by(email=email.lower()).first()
    if user and user.check_password(password):
        return {
            'email': user.email,
            'name': user.name,
            'role': user.role
        }
    return None

def authenticate_employee(login_id, password):
    """
    Authenticate employee using username (firstname+lastname) or email
    """
    from backend_v2.models.models import Employee, EmployeeLogin, db
    from sqlalchemy import func
    
    # Try email first
    employee = Employee.query.filter(Employee.email == login_id.lower()).first()
    
    if not employee:
        # Try username (firstname + lastname)
        # We'll normalize the input by removing spaces and lowercasing
        search_name = login_id.replace(' ', '').lower()
        employee = Employee.query.filter(
            func.lower(func.replace(Employee.first_name + Employee.last_name, ' ', '')) == search_name
        ).first()
        
    if not employee:
        return None
        
    login_record = EmployeeLogin.query.filter_by(employee_id=employee.id).first()
    if login_record and login_record.check_password(password):
        return employee
        
    return None

def generate_otp(email):
    """Generate and save a 6-digit OTP"""
    from backend_v2.models.models import OTPRecord, db
    
    otp_code = ''.join([str(random.randint(0, 9)) for _ in range(6)])
    expires_at = datetime.utcnow() + timedelta(minutes=10)
    
    # Invalidate any previous unused OTPs for this email
    OTPRecord.query.filter_by(email=email, is_used=False).update({'is_used': True})
    
    otp_record = OTPRecord(
        email=email,
        otp_code=otp_code,
        expires_at=expires_at
    )
    db.session.add(otp_record)
    db.session.commit()
    
    return otp_code

def send_otp_email(email, otp_code):
    """Send OTP via Brevo API in a background thread to avoid blocking the request"""
    import threading
    
    def send_email_task():
        if not BREVO_API_KEY:
            logger.error("Brevo API key not configured")
            logger.info(f"OTP for {email}: {otp_code} (API Key missing)")
            return
            
        url = "https://api.brevo.com/v3/smtp/email"
        headers = {
            "accept": "application/json",
            "content-type": "application/json",
            "api-key": BREVO_API_KEY
        }
        
        payload = {
            "sender": {"name": BREVO_SENDER_NAME, "email": BREVO_SENDER_EMAIL},
            "to": [{"email": email}],
            "subject": "Your EMS Password Reset OTP",
            "htmlContent": f"<html><body><p>Your 6-digit OTP for password reset is: <b>{otp_code}</b></p><p>This OTP will expire in 10 minutes.</p></body></html>"
        }
        
        try:
            # Added a timeout to avoid hanging indefinitely
            response = requests.post(url, json=payload, headers=headers, timeout=15)
            if response.status_code == 201:
                logger.info(f"Successfully sent OTP email to {email}")
                return
            logger.error(f"Failed to send email via Brevo: {response.text}")
        except Exception as e:
            logger.error(f"Exception sending email via Brevo: {str(e)}")

    # Start the email sending in a background thread
    threading.Thread(target=send_email_task, daemon=True).start()
    
    # We return True to indicate that the OTP process was initiated successfully
    # Since the OTP is already saved in the database before this call, the user can still verify it
    return True

def verify_otp_code(email, otp_code):
    """Verify the OTP code"""
    from backend_v2.models.models import OTPRecord, db
    
    otp_record = OTPRecord.query.filter_by(
        email=email, 
        otp_code=otp_code, 
        is_used=False
    ).filter(OTPRecord.expires_at > datetime.utcnow()).first()
    
    if otp_record:
        otp_record.is_used = True
        db.session.commit()
        return True
    return False

def update_employee_password(email, new_password):
    """Update employee password in employee_login table"""
    from backend_v2.models.models import Employee, EmployeeLogin, db
    
    employee = Employee.query.filter_by(email=email).first()
    if not employee:
        return False
        
    login_record = EmployeeLogin.query.filter_by(employee_id=employee.id).first()
    if not login_record:
        login_record = EmployeeLogin(employee_id=employee.id)
        db.session.add(login_record)
        
    login_record.set_password(new_password)
    db.session.commit()
    return True


