"""
Route logging utility for consistent structured logging across all routes
Provides helper functions for logging route operations with user context
"""
import logging
import json
from datetime import datetime
from flask import request, g
from flask_jwt_extended import get_jwt
from backend_v2.middlewares.logging_middleware import get_user_email, get_request_id, filter_sensitive_data

logger = logging.getLogger(__name__)


def get_route_context():
    """
    Get current route context including user email and request ID.
    
    Returns:
        dict: Route context with user_email and request_id
    """
    return {
        'user_email': get_user_email(),
        'request_id': get_request_id() if hasattr(g, 'request_id') else 'unknown'
    }


def log_route_entry(operation, entity_type=None, entity_id=None, **kwargs):
    """
    Log entry into a route handler.
    
    Args:
        operation: Operation being performed (e.g., 'CREATE', 'GET', 'UPDATE', 'DELETE')
        entity_type: Type of entity (e.g., 'Employee', 'Project', 'Customer')
        entity_id: ID of the entity (if applicable)
        **kwargs: Additional context to include in log
    """
    context = get_route_context()
    
    log_data = {
        'timestamp': datetime.utcnow().isoformat() + 'Z',
        'level': 'INFO',
        'message': f'Route entry: {operation} {entity_type or "operation"}',
        'user_email': context['user_email'],
        'request_id': context['request_id'],
        'method': request.method if request else 'UNKNOWN',
        'path': request.path if request else 'UNKNOWN',
        'operation': operation,
        'entity_type': entity_type,
    }
    
    if entity_id:
        log_data['entity_id'] = entity_id
    
    # Add any additional context (filtered for sensitive data)
    for key, value in kwargs.items():
        if value is not None:
            log_data[key] = filter_sensitive_data(value) if isinstance(value, (dict, list)) else value
    
    # Log in structured format
    if hasattr(request, 'environ') and request.environ.get('FLASK_ENV') == 'development':
        logger.info(
            f"[{context['request_id']}] {operation} {entity_type or 'operation'} - "
            f"User: {context['user_email']}" + 
            (f" - Entity ID: {entity_id}" if entity_id else "")
        )
    else:
        logger.info(json.dumps(log_data))


def log_route_success(operation, entity_type=None, entity_id=None, message=None, **kwargs):
    """
    Log successful completion of a route operation.
    
    Args:
        operation: Operation that was performed
        entity_type: Type of entity
        entity_id: ID of the entity
        message: Custom success message
        **kwargs: Additional context to include in log
    """
    context = get_route_context()
    
    success_message = message or f'{operation} {entity_type or "operation"} completed successfully'
    
    log_data = {
        'timestamp': datetime.utcnow().isoformat() + 'Z',
        'level': 'INFO',
        'message': success_message,
        'user_email': context['user_email'],
        'request_id': context['request_id'],
        'method': request.method if request else 'UNKNOWN',
        'path': request.path if request else 'UNKNOWN',
        'operation': operation,
        'entity_type': entity_type,
        'status': 'success'
    }
    
    if entity_id:
        log_data['entity_id'] = entity_id
    
    # Add any additional context (filtered for sensitive data)
    for key, value in kwargs.items():
        if value is not None:
            log_data[key] = filter_sensitive_data(value) if isinstance(value, (dict, list)) else value
    
    # Log in structured format
    if hasattr(request, 'environ') and request.environ.get('FLASK_ENV') == 'development':
        logger.info(
            f"[{context['request_id']}] ✓ {success_message} - "
            f"User: {context['user_email']}" +
            (f" - Entity ID: {entity_id}" if entity_id else "")
        )
    else:
        logger.info(json.dumps(log_data))


