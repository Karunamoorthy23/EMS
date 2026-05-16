"""
Authentication routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token, get_jwt_identity, get_jwt
import datetime
import logging
from backend_v2.services.auth_service import (
    validate_email_domain, 
    create_user_payload, 
    verify_google_token, 
    authenticate_user,
    authenticate_employee,
    generate_otp,
    send_otp_email,
    verify_otp_code,
    update_employee_password,
    get_user_role_from_employee,
    get_user_permissions_from_role,
    ALLOWED_DOMAIN
)
from backend_v2.utils.logger import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
auth_bp = Blueprint('auth', __name__)

@auth_bp.route('/sso-success', methods=['POST'])
def sso_success():
    """Handle Google OAuth success"""
    try:
        log_route_entry('POST', 'SSO', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        if not data:
            log_route_error('POST', 'SSO', error_message='Request body is required', error_code='MISSING_BODY')
            return jsonify({'error': 'Request body is required', 'code': 'MISSING_BODY'}), 400
        
        email = data.get('email')
        auth_header = request.headers.get('Authorization')
        
        if not email:
            log_route_error('POST', 'SSO', error_message='Email is required', error_code='MISSING_EMAIL')
            return jsonify({'error': 'Email is required', 'code': 'MISSING_EMAIL'}), 400
        
        # Validate email domain
        if not validate_email_domain(email):
            log_route_warning('POST', 'SSO', warning_message=f'Unauthorized domain attempt: {email}', error_code='UNAUTHORIZED_DOMAIN')
            return jsonify({
                'error': f'Unauthorized domain. Only {ALLOWED_DOMAIN} emails are allowed.',
                'code': 'UNAUTHORIZED_DOMAIN'
            }), 403
        
        # Verify Google token if provided
        google_payload = None
        if auth_header:
            try:
                google_token = auth_header.replace('Bearer ', '')
                google_payload = verify_google_token(google_token)
                
                # Debug logging
                logger.info(f'Google payload email: {google_payload.get("email")}')
                logger.info(f'Request body email: {email}')
                logger.info(f'Google payload sub: {google_payload.get("sub")}')
                
                # Ensure email matches
                if google_payload.get('email') != email:
                    log_route_warning('POST', 'SSO', warning_message=f'Email mismatch: token={google_payload.get("email")}, request={email}', error_code='EMAIL_MISMATCH')
                    return jsonify({
                        'error': 'Email mismatch between token and request',
                        'code': 'EMAIL_MISMATCH'
                    }), 400
                
            except Exception as e:
                log_route_error('POST', 'SSO', error_message=f'Google token verification failed: {str(e)}', error_code='INVALID_GOOGLE_TOKEN', exception=e)
                return jsonify({
                    'error': 'Invalid Google token',
                    'code': 'INVALID_GOOGLE_TOKEN'
                }), 401
        
        # Get user role and permissions from employee table
        user_role = get_user_role_from_employee(email)
        user_permissions = get_user_permissions_from_role(email)
        
        # Create user payload
        user_payload = create_user_payload(
            email=email,
            name=google_payload.get('name') if google_payload else None,
            picture=google_payload.get('picture') if google_payload else None,
            login_method='google_sso' if google_payload else 'email',
            google_sub=google_payload.get('sub') if google_payload else None,
            role=user_role,
            permissions=user_permissions
        )
        
        # Generate JWT token
        service_token = create_access_token(
            identity=email,
            additional_claims=user_payload
        )
        
        log_route_success('POST', 'SSO', entity_id=email, login_method=user_payload['login_method'], role=user_role)
        return jsonify({
            'token': service_token,
            'message': 'Authentication successful',
            'user': {
                'email': user_payload['email'],
                'name': user_payload['name'],
                'picture': user_payload.get('picture'),
                'login_method': user_payload['login_method']
            }
        })
        
    except Exception as e:
        log_route_error('POST', 'SSO', error_message=str(e), error_code='SSO_ERROR', exception=e)
        return jsonify({
            'error': 'Internal server error during SSO processing',
            'code': 'SSO_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@auth_bp.route('/login', methods=['POST'])
def auth_login():
    """Handle email/password authentication"""
    try:
        log_route_entry('POST', 'Login', **{'email': request.get_json().get('email') if request.get_json() else None})
        data = request.get_json()
        if not data:
            log_route_error('POST', 'Login', error_message='Request body is required', error_code='MISSING_BODY')
            return jsonify({'error': 'Request body is required', 'code': 'MISSING_BODY'}), 400
        
        email = data.get('email') or data.get('username')
        password = data.get('password')
        
        if not email or not password:
            log_route_error('POST', 'Login', error_message='Email/Username and password are required', error_code='MISSING_CREDENTIALS')
            return jsonify({
                'error': 'Email/Username and password are required',
                'code': 'MISSING_CREDENTIALS'
            }), 400
        
        # 1. Try regular User table auth (for admin/demo/sso bypass)
        # We also check if it matches the 'pass' test account in authenticate_user
        user = authenticate_user(email, password)
        
        # 2. If not found in users table, try EmployeeLogin table auth
        employee = None
        if not user:
            employee = authenticate_employee(email, password)
            
        if not user and not employee:
            log_route_warning('POST', 'Login', warning_message='Invalid credentials', error_code='INVALID_CREDENTIALS')
            return jsonify({
                'error': 'Invalid email/username or password',
                'code': 'INVALID_CREDENTIALS'
            }), 401
            
        # Get data from either user or employee
        target_email = user['email'] if user else employee.email
        target_name = user['name'] if user else f"{employee.first_name} {employee.last_name}"
        
        # Get user role and permissions from employee table
        user_role = get_user_role_from_employee(target_email)
        user_permissions = get_user_permissions_from_role(target_email)
        
        # Fallback for admin/sso users if role not in employee table
        if user and not user_role:
            user_role = user.get('role')
        
        # Create user payload
        user_payload = create_user_payload(
            email=target_email,
            name=target_name,
            login_method='email_password',
            role=user_role,
            permissions=user_permissions
        )
        
        # Generate JWT token
        token = create_access_token(
            identity=target_email,
            additional_claims=user_payload
        )
        
        log_route_success('POST', 'Login', entity_id=target_email, login_method=user_payload['login_method'], role=user_payload.get('role'))
        return jsonify({
            'token': token,
            'user': {
                'email': user_payload['email'],
                'name': user_payload['name'],
                'login_method': user_payload['login_method'],
                'role': user_payload.get('role'),
                'permissions': user_payload.get('permissions', [])
            },
            'message': 'Login successful'
        })
        
    except Exception as e:
        log_route_error('POST', 'Login', error_message=str(e), error_code='LOGIN_ERROR', exception=e)
        return jsonify({
            'error': 'Internal server error during login',
            'code': 'LOGIN_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@auth_bp.route('/validate', methods=['GET'])
def validate_token():
    """Validate JWT token"""
    from flask_jwt_extended import jwt_required
    
    @jwt_required()
    def _validate():
        try:
            log_route_entry('GET', 'TokenValidation')
            current_user = get_jwt_identity()
            claims = get_jwt()
            
            log_route_success('GET', 'TokenValidation', entity_id=current_user)
            return jsonify({
                'message': 'Token is valid',
                'user': current_user,
                'claims': claims,
                'valid': True
            })
            
        except Exception as e:
            log_route_error('GET', 'TokenValidation', error_message=str(e), error_code='VALIDATION_ERROR', exception=e)
            return jsonify({
                'error': 'Error validating token',
                'code': 'VALIDATION_ERROR'
            }), 500
    
    return _validate()

@auth_bp.route('/refresh', methods=['POST'])
def refresh_token():
    """Refresh JWT token"""
    from flask_jwt_extended import jwt_required
    
    @jwt_required()
    def _refresh():
        try:
            log_route_entry('POST', 'TokenRefresh')
            current_user = get_jwt_identity()
            claims = get_jwt()
            
            # Create new token with updated timestamp
            new_claims = dict(claims)
            new_claims['iat'] = datetime.datetime.utcnow().timestamp()
            
            new_token = create_access_token(
                identity=current_user,
                additional_claims=new_claims
            )
            
            log_route_success('POST', 'TokenRefresh', entity_id=current_user)
            return jsonify({
                'token': new_token,
                'message': 'Token refreshed successfully'
            })
            
        except Exception as e:
            log_route_error('POST', 'TokenRefresh', error_message=str(e), error_code='REFRESH_ERROR', exception=e)
            return jsonify({
                'error': 'Error refreshing token',
                'code': 'REFRESH_ERROR'
            }), 500
    
    return _refresh()

@auth_bp.route('/logout', methods=['POST'])
def auth_logout():
    """Logout endpoint"""
    try:
        log_route_entry('POST', 'Logout')
        # In a real implementation, you might want to blacklist the token
        log_route_success('POST', 'Logout', message='Logout successful')
        return jsonify({'message': 'Logout successful'})
    except Exception as e:
        log_route_error('POST', 'Logout', error_message=str(e), exception=e)
        return jsonify({'error': 'Logout failed'}), 500

@auth_bp.route('/forgot-password', methods=['POST'])
def forgot_password():
    """Initiate forgot password flow"""
    try:
        log_route_entry('POST', 'ForgotPassword')
        data = request.get_json()
        email = data.get('email')
        
        if not email:
            return jsonify({'error': 'Email is required'}), 400
            
        from backend_v2.models.models import Employee
        employee = Employee.query.filter_by(email=email.lower()).first()
        
        if not employee:
            log_route_warning('POST', 'ForgotPassword', warning_message=f'Email not found: {email}', error_code='EMAIL_NOT_FOUND')
            return jsonify({'error': 'Email not found in employee records'}), 404
            
        otp_code = generate_otp(email)
        email_sent = send_otp_email(email, otp_code)
        
        if email_sent:
            log_route_success('POST', 'ForgotPassword', entity_id=email, message='OTP sent')
            return jsonify({'message': 'OTP sent successfully to your email'})
        else:
            # If email failed to send, we might still want to return success in dev with a debug message
            if not os.getenv('BREVO_API_KEY'):
                log_route_warning('POST', 'ForgotPassword', warning_message='Brevo API key missing, OTP logged instead')
                return jsonify({
                    'message': 'OTP generated (Debug mode)', 
                    'otp_debug': otp_code if request.environ.get('FLASK_ENV') == 'development' else None
                })
            
            log_route_error('POST', 'ForgotPassword', error_message='Failed to send email via Brevo')
            return jsonify({'error': 'Failed to send OTP email. Please contact admin.'}), 500
            
    except Exception as e:
        log_route_error('POST', 'ForgotPassword', error_message=str(e), exception=e)
        return jsonify({'error': 'Internal server error during forgot password process'}), 500

@auth_bp.route('/verify-otp', methods=['POST'])
def verify_otp():
    """Verify OTP code"""
    try:
        log_route_entry('POST', 'VerifyOTP')
        data = request.get_json()
        email = data.get('email')
        otp_code = data.get('otp')
        
        if not email or not otp_code:
            return jsonify({'error': 'Email and OTP are required'}), 400
            
        if verify_otp_code(email, otp_code):
            log_route_success('POST', 'VerifyOTP', entity_id=email, message='OTP verified')
            return jsonify({'message': 'OTP verified successfully', 'verified': True})
        else:
            log_route_warning('POST', 'VerifyOTP', warning_message=f'Invalid OTP for {email}', error_code='INVALID_OTP')
            return jsonify({'error': 'Invalid or expired OTP', 'verified': False}), 400
            
    except Exception as e:
        log_route_error('POST', 'VerifyOTP', error_message=str(e), exception=e)
        return jsonify({'error': 'Internal server error during OTP verification'}), 500

@auth_bp.route('/reset-password', methods=['POST'])
def reset_password():
    """Reset password"""
    try:
        log_route_entry('POST', 'ResetPassword')
        data = request.get_json()
        email = data.get('email')
        new_password = data.get('password')
        
        if not email or not new_password:
            return jsonify({'error': 'Email and new password are required'}), 400
            
        if update_employee_password(email, new_password):
            log_route_success('POST', 'ResetPassword', entity_id=email, message='Password updated')
            return jsonify({'message': 'Password reset successful'})
        else:
            log_route_error('POST', 'ResetPassword', error_message=f'Failed to update password for {email}')
            return jsonify({'error': 'Failed to reset password'}), 500
            
    except Exception as e:
        log_route_error('POST', 'ResetPassword', error_message=str(e), exception=e)
        return jsonify({'error': 'Internal server error during password reset'}), 500
