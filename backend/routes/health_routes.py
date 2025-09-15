"""
Health check and system routes
"""
from flask import Blueprint, jsonify
import datetime
import os

health_bp = Blueprint('health', __name__)

@health_bp.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.datetime.utcnow().isoformat(),
        'environment': os.getenv('FLASK_ENV', 'development'),
        'google_sso_configured': bool(os.getenv('GOOGLE_CLIENT_ID'))
    })


