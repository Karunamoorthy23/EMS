"""
Enhanced logging middleware for structured request/response logging
Includes user email tracking, request ID generation, and sensitive data filtering
"""
from flask import request, g, jsonify
from flask_jwt_extended import get_jwt, verify_jwt_in_request
import logging
import os
import uuid
import time
import json
from datetime import datetime
import traceback

logger = logging.getLogger(__name__)
ENVIRONMENT = os.getenv('FLASK_ENV')

# Sensitive field patterns to filter (case-insensitive)
SENSITIVE_FIELDS = [
    'password', 'password_hash', 'old_password', 'new_password', 'confirm_password',
    'token', 'access_token', 'refresh_token', 'api_token', 'bearer_token',
    'secret', 'secret_key', 'api_secret', 'client_secret',
    'api_key', 'apikey', 'apiKey', 'api_key_id',
    'credential', 'credentials', 'auth_credential',
    'authorization', 'auth_header',
    'cookie', 'session', 'session_id', 'session_token',
    'ssn', 'social_security_number', 'social_security',
    'credit_card', 'card_number', 'cvv', 'cvc',
    'pin', 'pincode', 'passcode'
]


def filter_sensitive_data(data, max_depth=10):
    """
    Recursively filter sensitive data from dictionaries and lists.
    Replaces sensitive field values with [FILTERED]
    
    Args:
        data: The data structure to filter (dict, list, or primitive)
        max_depth: Maximum recursion depth to prevent infinite loops
    
    Returns:
        Filtered data structure
    """
    if max_depth <= 0:
        return data
    
    if isinstance(data, dict):
        filtered = {}
        for key, value in data.items():
            # Check if key contains any sensitive field pattern (case-insensitive)
            key_lower = key.lower()
            is_sensitive = any(sensitive_field in key_lower for sensitive_field in SENSITIVE_FIELDS)
            
            if is_sensitive:
                filtered[key] = "[FILTERED]"
            elif isinstance(value, (dict, list)):
                filtered[key] = filter_sensitive_data(value, max_depth - 1)
            else:
                filtered[key] = value
        return filtered
    
    elif isinstance(data, list):
        return [filter_sensitive_data(item, max_depth - 1) for item in data]
    
    else:
        return data


def get_user_email():
    """
    Safely extract user email from JWT token.
    Returns 'anonymous' if no valid JWT token is present.
    
    Returns:
        str: User email or 'anonymous'
    """
    try:
        # Try to verify JWT and get claims (optional=True means no exception if no token)
        try:
            verify_jwt_in_request(optional=True)
            claims = get_jwt()
            
            if claims and isinstance(claims, dict):
                # Extract email from JWT claims
                user_email = claims.get('email')
                if user_email:
                    return user_email
        except Exception:
            # JWT verification failed, try alternative method
            pass
        
        # Fallback: try to get from request identity if available
        try:
            from flask_jwt_extended import get_jwt_identity
            identity = get_jwt_identity()
            if identity and isinstance(identity, str) and '@' in identity:
                return identity
        except Exception:
            pass
            
    except Exception:
        # Any other error - return anonymous
        pass
    
    return 'anonymous'


def get_request_id():
    """
    Get or generate request ID from Flask g context.
    Creates a new UUID if not present.
    
    Returns:
        str: Request ID (UUID)
    """
    if not hasattr(g, 'request_id'):
        g.request_id = str(uuid.uuid4())
    return g.request_id


def get_request_start_time():
    """
    Get request start time from Flask g context.
    Creates a new timestamp if not present.
    
    Returns:
        float: Request start time (Unix timestamp)
    """
    if not hasattr(g, 'request_start_time'):
        g.request_start_time = time.time()
    return g.request_start_time


def log_request_info():
    """
    Log incoming request information with structured logging.
    Extracts user email and filters sensitive data.
    """
    # Get request start time
    get_request_start_time()
    
    # Extract user email
    user_email = get_user_email()
    
    # Get request details
    method = request.method
    path = request.path
    user_agent = request.headers.get('User-Agent', '')
    
    # Build structured log data
    log_data = {
        'timestamp': datetime.utcnow().isoformat() + 'Z',
        'level': 'INFO',
        'message': 'API request started',
        'user_email': user_email,
        'method': method,
        'path': path,
        'user_agent': user_agent
    }
    
    # Log in structured format
    if ENVIRONMENT == 'development':
        # Human-readable format for development
        logger.info(
            f"{method} {path} - User: {user_email}"
        )
    else:
        # JSON format for production
        logger.info(json.dumps(log_data))


def log_response_info(response):
    """
    Log response information with structured logging.
    Includes status code, duration, and user email.
    Also handles CORS headers.
    """
    # Get request context
    user_email = get_user_email()
    start_time = get_request_start_time()
    
    # Calculate duration
    duration_ms = int((time.time() - start_time) * 1000)
    
    # Get response details
    status_code = response.status_code
    method = request.method
    path = request.path
    
    # Determine log level based on status code
    if status_code >= 500:
        log_level = 'ERROR'
        message = 'API request failed with server error'
    elif status_code >= 400:
        log_level = 'WARNING'
        message = 'API request completed with client error'
    else:
        log_level = 'INFO'
        message = 'API request completed'
    
    # Get response size if available
    response_size = None
    try:
        if hasattr(response, 'content_length') and response.content_length:
            response_size = response.content_length
    except Exception:
        pass
    
    # Build structured log data
    log_data = {
        'timestamp': datetime.utcnow().isoformat() + 'Z',
        'level': log_level,
        'message': message,
        'user_email': user_email,
        'method': method,
        'path': path,
        'status_code': status_code,
        'duration_ms': duration_ms
    }
    
    if response_size:
        log_data['response_size_bytes'] = response_size
    
    # Try to extract error information from response if it's an error
    if status_code >= 400:
        try:
            # Try to get error details from JSON response
            if response.is_json:
                response_data = response.get_json()
                if isinstance(response_data, dict):
                    if 'error' in response_data:
                        log_data['error_message'] = response_data.get('error')
                    if 'code' in response_data:
                        log_data['error_code'] = response_data.get('code')
        except Exception:
            pass
    
    # Log in structured format
    if ENVIRONMENT == 'development':
        # Human-readable format for development
        logger.log(
            getattr(logging, log_level),
            f"{method} {path} - Status: {status_code} - Duration: {duration_ms}ms - User: {user_email}"
        )
    else:
        # JSON format for production
        logger.log(getattr(logging, log_level), json.dumps(log_data))
    
    # Add CORS headers to all responses
    origin = request.headers.get('Origin')
    allowed_origins = [
        'http://localhost:3000',
        'http://localhost:5173',
        'https://employee-app-475124303668.us-central1.run.app',
        'https://employee-fe-prod-475124303668.us-central1.run.app',
        'https://iapps.squareshift.co',
        'https://t-iapps.squareshift.co'
    ]
    
    if origin in allowed_origins:
        response.headers['Access-Control-Allow-Origin'] = origin
    else:
        response.headers['Access-Control-Allow-Origin'] = 'https://employee-app-475124303668.us-central1.run.app'
    
    response.headers['Access-Control-Allow-Credentials'] = 'true'
    response.headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type, Accept'
    response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS'
    
    return response
