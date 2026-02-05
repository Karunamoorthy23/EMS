"""
Authentication routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token, get_jwt_identity, get_jwt
import datetime
import logging
from backend_v2.utils.auth_utils import (
    validate_email_domain, 
    create_user_payload, 
    verify_google_token, 
    authenticate_user,
    get_user_role_from_employee,
    get_user_permissions_from_role,
    ALLOWED_DOMAIN
)
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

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
        
        email = data.get('email')
        password = data.get('password')
        
        if not email or not password:
            log_route_error('POST', 'Login', error_message='Email and password are required', error_code='MISSING_CREDENTIALS')
            return jsonify({
                'error': 'Email and password are required',
                'code': 'MISSING_CREDENTIALS'
            }), 400
        
        # Validate email domain
        if not validate_email_domain(email):
            log_route_warning('POST', 'Login', warning_message=f'Unauthorized domain attempt: {email}', error_code='UNAUTHORIZED_DOMAIN')
            return jsonify({
                'error': f'Unauthorized domain. Only {ALLOWED_DOMAIN} emails are allowed.',
                'code': 'UNAUTHORIZED_DOMAIN'
            }), 403
        
        # Authenticate user
        user = authenticate_user(email, password)
        if not user:
            log_route_warning('POST', 'Login', warning_message='Invalid credentials', error_code='INVALID_CREDENTIALS')
            return jsonify({
                'error': 'Invalid email or password',
                'code': 'INVALID_CREDENTIALS'
            }), 401
        
        # Get user role and permissions from employee table
        user_role = get_user_role_from_employee(user['email'])
        user_permissions = get_user_permissions_from_role(user['email'])
        
        # Create user payload
        user_payload = create_user_payload(
            email=user['email'],
            name=user['name'],
            login_method='email_password',
            role=user_role,
            permissions=user_permissions
        )
        
        # Generate JWT token
        token = create_access_token(
            identity=email,
            additional_claims=user_payload
        )
        
        log_route_success('POST', 'Login', entity_id=email, login_method=user_payload['login_method'], role=user_payload.get('role'))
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


