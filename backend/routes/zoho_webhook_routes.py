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
    # COMMENTED OUT - Original webhook processing code (will be used again later)
    # try:
    #     # Get raw request body for signature validation
    #     try:
    #         raw_body_bytes = request.data
    #         if not raw_body_bytes:
    #             logger.error('Received webhook with empty request body')
    #             return jsonify({
    #                 'error': 'Empty request body',
    #                 'code': 'EMPTY_BODY'
    #             }), 400
    #         raw_body = raw_body_bytes.decode('utf-8')
    #     except (UnicodeDecodeError, AttributeError) as e:
    #         logger.error(f'Error decoding request body: {str(e)}')
    #         return jsonify({
    #             'error': 'Invalid request encoding',
    #             'code': 'INVALID_ENCODING'
    #         }), 400
    #     
    #     # Get parsed JSON payload
    #     payload = request.get_json()
    #     if not payload:
    #         logger.error('Received webhook with no JSON payload')
    #         return jsonify({
    #             'error': 'Invalid JSON payload',
    #             'code': 'INVALID_PAYLOAD'
    #         }), 400
    #     
    #     # Get webhook signature from headers
    #     zoho_signature = request.headers.get('X-Zoho-Signature')
    #     if not zoho_signature:
    #         logger.warning('Received webhook without signature header')
    #         # In production, you might want to reject unsigned webhooks
    #         # For now, we'll allow it but log a warning
    #         # return jsonify({'error': 'Missing signature', 'code': 'MISSING_SIGNATURE'}), 401
    #     
    #     # Validate webhook signature if signature is provided
    #     if zoho_signature:
    #         try:
    #             secret = get_zoho_webhook_secret()
    #             if not validate_zoho_webhook_signature(raw_body, zoho_signature, secret):
    #                 logger.error('Invalid webhook signature')
    #                 return jsonify({
    #                     'error': 'Invalid webhook signature',
    #                     'code': 'INVALID_SIGNATURE'
    #                 }), 401
    #         except ValueError as e:
    #             # Secret not configured - log warning but continue (for development)
    #             logger.warning(f'Webhook secret not configured: {str(e)}')
    #     
    #     # Get client IP for logging
    #     client_ip = request.headers.get('X-Forwarded-For', '').split(',')[0].strip()
    #     if not client_ip:
    #         client_ip = request.remote_addr
    #     
    #     # Get trace context for logging
    #     trace_context = request.headers.get('X-Cloud-Trace-Context', '')
    #     
    #     logger.info(f'Zoho webhook received [Trace: {trace_context}] from IP: {client_ip}')
    #     logger.debug(f'Webhook payload: {payload}')
    #     
    #     # Normalize Zoho payload to match Employee model
    #     try:
    #         normalized_data = normalize_zoho_employee_data(payload)
    #     except Exception as e:
    #         logger.error(f'Error normalizing Zoho payload: {str(e)}')
    #         return jsonify({
    #             'error': 'Failed to normalize employee data',
    #             'code': 'NORMALIZATION_ERROR',
    #             'details': str(e)
    #         }), 400
    #     
    #     # Validate required fields (check for None, empty string, or missing)
    #     required_fields = ['zoho_link_id', 'employee_id', 'first_name', 'last_name', 'email']
    #     missing_fields = [
    #         field for field in required_fields 
    #         if field not in normalized_data 
    #         or normalized_data[field] is None 
    #         or (isinstance(normalized_data[field], str) and normalized_data[field].strip() == '')
    #     ]
    #     
    #     if missing_fields:
    #         logger.error(f'Missing required fields: {missing_fields}')
    #         return jsonify({
    #             'error': f'Missing required fields: {", ".join(missing_fields)}',
    #             'code': 'MISSING_REQUIRED_FIELDS',
    #             'missing_fields': missing_fields
    #         }), 400
    #     
    #     # Check if employee already exists (used for both update_type and response)
    #     existing_employee = find_existing_employee(
    #         zoho_link_id=normalized_data.get('zoho_link_id'),
    #         employee_id=normalized_data.get('employee_id'),
    #         email=normalized_data.get('email')
    #     )
    #     
    #     # Determine update type (CREATE or UPDATE) based on existing employee
    #     update_type = 'UPDATE' if existing_employee else 'CREATE'
    #     
    #     # Check for duplicate pending update (same zoho_link_id with PENDING status)
    #     # If exists, update it instead of creating duplicate
    #     # Note: Only updates PENDING records - APPROVED/REJECTED records are not updated
    #     existing_pending = PendingUpdate.query.filter_by(
    #         zoho_link_id=normalized_data.get('zoho_link_id'),
    #         status='PENDING'
    #     ).first()
    #     
    #     if existing_pending:
    #         logger.info(f'Updating existing pending update (ID: {existing_pending.id}) for zoho_link_id: {normalized_data.get("zoho_link_id")}')
    #         
    #         # Update existing pending update with new normalized data
    #         existing_pending.normalized_data = normalized_data
    #         existing_pending.update_type = update_type
    #         existing_pending.employee_id = normalized_data.get('employee_id')
    #         existing_pending.email = normalized_data.get('email')
    #         existing_pending.updated_at = datetime.utcnow()
    #         
    #         db.session.commit()
    #         
    #         logger.info(f'Updated pending update ID: {existing_pending.id}')
    #         return jsonify({
    #             'status': 'received',
    #             'message': 'Webhook received and pending update updated',
    #             'pending_update_id': existing_pending.id,
    #             'update_type': update_type,
    #             'existing_employee': existing_employee.id if existing_employee else None
    #         }), 200
    #     
    #     # Create new pending update record
    #     # Only stores normalized_data (no raw_payload, webhook_signature, etc.)
    #     pending_update = PendingUpdate(
    #         zoho_link_id=normalized_data.get('zoho_link_id'),
    #         employee_id=normalized_data.get('employee_id'),
    #         email=normalized_data.get('email'),
    #         update_type=update_type,
    #         status='PENDING',
    #         normalized_data=normalized_data
    #     )
    #     
    #     db.session.add(pending_update)
    #     db.session.commit()
    #     
    #     logger.info(f'Created pending update ID: {pending_update.id} for zoho_link_id: {normalized_data.get("zoho_link_id")}')
    #     
    #     return jsonify({
    #         'status': 'received',
    #         'message': 'Webhook received and stored in pending updates',
    #         'pending_update_id': pending_update.id,
    #         'update_type': update_type,
    #         'existing_employee': existing_employee.id if existing_employee else None
    #     }), 200
    #     
    # except Exception as e:
    #     logger.error(f'Error processing Zoho webhook: {str(e)}', exc_info=True)
    #     db.session.rollback()
    #     return jsonify({
    #         'error': 'Internal server error processing webhook',
    #         'code': 'INTERNAL_ERROR'
    #     }), 500
    
    # Temporary code: Log query parameters from API Gateway and return 200
    try:
        # Get query parameters from request
        logger.warning("Zoho triggered")

        query_params = request.args.to_dict()
        
        # Log only metadata, not full payload
        logger.warning(
            f"Zoho webhook received - param_count: {len(query_params)}, source: zoho"
        )

        # Optional: debug specific safe fields only
        logger.warning(
            f"Zoho webhook fields - employee_id: {query_params.get('employee_id')}, email: {query_params.get('email_address')}"
        )


        # Optional: debug specific safe fields only
        # logger.debug({
        #     "employee_id": query_params.get("employee_id"),
        #     "email": query_params.get("email_address")
        # })

        # Return 200 response
        return jsonify({
            'status': 'received',
            'message': 'Webhook received successfully',
            'query_params': query_params
        }), 200
        
    except Exception as e:
        logger.error(f'Error processing webhook query parameters: {str(e)}', exc_info=True)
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
    Approve a pending employee update and apply changes to Employee table
    
    Args:
        update_id: ID of the pending update to approve
        
    Returns:
        200: Update approved and applied successfully
        404: Pending update not found
        400: Update already processed or validation error
    """
    try:
        from flask_jwt_extended import get_jwt_identity, get_jwt
        from database.models import Employee, Department, Designation
        from sqlalchemy import func
        from datetime import datetime as dt
        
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
        
        # Get normalized data
        normalized_data = pending_update.normalized_data or {}
        
        if not normalized_data:
            return jsonify({
                'error': 'No data to apply',
                'code': 'NO_DATA'
            }), 400
        
        # Create a copy to modify
        data = normalized_data.copy()
        
        # Handle CREATE vs UPDATE
        if pending_update.update_type == 'CREATE':
            # Create new employee
            # Find existing employee to check for duplicates
            existing_employee = find_existing_employee(
                zoho_link_id=data.get('zoho_link_id'),
                employee_id=data.get('employee_id'),
                email=data.get('email')
            )
            
            if existing_employee:
                return jsonify({
                    'error': 'Employee already exists. Cannot create duplicate.',
                    'code': 'DUPLICATE_EMPLOYEE',
                    'existing_employee_id': existing_employee.id
                }), 400
            
            employee = Employee()
            is_new_employee = True
        else:
            # UPDATE existing employee
            existing_employee = find_existing_employee(
                zoho_link_id=pending_update.zoho_link_id,
                employee_id=pending_update.employee_id,
                email=pending_update.email
            )
            
            if not existing_employee:
                return jsonify({
                    'error': 'Employee not found for update',
                    'code': 'EMPLOYEE_NOT_FOUND'
                }), 404
            
            employee = existing_employee
            is_new_employee = False
        
        # Handle department: resolve department name to department_id
        if 'department' in data and data.get('department'):
            existing_dept = Department.query.filter_by(department_name=data['department']).first()
            if existing_dept:
                data['department_id'] = existing_dept.department_id
            else:
                # Create new department if it doesn't exist
                new_dept = Department(department_name=data['department'])
                db.session.add(new_dept)
                db.session.flush()
                data['department_id'] = new_dept.department_id
            data.pop('department', None)
        
        # Handle designation: resolve designation name to designation_id
        if 'designation' in data and data.get('designation'):
            existing_desig = Designation.query.filter(
                func.lower(func.trim(Designation.designation_name)) == func.lower(func.trim(data['designation']))
            ).first()
            if existing_desig:
                data['designation_id'] = existing_desig.designation_id
            else:
                # Create new designation if it doesn't exist
                new_desig = Designation(designation_name=data['designation'].strip())
                db.session.add(new_desig)
                db.session.flush()
                data['designation_id'] = new_desig.designation_id
            data.pop('designation', None)
        
        # Handle reporting_manager: resolve reporting_manager_name to reporting_manager_id
        if 'reporting_manager_name' in data and data.get('reporting_manager_name') and not data.get('reporting_manager_id'):
            manager_name = data['reporting_manager_name'].strip()
            manager = None
            
            # Try multiple matching strategies
            name_parts = manager_name.split()
            if len(name_parts) >= 2:
                first_name = name_parts[0]
                last_name = ' '.join(name_parts[1:])
                manager = Employee.query.filter_by(
                    first_name=first_name,
                    last_name=last_name
                ).first()
            
            if not manager:
                manager = Employee.query.filter(
                    db.func.lower(Employee.first_name + ' ' + Employee.last_name) == db.func.lower(manager_name)
                ).first()
            
            if not manager:
                manager = Employee.query.filter_by(employee_id=manager_name).first()
            
            if manager:
                data['reporting_manager_id'] = manager.id
            else:
                # If manager not found, set to None (don't fail the update)
                logger.warning(f'Reporting manager "{manager_name}" not found, setting to None')
                data['reporting_manager_id'] = None
            
            data.pop('reporting_manager_name', None)
        
        # Handle date fields - convert ISO strings to date objects
        date_fields = ['date_of_joining', 'date_of_exit', 'date_of_birth']
        for field in date_fields:
            if field in data and data[field]:
                try:
                    if isinstance(data[field], str):
                        # Handle ISO format (YYYY-MM-DD)
                        data[field] = dt.strptime(data[field], '%Y-%m-%d').date()
                    elif isinstance(data[field], dict):
                        # Handle date objects from JSON
                        data[field] = None
                except (ValueError, TypeError) as e:
                    logger.warning(f'Error parsing date field {field}: {str(e)}')
                    data[field] = None
        
        # Handle numeric fields - convert strings to Decimal/Numeric
        from decimal import Decimal, InvalidOperation
        from utils.zoho_utils import parse_experience_string
        
        numeric_fields = ['age', 'current_experience', 'total_experience', 'billing_rate_per_hour']
        for field in numeric_fields:
            if field in data and data[field] is not None:
                try:
                    if isinstance(data[field], str):
                        # Special handling for experience fields
                        if field in ['current_experience', 'total_experience']:
                            # Try parsing as experience string first (handles "X year(s) Y month(s)" format)
                            parsed = parse_experience_string(data[field])
                            if parsed is not None:
                                data[field] = parsed
                            else:
                                # Fallback to regular numeric parsing (for already converted values like "2.9")
                                cleaned = data[field].strip().replace(',', '')
                                if cleaned:
                                    try:
                                        data[field] = Decimal(cleaned)
                                    except (ValueError, InvalidOperation):
                                        data[field] = None
                                else:
                                    data[field] = None
                        else:
                            # Regular numeric fields - remove any non-numeric characters except decimal point
                            cleaned = data[field].strip().replace(',', '')
                            if cleaned:
                                try:
                                    data[field] = Decimal(cleaned)
                                except (ValueError, InvalidOperation):
                                    data[field] = None
                            else:
                                data[field] = None
                    elif isinstance(data[field], (int, float)):
                        data[field] = Decimal(str(data[field]))
                except (ValueError, InvalidOperation, TypeError) as e:
                    logger.warning(f'Error parsing numeric field {field}: {str(e)}, setting to None')
                    data[field] = None
        
        # Fields to exclude from being set (system fields, relationships, etc.)
        excluded_fields = {
            'id', 'created_at', 'updated_at', 'photo', 
            'department', 'designation', 'reporting_manager_name',
            'department_rel', 'designation_rel', 'reporting_manager', 'project_manager'
        }
        
        # Apply all fields to employee
        applied_fields = []
        skipped_fields = []
        employee_id = None  # Will be set after flush
        for field, value in data.items():
            # Skip excluded fields
            if field in excluded_fields:
                skipped_fields.append(field)
                continue
            
            # Only set fields that exist on the Employee model
            if hasattr(employee, field) and field != 'id':
                try:
                    # Handle empty strings for nullable fields
                    if value == '':
                        # Check if field is nullable
                        if field in ['date_of_birth', 'date_of_joining', 'date_of_exit', 
                                    'reporting_manager_id', 'department_id', 'designation_id',
                                    'father_name', 'gender', 'marital_status', 'blood_group',
                                    'personal_email', 'mobile_number', 'work_location_state',
                                    'city', 'state', 'country', 'employee_status', 'employment_type',
                                    'onboarding_status', 'expertise', 'zoho_role', 'parent_department',
                                    'passport', 'aadhaar', 'pan', 'age', 'current_experience', 
                                    'total_experience', 'billing_rate_per_hour']:
                            value = None
                        else:
                            # For non-nullable string fields, keep empty string (will fail validation if required)
                            pass
                    
                    # Set the field value
                    old_value = getattr(employee, field, None)
                    setattr(employee, field, value)
                    applied_fields.append(f'{field}: {old_value} -> {value}')
                except Exception as e:
                    logger.error(f'Error setting field {field} to {value}: {str(e)}')
                    skipped_fields.append(f'{field} (error: {str(e)})')
            else:
                skipped_fields.append(f'{field} (not in Employee model)')
        
        # Log applied and skipped fields
        logger.info(f'Applied {len(applied_fields)} fields: {", ".join(applied_fields[:10])}')
        if skipped_fields:
            logger.info(f'Skipped {len(skipped_fields)} fields: {", ".join(skipped_fields[:10])}')
        
        # Validate required fields for CREATE
        if is_new_employee:
            required_fields = ['employee_id', 'email', 'first_name', 'last_name']
            missing_required = [field for field in required_fields if not getattr(employee, field, None)]
            if missing_required:
                return jsonify({
                    'error': f'Missing required fields for employee creation: {", ".join(missing_required)}',
                    'code': 'MISSING_REQUIRED_FIELDS',
                    'missing_fields': missing_required
                }), 400
        
        # Add new employee to session if creating
        if is_new_employee:
            db.session.add(employee)
        
        # Flush to get employee ID and catch any database errors early
        try:
            db.session.flush()
            employee_id = employee.id
            logger.info(f'Employee {"created" if is_new_employee else "updated"} successfully. Employee ID: {employee_id}')
        except Exception as flush_error:
            db.session.rollback()
            logger.error(f'Database error during flush: {str(flush_error)}', exc_info=True)
            return jsonify({
                'error': 'Database error while saving employee',
                'code': 'DATABASE_ERROR',
                'details': str(flush_error)
            }), 500
        
        # Update pending update status
        pending_update.status = 'APPROVED'
        pending_update.reviewed_by = user_id
        pending_update.updated_at = datetime.utcnow()
        
        # Commit all changes
        try:
            db.session.commit()
            logger.info(f'Pending update {update_id} approved and applied by user {user_email}. Employee {"created" if is_new_employee else "updated"}: {employee_id}')
        except Exception as commit_error:
            db.session.rollback()
            logger.error(f'Database error during commit: {str(commit_error)}', exc_info=True)
            return jsonify({
                'error': 'Database error while committing changes',
                'code': 'COMMIT_ERROR',
                'details': str(commit_error)
            }), 500
        
        return jsonify({
            'status': 'approved',
            'message': f'Pending update approved and employee {"created" if is_new_employee else "updated"} successfully',
            'pending_update_id': update_id,
            'employee_id': employee_id,
            'update_type': pending_update.update_type,
            'fields_applied': len(applied_fields)
        }), 200
        
    except Exception as e:
        logger.error(f'Error approving pending update: {str(e)}', exc_info=True)
        db.session.rollback()
        return jsonify({
            'error': 'Internal server error approving pending update',
            'code': 'INTERNAL_ERROR',
            'details': str(e)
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


@zoho_webhook_bp.route('/api/pending-updates/<int:update_id>/compare', methods=['GET'])
@jwt_required()
def get_pending_update_comparison(update_id):
    """
    Get comparison data between existing employee and pending update
    
    Args:
        update_id: ID of the pending update to compare
        
    Returns:
        200: Comparison data with existing and incoming employee data
        404: Pending update not found
        400: Update is not an UPDATE type or employee not found
    """
    try:
        # Get pending update
        pending_update = PendingUpdate.query.get(update_id)
        
        if not pending_update:
            return jsonify({
                'error': 'Pending update not found',
                'code': 'NOT_FOUND'
            }), 404
        
        # Only allow comparison for UPDATE type
        if pending_update.update_type != 'UPDATE':
            return jsonify({
                'error': 'Comparison is only available for UPDATE type',
                'code': 'INVALID_UPDATE_TYPE',
                'update_type': pending_update.update_type
            }), 400
        
        # Get normalized incoming data
        incoming_data = pending_update.normalized_data or {}
        
        # Find existing employee
        existing_employee = find_existing_employee(
            zoho_link_id=pending_update.zoho_link_id,
            employee_id=pending_update.employee_id,
            email=pending_update.email
        )
        
        if not existing_employee:
            return jsonify({
                'error': 'Existing employee not found for comparison',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 400
        
        # Convert existing employee to dict for comparison
        existing_data = existing_employee.to_dict()
        
        # Prepare comparison data
        # Get all unique fields from both existing and incoming data
        all_fields = set(existing_data.keys()) | set(incoming_data.keys())
        
        # Filter out internal/system fields
        exclude_fields = {'id', 'created_at', 'updated_at', 'photo', 'department_id', 
                         'project_manager_id', 'designation_id', 'reviewed_by'}
        comparison_fields = [field for field in all_fields if field not in exclude_fields]
        
        # Build comparison array
        # Numeric fields that should be compared as floats
        numeric_fields = {'age', 'current_experience', 'total_experience', 'billing_rate_per_hour'}
        
        comparison = []
        for field in sorted(comparison_fields):
            existing_value = existing_data.get(field)
            incoming_value = incoming_data.get(field)
            
            # Normalize values for comparison (handle None, empty strings, dates, Decimal)
            def normalize_value(val, is_numeric_field=False):
                if val is None:
                    return None
                if isinstance(val, str) and val.strip() == '':
                    return None
                # Handle Decimal types - convert to float for consistent comparison
                from decimal import Decimal
                if isinstance(val, Decimal):
                    return float(val)
                # Handle numeric string representations (from JSONB serialization) - only for numeric fields
                if isinstance(val, str) and is_numeric_field:
                    try:
                        # Try to parse as float for numeric fields
                        cleaned = val.strip().replace(',', '')
                        if cleaned:
                            return float(cleaned)
                    except (ValueError, TypeError):
                        pass  # Not a numeric string, return as-is
                # Handle numeric types - convert to float for consistent comparison
                if isinstance(val, (int, float)):
                    return float(val)
                # Handle date objects
                if hasattr(val, 'isoformat'):
                    return val.isoformat() if hasattr(val, 'isoformat') else str(val)
                return val
            
            is_numeric = field in numeric_fields
            existing_normalized = normalize_value(existing_value, is_numeric)
            incoming_normalized = normalize_value(incoming_value, is_numeric)
            
            # Check if values are different
            is_changed = existing_normalized != incoming_normalized
            
            comparison.append({
                'field': field,
                'field_label': field.replace('_', ' ').title(),
                'existing_value': existing_normalized,
                'incoming_value': incoming_normalized,
                'is_changed': is_changed
            })
        
        # Separate changed and unchanged fields
        changed_fields = [item for item in comparison if item['is_changed']]
        unchanged_fields = [item for item in comparison if not item['is_changed']]
        
        return jsonify({
            'pending_update_id': update_id,
            'update_type': pending_update.update_type,
            'employee_id': existing_employee.id,
            'employee_name': f"{existing_data.get('first_name', '')} {existing_data.get('last_name', '')}".strip(),
            'employee_email': existing_data.get('email'),
            'existing_data': existing_data,
            'incoming_data': incoming_data,
            'comparison': comparison,
            'changed_fields': changed_fields,
            'unchanged_fields': unchanged_fields,
            'total_fields': len(comparison),
            'changed_count': len(changed_fields),
            'unchanged_count': len(unchanged_fields)
        }), 200
        
    except Exception as e:
        logger.error(f'Error getting comparison data: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Internal server error getting comparison data',
            'code': 'INTERNAL_ERROR'
        }), 500


@zoho_webhook_bp.route('/api/pending-updates/<int:update_id>/preview', methods=['GET'])
@jwt_required()
def get_pending_update_preview(update_id):
    """
    Get preview data for CREATE type pending update (new employee)
    
    Args:
        update_id: ID of the pending update to preview
        
    Returns:
        200: Preview data with incoming employee data
        404: Pending update not found
        400: Update is not a CREATE type
    """
    try:
        # Get pending update
        pending_update = PendingUpdate.query.get(update_id)
        
        if not pending_update:
            return jsonify({
                'error': 'Pending update not found',
                'code': 'NOT_FOUND'
            }), 404
        
        # Only allow preview for CREATE type
        if pending_update.update_type != 'CREATE':
            return jsonify({
                'error': 'Preview is only available for CREATE type',
                'code': 'INVALID_UPDATE_TYPE',
                'update_type': pending_update.update_type
            }), 400
        
        # Get normalized incoming data
        incoming_data = pending_update.normalized_data or {}
        
        # Filter out internal/system fields
        exclude_fields = {'id', 'created_at', 'updated_at', 'photo', 'department_id', 
                         'project_manager_id', 'designation_id', 'reviewed_by'}
        
        # Build preview array from incoming data only
        preview_fields = []
        for field in sorted(incoming_data.keys()):
            if field not in exclude_fields:
                incoming_value = incoming_data.get(field)
                
                # Normalize values for display (handle None, empty strings, dates, Decimal)
                def normalize_value(val):
                    if val is None:
                        return None
                    if isinstance(val, str) and val.strip() == '':
                        return None
                    # Handle Decimal types - convert to float for consistent display
                    from decimal import Decimal
                    if isinstance(val, Decimal):
                        return float(val)
                    # Handle numeric string representations (from JSONB serialization)
                    if isinstance(val, str):
                        try:
                            # Try to parse as float for numeric fields
                            cleaned = val.strip().replace(',', '')
                            if cleaned:
                                return float(cleaned)
                        except (ValueError, TypeError):
                            pass  # Not a numeric string, return as-is
                    # Handle numeric types - convert to float for consistent display
                    if isinstance(val, (int, float)):
                        return float(val)
                    # Handle date objects
                    if hasattr(val, 'isoformat'):
                        return val.isoformat() if hasattr(val, 'isoformat') else str(val)
                    return val
                
                incoming_normalized = normalize_value(incoming_value)
                
                preview_fields.append({
                    'field': field,
                    'field_label': field.replace('_', ' ').title(),
                    'incoming_value': incoming_normalized
                })
        
        # Extract employee name and email for display
        employee_name = f"{incoming_data.get('first_name', '')} {incoming_data.get('last_name', '')}".strip()
        if not employee_name:
            employee_name = incoming_data.get('email', 'New Employee')
        
        return jsonify({
            'pending_update_id': update_id,
            'update_type': pending_update.update_type,
            'employee_id': None,  # No existing employee for CREATE
            'employee_name': employee_name,
            'employee_email': incoming_data.get('email'),
            'existing_data': None,  # No existing data for CREATE
            'incoming_data': incoming_data,
            'preview_fields': preview_fields,  # All fields for preview
            'total_fields': len(preview_fields)
        }), 200
        
    except Exception as e:
        logger.error(f'Error getting preview data: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Internal server error getting preview data',
            'code': 'INTERNAL_ERROR'
        }), 500

