from flask import Flask, request, jsonify, make_response
from flask_cors import CORS
from flask_jwt_extended import JWTManager, jwt_required, create_access_token, get_jwt_identity, get_jwt
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
import os
import datetime
import logging
from functools import wraps
import json
import base64
from dotenv import load_dotenv
from models import db, User, Employee

# Load environment variables
load_dotenv('flask.env')

app = Flask(__name__)

# Configuration
app.config['JWT_SECRET_KEY'] = os.getenv('JWT_SECRET_KEY', 'your-super-secret-jwt-key-change-this-in-production')
app.config['JWT_ACCESS_TOKEN_EXPIRES'] = datetime.timedelta(days=7)
app.config['JWT_ALGORITHM'] = 'HS256'

# Database Configuration
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL', 'postgresql://postgres:password@localhost:5432/employee_management')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

# Initialize extensions
db.init_app(app)
jwt = JWTManager(app)
CORS(app, 
     origins=os.getenv('FRONTEND_ORIGINS', 'http://localhost:3000,http://localhost:5173').split(','),
     supports_credentials=True,
     allow_headers=['Authorization', 'Content-Type', 'Accept'],
     methods=['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
)

# Configuration constants
ALLOWED_DOMAIN = os.getenv('ALLOWED_DOMAIN', '@squareshift.co')
GOOGLE_CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID')
PORT = int(os.getenv('PORT', 8080))
ENVIRONMENT = os.getenv('FLASK_ENV', 'development')

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Mock user database for email/password authentication
MOCK_USERS = [
    {'email': 'admin@squareshift.co', 'password': 'admin123', 'name': 'Admin User', 'role': 'admin'},
    {'email': 'user@squareshift.co', 'password': 'user123', 'name': 'Regular User', 'role': 'user'},
    {'email': 'demo@squareshift.co', 'password': 'demo123', 'name': 'Demo User', 'role': 'demo'},
]

# Utility functions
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

# Error handlers
@app.errorhandler(400)
def bad_request(error):
    return jsonify({'error': 'Bad request', 'code': 'BAD_REQUEST'}), 400

@app.errorhandler(401)
def unauthorized(error):
    return jsonify({'error': 'Unauthorized', 'code': 'UNAUTHORIZED'}), 401

@app.errorhandler(403)
def forbidden(error):
    return jsonify({'error': 'Forbidden', 'code': 'FORBIDDEN'}), 403

@app.errorhandler(404)
def not_found(error):
    return jsonify({'error': 'Endpoint not found', 'code': 'NOT_FOUND'}), 404

@app.errorhandler(500)
def internal_error(error):
    logger.error(f"Internal server error: {str(error)}")
    return jsonify({
        'error': 'Internal server error',
        'code': 'INTERNAL_ERROR',
        'details': str(error) if ENVIRONMENT == 'development' else None
    }), 500

# JWT error handlers
@jwt.expired_token_loader
def expired_token_callback(jwt_header, jwt_payload):
    return jsonify({'error': 'Token has expired', 'code': 'TOKEN_EXPIRED'}), 401

@jwt.invalid_token_loader
def invalid_token_callback(error):
    return jsonify({'error': 'Invalid token', 'code': 'INVALID_TOKEN'}), 401

@jwt.unauthorized_loader
def missing_token_callback(error):
    return jsonify({'error': 'Access token required', 'code': 'NO_TOKEN'}), 401

# Health check endpoint
@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.datetime.utcnow().isoformat(),
        'environment': ENVIRONMENT,
        'google_sso_configured': bool(GOOGLE_CLIENT_ID)
    })

# SSO Success endpoint
@app.route('/sso-success', methods=['POST'])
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
        if auth_header and GOOGLE_CLIENT_ID:
            try:
                google_token = auth_header.replace('Bearer ', '')
                google_payload = verify_google_token(google_token)
                
                # Ensure email matches
                if google_payload.get('email') != email:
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
        
        # Create user payload
        user_payload = create_user_payload(
            email=email,
            name=google_payload.get('name') if google_payload else None,
            picture=google_payload.get('picture') if google_payload else None,
            login_method='google_sso' if google_payload else 'email',
            google_sub=google_payload.get('sub') if google_payload else None
        )
        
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
            'details': str(e) if ENVIRONMENT == 'development' else None
        }), 500

# Email/Password login endpoint
@app.route('/auth/login', methods=['POST'])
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
        
        # Create user payload
        user_payload = create_user_payload(
            email=user['email'],
            name=user['name'],
            login_method='email_password'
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
                'role': user.get('role', 'user')
            },
            'message': 'Login successful'
        })
        
    except Exception as e:
        logger.error(f'Email login error: {str(e)}')
        return jsonify({
            'error': 'Internal server error during login',
            'code': 'LOGIN_ERROR',
            'details': str(e) if ENVIRONMENT == 'development' else None
        }), 500

# Token validation endpoint
@app.route('/validate', methods=['GET'])
@jwt_required()
def validate_token():
    """Validate JWT token"""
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

# Refresh token endpoint
@app.route('/auth/refresh', methods=['POST'])
@jwt_required()
def refresh_token():
    """Refresh JWT token"""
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

# Logout endpoint
@app.route('/auth/logout', methods=['POST'])
def auth_logout():
    """Logout endpoint"""
    # In a real implementation, you might want to blacklist the token
    return jsonify({'message': 'Logout successful'})

# Protected route example
@app.route('/api/user/profile', methods=['GET'])
@jwt_required()
def get_user_profile():
    """Get current user profile"""
    try:
        current_user = get_jwt_identity()
        claims = get_jwt()
        
        return jsonify({
            'email': current_user,
            'name': claims.get('name'),
            'picture': claims.get('picture'),
            'login_method': claims.get('login_method'),
            'domain': claims.get('domain'),
            'email_verified': claims.get('email_verified')
        })
        
    except Exception as e:
        logger.error(f'Get profile error: {str(e)}')
        return jsonify({
            'error': 'Error retrieving user profile',
            'code': 'PROFILE_ERROR'
        }), 500

# CORS preflight handling
@app.before_request
def handle_preflight():
    if request.method == "OPTIONS":
        response = make_response()
        response.headers.add("Access-Control-Allow-Origin", "*")
        response.headers.add('Access-Control-Allow-Headers', "*")
        response.headers.add('Access-Control-Allow-Methods', "*")
        return response

# Request logging middleware
@app.before_request
def log_request_info():
    if ENVIRONMENT == 'development':
        logger.info(f'{request.method} {request.url} - {request.remote_addr}')

@app.after_request
def log_response_info(response):
    if ENVIRONMENT == 'development':
        logger.info(f'Response: {response.status_code}')
    return response

if __name__ == '__main__':
    logger.info(f'🚀 Employee App Backend Server starting on port {PORT}')
    logger.info(f'📍 Environment: {ENVIRONMENT}')
    logger.info(f'🔐 Allowed domain: {ALLOWED_DOMAIN}')
    logger.info(f'🔑 Google SSO: {"Enabled" if GOOGLE_CLIENT_ID else "Disabled (no client ID)"}')
    logger.info(f'⚡ Health check: http://localhost:{PORT}/health')
    
    app.run(
        host='0.0.0.0',
        port=PORT,
        debug=ENVIRONMENT == 'development'
    )
