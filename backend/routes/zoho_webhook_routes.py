"""
Zoho webhook routes for handling employee updates from Zoho People

Table Structure (pending_updates):
- id: Primary key
- zoho_link_id: Zoho employee ID (indexed)
- employee_id: Employee ID (indexed, nullable)
- email: Email address (indexed, nullable)
- update_type: 'CREATE' or 'UPDATE'
- status: 'PENDING', 'APPROVED', or 'REJECTED'
- normalized_data: JSONB with employee data ready to apply
- reviewed_by: User ID who reviewed (nullable)
- created_at: Timestamp when created
- updated_at: Timestamp when last updated
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
import logging
from datetime import datetime

from database.models import db, PendingUpdate
from middlewares.permission_middleware import require_permission
from utils.zoho_utils import (
    validate_zoho_webhook_signature,
    normalize_zoho_employee_data,
    find_existing_employee,
    get_zoho_webhook_secret
)

logger = logging.getLogger(__name__)
zoho_webhook_bp = Blueprint('zoho_webhook', __name__)


@zoho_webhook_bp.route('/onboarding/zoho', methods=['POST'])
def handle_zoho_onboarding_webhook():
    """
    Handle Zoho People onboarding webhook from API Gateway
    
    Expected payload structure:
    {
        "zoho_id": "123456789",
        "email_address": "john.doe@company.com",
        "employee_id": "EMP001",
        "first_name": "John",
        "last_name": "Doe",
        ... (other employee fields)
    }
    
    Returns:
        200: Webhook received and stored successfully
        400: Invalid payload or missing required fields
        401: Invalid webhook signature
        500: Server error
    """
    try:
        # Get raw request body for signature validation
        try:
            raw_body_bytes = request.data
            if not raw_body_bytes:
                logger.error('Received webhook with empty request body')
                return jsonify({
                    'error': 'Empty request body',
                    'code': 'EMPTY_BODY'
                }), 400
            raw_body = raw_body_bytes.decode('utf-8')
        except (UnicodeDecodeError, AttributeError) as e:
            logger.error(f'Error decoding request body: {str(e)}')
            return jsonify({
                'error': 'Invalid request encoding',
                'code': 'INVALID_ENCODING'
            }), 400
        
        # Get parsed JSON payload
        payload = request.get_json()
        if not payload:
            logger.error('Received webhook with no JSON payload')
            return jsonify({
                'error': 'Invalid JSON payload',
                'code': 'INVALID_PAYLOAD'
            }), 400
        
        # Get webhook signature from headers
        zoho_signature = request.headers.get('X-Zoho-Signature')
        if not zoho_signature:
            logger.warning('Received webhook without signature header')
            # In production, you might want to reject unsigned webhooks
            # For now, we'll allow it but log a warning
            # return jsonify({'error': 'Missing signature', 'code': 'MISSING_SIGNATURE'}), 401
        
        # Validate webhook signature if signature is provided
        if zoho_signature:
            try:
                secret = get_zoho_webhook_secret()
                if not validate_zoho_webhook_signature(raw_body, zoho_signature, secret):
                    logger.error('Invalid webhook signature')
                    return jsonify({
                        'error': 'Invalid webhook signature',
                        'code': 'INVALID_SIGNATURE'
                    }), 401
            except ValueError as e:
                # Secret not configured - log warning but continue (for development)
                logger.warning(f'Webhook secret not configured: {str(e)}')
        
        # Get client IP for logging
        client_ip = request.headers.get('X-Forwarded-For', '').split(',')[0].strip()
        if not client_ip:
            client_ip = request.remote_addr
        
        # Get trace context for logging
        trace_context = request.headers.get('X-Cloud-Trace-Context', '')
        
        logger.info(f'Zoho webhook received [Trace: {trace_context}] from IP: {client_ip}')
        logger.debug(f'Webhook payload: {payload}')
        
        # Normalize Zoho payload to match Employee model
        try:
            normalized_data = normalize_zoho_employee_data(payload)
        except Exception as e:
            logger.error(f'Error normalizing Zoho payload: {str(e)}')
            return jsonify({
                'error': 'Failed to normalize employee data',
                'code': 'NORMALIZATION_ERROR',
                'details': str(e)
            }), 400
        
        # Validate required fields (check for None, empty string, or missing)
        required_fields = ['zoho_link_id', 'employee_id', 'first_name', 'last_name', 'email']
        missing_fields = [
            field for field in required_fields 
            if field not in normalized_data 
            or normalized_data[field] is None 
            or (isinstance(normalized_data[field], str) and normalized_data[field].strip() == '')
        ]
        
        if missing_fields:
            logger.error(f'Missing required fields: {missing_fields}')
            return jsonify({
                'error': f'Missing required fields: {", ".join(missing_fields)}',
                'code': 'MISSING_REQUIRED_FIELDS',
                'missing_fields': missing_fields
            }), 400
        
        # Check if employee already exists (used for both update_type and response)
        existing_employee = find_existing_employee(
            zoho_link_id=normalized_data.get('zoho_link_id'),
            employee_id=normalized_data.get('employee_id'),
            email=normalized_data.get('email')
        )
        
        # Determine update type (CREATE or UPDATE) based on existing employee
        update_type = 'UPDATE' if existing_employee else 'CREATE'
        
        # Check for duplicate pending update (same zoho_link_id with PENDING status)
        # If exists, update it instead of creating duplicate
        # Note: Only updates PENDING records - APPROVED/REJECTED records are not updated
        existing_pending = PendingUpdate.query.filter_by(
            zoho_link_id=normalized_data.get('zoho_link_id'),
            status='PENDING'
        ).first()
        
        if existing_pending:
            logger.info(f'Updating existing pending update (ID: {existing_pending.id}) for zoho_link_id: {normalized_data.get("zoho_link_id")}')
            
            # Update existing pending update with new normalized data
            existing_pending.normalized_data = normalized_data
            existing_pending.update_type = update_type
            existing_pending.employee_id = normalized_data.get('employee_id')
            existing_pending.email = normalized_data.get('email')
            existing_pending.updated_at = datetime.utcnow()
            
            db.session.commit()
            
            logger.info(f'Updated pending update ID: {existing_pending.id}')
            return jsonify({
                'status': 'received',
                'message': 'Webhook received and pending update updated',
                'pending_update_id': existing_pending.id,
                'update_type': update_type,
                'existing_employee': existing_employee.id if existing_employee else None
            }), 200
        
        # Create new pending update record
        # Only stores normalized_data (no raw_payload, webhook_signature, etc.)
        pending_update = PendingUpdate(
            zoho_link_id=normalized_data.get('zoho_link_id'),
            employee_id=normalized_data.get('employee_id'),
            email=normalized_data.get('email'),
            update_type=update_type,
            status='PENDING',
            normalized_data=normalized_data
        )
        
        db.session.add(pending_update)
        db.session.commit()
        
        logger.info(f'Created pending update ID: {pending_update.id} for zoho_link_id: {normalized_data.get("zoho_link_id")}')
        
        return jsonify({
            'status': 'received',
            'message': 'Webhook received and stored in pending updates',
            'pending_update_id': pending_update.id,
            'update_type': update_type,
            'existing_employee': existing_employee.id if existing_employee else None
        }), 200
        
    except Exception as e:
        logger.error(f'Error processing Zoho webhook: {str(e)}', exc_info=True)
        db.session.rollback()
        return jsonify({
            'error': 'Internal server error processing webhook',
            'code': 'INTERNAL_ERROR'
        }), 500


@zoho_webhook_bp.route('/onboarding/zoho', methods=['GET'])
def webhook_info():
    """Provide information about the webhook endpoint"""
    return jsonify({
        'endpoint': '/onboarding/zoho',
        'method': 'POST',
        'description': 'Zoho People onboarding webhook endpoint',
        'required_fields': [
            'zoho_id',
            'email_address',
            'employee_id',
            'first_name',
            'last_name'
        ],
        'optional_fields': [
            'fathers_name',
            'date_of_joining',
            'department',
            'employee_status',
            'employee_type',
            'current_experience',
            'designation',
            'total_experience',
            'work_location',
            'reporting_manager',
            'zoho_role',
            'blood_group',
            'gender',
            'marital_status',
            'aadhaar',
            'passport',
            'pan',
            'mobile_number',
            'personal_email',
            'expertise',
            'onboarding_status',
            'date_of_exit',
            'dob'
        ],
        'headers': {
            'X-Zoho-Signature': 'HMAC-SHA256 signature (optional)',
            'X-Zoho-Timestamp': 'Webhook timestamp (optional)',
            'Content-Type': 'application/json'
        }
    }), 200


@zoho_webhook_bp.route('/api/pending-updates', methods=['GET'])
@jwt_required()
def get_pending_updates():
    """
    Get pending employee updates for notification display
    
    Query parameters:
    - status: Filter by status (PENDING, APPROVED, REJECTED). Default: PENDING
    - limit: Maximum number of records to return. Default: 10
    - offset: Number of records to skip. Default: 0
    
    Returns:
        200: List of pending updates with count
    """
    try:
        # Get query parameters
        status = request.args.get('status', 'PENDING').upper()
        limit = min(int(request.args.get('limit', 10)), 50)  # Max 50 records
        offset = int(request.args.get('offset', 0))
        
        # Validate status
        valid_statuses = ['PENDING', 'APPROVED', 'REJECTED']
        if status not in valid_statuses:
            return jsonify({
                'error': f'Invalid status. Must be one of: {", ".join(valid_statuses)}',
                'code': 'INVALID_STATUS'
            }), 400
        
        # Query pending updates
        query = PendingUpdate.query.filter_by(status=status)
        
        # Get total count
        total_count = query.count()
        
        # Get paginated results, ordered by most recent first
        pending_updates = query.order_by(PendingUpdate.created_at.desc()).offset(offset).limit(limit).all()
        
        # Format response
        updates_list = []
        for update in pending_updates:
            update_dict = update.to_dict()
            # Extract employee name from normalized_data for display
            normalized_data = update.normalized_data or {}
            employee_name = f"{normalized_data.get('first_name', '')} {normalized_data.get('last_name', '')}".strip()
            if not employee_name:
                employee_name = normalized_data.get('email', 'Unknown Employee')
            
            updates_list.append({
                **update_dict,
                'employee_name': employee_name,
                'employee_email': normalized_data.get('email'),
                'employee_id': normalized_data.get('employee_id')
            })
        
        return jsonify({
            'pending_updates': updates_list,
            'total_count': total_count,
            'status': status,
            'limit': limit,
            'offset': offset
        }), 200
        
    except Exception as e:
        logger.error(f'Error fetching pending updates: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Internal server error fetching pending updates',
            'code': 'INTERNAL_ERROR'
        }), 500


@zoho_webhook_bp.route('/api/pending-updates/count', methods=['GET'])
@jwt_required()
def get_pending_updates_count():
    """
    Get count of pending updates for notification badge
    
    Returns:
        200: Count of pending updates
    """
    try:
        count = PendingUpdate.query.filter_by(status='PENDING').count()
        return jsonify({
            'count': count,
            'status': 'PENDING'
        }), 200
    except Exception as e:
        logger.error(f'Error fetching pending updates count: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Internal server error fetching pending updates count',
            'code': 'INTERNAL_ERROR'
        }), 500


@zoho_webhook_bp.route('/api/pending-updates/<int:update_id>/approve', methods=['PUT'])
@jwt_required()
def approve_pending_update(update_id):
    """
    Approve a pending employee update
    
    Args:
        update_id: ID of the pending update to approve
        
    Returns:
        200: Update approved successfully
        404: Pending update not found
        400: Update already processed
    """
    try:
        from flask_jwt_extended import get_jwt_identity, get_jwt
        
        # Get current user ID
        claims = get_jwt()
        user_email = claims.get('email') if claims else get_jwt_identity()
        
        # Find user by email to get user ID
        from database.models import User
        user = User.query.filter_by(email=user_email).first() if user_email else None
        user_id = user.id if user else None
        
        # Get pending update
        pending_update = PendingUpdate.query.get(update_id)
        
        if not pending_update:
            return jsonify({
                'error': 'Pending update not found',
                'code': 'NOT_FOUND'
            }), 404
        
        if pending_update.status != 'PENDING':
            return jsonify({
                'error': f'Update already {pending_update.status.lower()}',
                'code': 'ALREADY_PROCESSED',
                'current_status': pending_update.status
            }), 400
        
        # Update status to APPROVED
        pending_update.status = 'APPROVED'
        pending_update.reviewed_by = user_id
        pending_update.updated_at = datetime.utcnow()
        
        db.session.commit()
        
        logger.info(f'Pending update {update_id} approved by user {user_email}')
        
        return jsonify({
            'status': 'approved',
            'message': 'Pending update approved successfully',
            'pending_update_id': update_id
        }), 200
        
    except Exception as e:
        logger.error(f'Error approving pending update: {str(e)}', exc_info=True)
        db.session.rollback()
        return jsonify({
            'error': 'Internal server error approving pending update',
            'code': 'INTERNAL_ERROR'
        }), 500


@zoho_webhook_bp.route('/api/pending-updates/<int:update_id>/reject', methods=['PUT'])
@jwt_required()
def reject_pending_update(update_id):
    """
    Reject a pending employee update
    
    Args:
        update_id: ID of the pending update to reject
        
    Returns:
        200: Update rejected successfully
        404: Pending update not found
        400: Update already processed
    """
    try:
        from flask_jwt_extended import get_jwt_identity, get_jwt
        
        # Get current user ID
        claims = get_jwt()
        user_email = claims.get('email') if claims else get_jwt_identity()
        
        # Find user by email to get user ID
        from database.models import User
        user = User.query.filter_by(email=user_email).first() if user_email else None
        user_id = user.id if user else None
        
        # Get pending update
        pending_update = PendingUpdate.query.get(update_id)
        
        if not pending_update:
            return jsonify({
                'error': 'Pending update not found',
                'code': 'NOT_FOUND'
            }), 404
        
        if pending_update.status != 'PENDING':
            return jsonify({
                'error': f'Update already {pending_update.status.lower()}',
                'code': 'ALREADY_PROCESSED',
                'current_status': pending_update.status
            }), 400
        
        # Update status to REJECTED
        pending_update.status = 'REJECTED'
        pending_update.reviewed_by = user_id
        pending_update.updated_at = datetime.utcnow()
        
        db.session.commit()
        
        logger.info(f'Pending update {update_id} rejected by user {user_email}')
        
        return jsonify({
            'status': 'rejected',
            'message': 'Pending update rejected successfully',
            'pending_update_id': update_id
        }), 200
        
    except Exception as e:
        logger.error(f'Error rejecting pending update: {str(e)}', exc_info=True)
        db.session.rollback()
        return jsonify({
            'error': 'Internal server error rejecting pending update',
            'code': 'INTERNAL_ERROR'
        }), 500

