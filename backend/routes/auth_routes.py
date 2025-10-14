"""
Authentication routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token, get_jwt_identity, get_jwt
import datetime
import logging
from utils.auth_utils import (
    validate_email_domain, 
    create_user_payload, 
    verify_google_token, 
    authenticate_user,
    get_user_role_from_employee,
    get_user_permissions_from_role,
    ALLOWED_DOMAIN
)

logger = logging.getLogger(__name__)
auth_bp = Blueprint('auth', __name__)

@auth_bp.route('/sso-success', methods=['POST'])
def sso_success():
    """Handle Google OAuth success"""
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'Request body is required', 'code': 'MISSING_BODY'}), 400
        
        email = data.get('email')
        auth_header = request.headers.get('Authorization')
        
        logger.info(f'SSO login attempt: {email}')
        
        if not email:
            return jsonify({'error': 'Email is required', 'code': 'MISSING_EMAIL'}), 400
        
        # Validate email domain
        if not validate_email_domain(email):
            logger.warning(f'Unauthorized domain attempt: {email}')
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
                    logger.warning(f'Email mismatch: token={google_payload.get("email")}, request={email}')
                    return jsonify({
                        'error': 'Email mismatch between token and request',
                        'code': 'EMAIL_MISMATCH'
                    }), 400
                
                logger.info(f'Google token verified successfully for: {email}')
                
            except Exception as e:
                logger.error(f'Google token verification failed: {str(e)}')
                return jsonify({
                    'error': 'Invalid Google token',
                    'code': 'INVALID_GOOGLE_TOKEN'
                }), 401
        
        # Get user role and permissions from employee table
        user_role = get_user_role_from_employee(email)
        user_permissions = get_user_permissions_from_role(email)
        
        # Debug logging
        logger.info(f'Looking up permissions for email: {email}')
        logger.info(f'Found role: {user_role}')
        logger.info(f'Found permissions: {user_permissions}')
        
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
        
        # Debug logging
        logger.info(f'JWT identity will be: {email}')
        logger.info(f'JWT payload: {user_payload}')
        
        # Generate JWT token
        service_token = create_access_token(
            identity=email,
            additional_claims=user_payload
        )
        
        logger.info(f'Service token generated successfully for: {email}')
        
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
        logger.error(f'SSO Success error: {str(e)}')
        return jsonify({
            'error': 'Internal server error during SSO processing',
            'code': 'SSO_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@auth_bp.route('/login', methods=['POST'])
def auth_login():
    """Handle email/password authentication"""
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'Request body is required', 'code': 'MISSING_BODY'}), 400
        
        email = data.get('email')
        password = data.get('password')
        
        logger.info(f'Email login attempt: {email}')
        
        if not email or not password:
            return jsonify({
                'error': 'Email and password are required',
                'code': 'MISSING_CREDENTIALS'
            }), 400
        
        # Validate email domain
        if not validate_email_domain(email):
            return jsonify({
                'error': f'Unauthorized domain. Only {ALLOWED_DOMAIN} emails are allowed.',
                'code': 'UNAUTHORIZED_DOMAIN'
            }), 403
        
        # Authenticate user
        user = authenticate_user(email, password)
        if not user:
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
        
        logger.info(f'Email login successful for: {email}')
        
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
        logger.error(f'Email login error: {str(e)}')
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
            current_user = get_jwt_identity()
            claims = get_jwt()
            
            return jsonify({
                'message': 'Token is valid',
                'user': current_user,
                'claims': claims,
                'valid': True
            })
            
        except Exception as e:
            logger.error(f'Token validation error: {str(e)}')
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
            current_user = get_jwt_identity()
            claims = get_jwt()
            
            # Create new token with updated timestamp
            new_claims = dict(claims)
            new_claims['iat'] = datetime.datetime.utcnow().timestamp()
            
            new_token = create_access_token(
                identity=current_user,
                additional_claims=new_claims
            )
            
            logger.info(f'Token refreshed for: {current_user}')
            
            return jsonify({
                'token': new_token,
                'message': 'Token refreshed successfully'
            })
            
        except Exception as e:
            logger.error(f'Token refresh error: {str(e)}')
            return jsonify({
                'error': 'Error refreshing token',
                'code': 'REFRESH_ERROR'
            }), 500
    
    return _refresh()

@auth_bp.route('/logout', methods=['POST'])
def auth_logout():
    """Logout endpoint"""
    # In a real implementation, you might want to blacklist the token
    return jsonify({'message': 'Logout successful'})