def log_route_error(operation, entity_type=None, entity_id=None, error_message=None, 
                   error_code=None, exception=None, **kwargs):
    """
    Log error in a route handler.
    
    Args:
        operation: Operation that failed
        entity_type: Type of entity
        entity_id: ID of the entity
        error_message: Error message
        error_code: Error code
        exception: Exception object (if any)
        **kwargs: Additional context to include in log
    """
    context = get_route_context()
    
    log_data = {
        'timestamp': datetime.utcnow().isoformat() + 'Z',
        'level': 'ERROR',
        'message': f'Route error: {operation} {entity_type or "operation"} failed',
        'user_email': context['user_email'],
        'request_id': context['request_id'],
        'method': request.method if request else 'UNKNOWN',
        'path': request.path if request else 'UNKNOWN',
        'operation': operation,
        'entity_type': entity_type,
        'status': 'error'
    }
    
    if entity_id:
        log_data['entity_id'] = entity_id
    
    if error_message:
        log_data['error_message'] = error_message
    
    if error_code:
        log_data['error_code'] = error_code
    
    if exception:
        import traceback
        log_data['exception_type'] = type(exception).__name__
        log_data['exception_message'] = str(exception)
        log_data['traceback'] = traceback.format_exc()
    
    # Add any additional context (filtered for sensitive data)
    for key, value in kwargs.items():
        if value is not None:
            log_data[key] = filter_sensitive_data(value) if isinstance(value, (dict, list)) else value
    
    # Log in structured format
    if hasattr(request, 'environ') and request.environ.get('FLASK_ENV') == 'development':
        logger.error(
            f"[{context['request_id']}] ✗ {operation} {entity_type or 'operation'} failed - "
            f"User: {context['user_email']}" +
            (f" - Entity ID: {entity_id}" if entity_id else "") +
            (f" - Error: {error_message}" if error_message else "")
        )
        if exception:
            logger.exception("Exception details:")
    else:
        logger.error(json.dumps(log_data))


def log_route_warning(operation, entity_type=None, entity_id=None, warning_message=None, **kwargs):
    """
    Log warning in a route handler.
    
    Args:
        operation: Operation that generated warning
        entity_type: Type of entity
        entity_id: ID of the entity
        warning_message: Warning message
        **kwargs: Additional context to include in log
    """
    context = get_route_context()
    
    log_data = {
        'timestamp': datetime.utcnow().isoformat() + 'Z',
        'level': 'WARNING',
        'message': warning_message or f'{operation} {entity_type or "operation"} warning',
        'user_email': context['user_email'],
        'request_id': context['request_id'],
        'method': request.method if request else 'UNKNOWN',
        'path': request.path if request else 'UNKNOWN',
        'operation': operation,
        'entity_type': entity_type,
        'status': 'warning'
    }
    
    if entity_id:
        log_data['entity_id'] = entity_id
    
    # Add any additional context (filtered for sensitive data)
    for key, value in kwargs.items():
        if value is not None:
            log_data[key] = filter_sensitive_data(value) if isinstance(value, (dict, list)) else value
    
    # Log in structured format
    if hasattr(request, 'environ') and request.environ.get('FLASK_ENV') == 'development':
        logger.warning(
            f"[{context['request_id']}] ⚠ {warning_message or 'Warning'} - "
            f"User: {context['user_email']}" +
            (f" - Entity ID: {entity_id}" if entity_id else "")
        )
    else:
        logger.warning(json.dumps(log_data))


def log_bulk_operation(operation, entity_type, total_count, success_count=None, 
                     failed_count=None, **kwargs):
    """
    Log bulk operations (e.g., bulk import, bulk update).
    
    Args:
        operation: Operation being performed
        entity_type: Type of entity
        total_count: Total number of items
        success_count: Number of successful items
        failed_count: Number of failed items
        **kwargs: Additional context
    """
    context = get_route_context()
    
    log_data = {
        'timestamp': datetime.utcnow().isoformat() + 'Z',
        'level': 'INFO',
        'message': f'Bulk {operation} {entity_type} operation',
        'user_email': context['user_email'],
        'request_id': context['request_id'],
        'method': request.method if request else 'UNKNOWN',
        'path': request.path if request else 'UNKNOWN',
        'operation': f'BULK_{operation}',
        'entity_type': entity_type,
        'total_count': total_count
    }
    
    if success_count is not None:
        log_data['success_count'] = success_count
    
    if failed_count is not None:
        log_data['failed_count'] = failed_count
    
    # Add any additional context
    for key, value in kwargs.items():
        if value is not None:
            log_data[key] = filter_sensitive_data(value) if isinstance(value, (dict, list)) else value
    
    # Log in structured format
    if hasattr(request, 'environ') and request.environ.get('FLASK_ENV') == 'development':
        logger.info(
            f"[{context['request_id']}] Bulk {operation} {entity_type} - "
            f"Total: {total_count}" +
            (f", Success: {success_count}" if success_count is not None else "") +
            (f", Failed: {failed_count}" if failed_count is not None else "") +
            f" - User: {context['user_email']}"
        )
    else:
        logger.info(json.dumps(log_data))


