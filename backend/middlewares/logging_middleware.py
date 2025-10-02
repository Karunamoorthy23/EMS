"""
Logging middleware for request/response logging
"""
from flask import request
import logging
import os

logger = logging.getLogger(__name__)
ENVIRONMENT = os.getenv('FLASK_ENV', 'development')

def log_request_info():
    """Log incoming request information"""
    if ENVIRONMENT == 'development':
        logger.info(f'{request.method} {request.url} - {request.remote_addr}')

def log_response_info(response):
    """Log response information and add CORS headers"""
    if ENVIRONMENT == 'development':
        logger.info(f'Response: {response.status_code}')
    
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
