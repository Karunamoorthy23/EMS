"""
Secure error handling utilities
"""
import os
import logging
from flask import current_app

logger = logging.getLogger(__name__)

def is_development_mode():
    """
    Safely determine if we're in development mode.
    Uses multiple checks to prevent environment variable manipulation.
    """
    try:
        # Use Flask app configuration instead of environment variables
        flask_env = current_app.config.get('FLASK_ENV', '').lower()
        debug_mode = current_app.config.get('DEBUG', False)
        show_detailed_errors = current_app.config.get('SHOW_DETAILED_ERRORS', False)
        
        # Only return True if we're explicitly configured for development
        return flask_env == 'development' and debug_mode and show_detailed_errors
    except RuntimeError:
        # If we're outside app context, fall back to environment variable
        # but this should be avoided in production
        flask_env = os.getenv('FLASK_ENV', '').lower()
        return flask_env == 'development'

def create_error_response(error_message, error_code, exception=None, include_details=False):
    """
    Create a secure error response that only includes details in development.
    
    Args:
        error_message (str): User-friendly error message
        error_code (str): Error code for frontend handling
        exception (Exception, optional): The actual exception
        include_details (bool, optional): Force include details (for specific cases)
    
    Returns:
        dict: Error response dictionary
    """
    response = {
        'error': error_message,
        'code': error_code
    }
    
    # Only include detailed error information in development mode
    if include_details and is_development_mode() and exception:
        response['details'] = str(exception)
        response['debug_info'] = {
            'type': type(exception).__name__,
            'file': getattr(exception, '__traceback__', None)
        }
    
    return response

def log_error_with_context(exception, context=""):
    """
    Log detailed error information server-side only.
    This information never goes to the client.
    """
    logger.error(f"Error in {context}: {str(exception)}", exc_info=True)
