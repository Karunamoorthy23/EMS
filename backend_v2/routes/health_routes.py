"""
Health check and system routes
"""
from flask import Blueprint, jsonify
import datetime
import os
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error

health_bp = Blueprint('health', __name__)

@health_bp.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    try:
        log_route_entry('GET', 'HealthCheck')
        
        response_data = {
            'status': 'healthy',
            'timestamp': datetime.datetime.utcnow().isoformat(),
            'environment': os.getenv('FLASK_ENV', 'development'),
            'google_sso_configured': bool(os.getenv('GOOGLE_CLIENT_ID'))
        }
        
        log_route_success('GET', 'HealthCheck', message='Health check completed')
        return jsonify(response_data)
    except Exception as e:
        log_route_error('GET', 'HealthCheck', error_message=str(e), exception=e)
        return jsonify({
            'status': 'unhealthy',
            'error': 'Health check failed'
        }), 500


