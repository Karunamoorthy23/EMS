"""
KRA Assignment management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from sqlalchemy.orm import joinedload
from middlewares.permission_middleware import require_permission
from database.models import db, KRAAssignment, KRA, Employee, Department
from datetime import datetime
from routes.overall_kra_allocation_routes import sync_employee_allocation
from utils.audit_utils import log_audit_action
from utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning, log_bulk_operation

logger = logging.getLogger(__name__)
kra_assignment_bp = Blueprint('kra_assignments', __name__)

@kra_assignment_bp.route('/kra-assignments', methods=['GET'])
@jwt_required()
@require_permission('kra-assign-view')
def get_kra_assignments():
    """Get all KRA assignments"""
    try:
        log_route_entry('GET', 'KRAAssignment')
        # Get all KRA assignments
        assignments = db.session.query(KRAAssignment).all()
        
        # Convert to dictionary format
        assignments_data = [assignment.to_dict() for assignment in assignments]
        
        log_route_success('GET', 'KRAAssignment', total_count=len(assignments_data))
        return jsonify(assignments_data), 200
        
    except Exception as e:
        log_route_error('GET', 'KRAAssignment', error_message=str(e), exception=e)
        logger.error(f"Error fetching KRA assignments: {e}")
        return jsonify({'error': 'Failed to fetch KRA assignments'}), 500

@kra_assignment_bp.route('/kra-assignments/employee/<int:employee_id>', methods=['GET'])
@jwt_required()
@require_permission('kra-assign-view')
def get_employee_kra_assignments(employee_id):
    """Get KRA assignments for a specific employee - OPTIMIZED to avoid N+1 queries"""
    try:
        log_route_entry('GET', 'KRAAssignment', entity_id=employee_id, employee_id=employee_id)
        # Get assignments for the employee, ordered by display_order (nulls last) then by created_at
        assignments = db.session.query(KRAAssignment).filter_by(employee_id=employee_id).order_by(
            KRAAssignment.display_order.asc().nullslast(),
            KRAAssignment.created_at.asc()
        ).all()
        
        logger.info(f"Found {len(assignments)} assignments for employee {employee_id}")
        
        # OPTIMIZATION: Collect all department IDs from all KRAs to fetch in one query
        all_dept_ids = set()
        for assignment in assignments:
            if assignment.kra and assignment.kra.department_id:
                all_dept_ids.update(assignment.kra.department_id)
        
        # Single query to get all departments (avoids N+1 in KRA.to_dict())
        dept_lookup = {}
        if all_dept_ids:
            departments = Department.query.filter(
                Department.department_id.in_(all_dept_ids)
            ).all()
            dept_lookup = {d.department_id: d.department_name for d in departments}
        
        # Convert to dictionary format with optimized department lookup
        assignments_data = []
        for assignment in assignments:
            try:
                kra_data = None
                if assignment.kra:
                    kra = assignment.kra
                    # Get department names from lookup (no N+1 queries)
                    dept_names = [dept_lookup.get(did) for did in (kra.department_id or []) if dept_lookup.get(did)]
                    
                    kra_data = {
                        'id': kra.id,
                        'kra_title': kra.kra_title,
                        'department_id': kra.department_id or [],
                        'department': dept_names[0] if dept_names else None,
                        'departments': dept_names,
                        'role': kra.role or [],
                        'impact': kra.impact,
                        'year': kra.year,
                        'description': kra.details.get('description') if kra.details else None,
                        'expectations': kra.details.get('expectations') if kra.details else [],
                        'details': kra.details,
                        'created_at': kra.created_at.isoformat() if kra.created_at else None,
                        'updated_at': kra.updated_at.isoformat() if kra.updated_at else None,
                        'created_by': kra.created_by,
                        'updated_by': kra.updated_by
                    }
                
                assignment_dict = {
                    'id': assignment.id,
                    'employee_id': assignment.employee_id,
                    'kra_id': assignment.kra_id,
                    'assigned_by': assignment.assigned_by,
                    'display_order': assignment.display_order,
                    'created_at': assignment.created_at.isoformat() if assignment.created_at else None,
                    'updated_at': assignment.updated_at.isoformat() if assignment.updated_at else None,
                    'kra': kra_data,
                    'employee': None  # Not needed - frontend already has employee data
                }
                
                assignments_data.append(assignment_dict)
                
            except Exception as dict_error:
                logger.error(f"Error converting assignment {assignment.id} to dict: {dict_error}")
                assignments_data.append({
                    'id': assignment.id,
                    'employee_id': assignment.employee_id,
                    'kra_id': assignment.kra_id,
                    'assigned_by': assignment.assigned_by,
                    'display_order': assignment.display_order,
                    'created_at': assignment.created_at.isoformat() if assignment.created_at else None,
                    'updated_at': assignment.updated_at.isoformat() if assignment.updated_at else None,
                    'kra': None,
                    'employee': None
                })
        
        log_route_success('GET', 'KRAAssignment', entity_id=employee_id, total_count=len(assignments_data))
        return jsonify({
            'success': True,
            'data': {
                'assignments': assignments_data
            }
        }), 200
        
    except Exception as e:
        logger.error(f"Error fetching employee KRA assignments: {e}")
        import traceback
        logger.error(f"Traceback: {traceback.format_exc()}")
        log_route_error('GET', 'KRAAssignment', error_message=str(e), error_code='FETCH_ERROR', entity_id=employee_id, exception=e)
        return jsonify({'success': False, 'error': f'Failed to fetch employee KRA assignments: {str(e)}'}), 500

@kra_assignment_bp.route('/kra-assignments', methods=['POST'])
@jwt_required()
@require_permission('kra-assign')
def create_kra_assignment():
    """Create a new KRA assignment"""
    try:
        log_route_entry('CREATE', 'KRAAssignment', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        # Validate required fields
        required_fields = ['employee_id', 'kra_id']
        for field in required_fields:
            if field not in data or not data[field]:
                log_route_error('CREATE', 'KRAAssignment', error_message=f'Missing required field: {field}', error_code='MISSING_FIELD')
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        # Check if assignment already exists
        existing_assignment = KRAAssignment.query.filter_by(
            employee_id=data['employee_id'],
            kra_id=data['kra_id']
        ).first()
        
        if existing_assignment:
            log_route_warning('CREATE', 'KRAAssignment', warning_message='KRA assignment already exists', error_code='DUPLICATE_ASSIGNMENT')
            return jsonify({'error': 'KRA assignment already exists'}), 400
        
        # Validate employee exists
        employee = Employee.query.get(data['employee_id'])
        if not employee:
            log_route_error('CREATE', 'KRAAssignment', error_message='Employee not found', error_code='EMPLOYEE_NOT_FOUND')
            return jsonify({'error': 'Employee not found'}), 400
        
        # Validate KRA exists
        kra = KRA.query.get(data['kra_id'])
        if not kra:
            log_route_error('CREATE', 'KRAAssignment', error_message='KRA not found', error_code='KRA_NOT_FOUND')
            return jsonify({'error': 'KRA not found'}), 400
        
        # Create new assignment
        new_assignment = KRAAssignment(
            employee_id=data['employee_id'],
            kra_id=data['kra_id'],
            assigned_by=get_jwt_identity()
        )
        
        db.session.add(new_assignment)
        db.session.commit()
        
        logger.info(f'KRA assignment created successfully: Employee {data["employee_id"]} -> KRA {data["kra_id"]}')
        
        # Log KRA assignment creation
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for KRA ASSIGNMENT CREATE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for KRA ASSIGNMENT CREATE: {jwt_payload}")
        logger.info(f"Logging KRA assignment creation for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="KRA Assignment",
                action_performed="CREATE",
                entity_id=new_assignment.id,
                entity_name=f"{employee.first_name} {employee.last_name} -> {kra.kra_title}",
                new_values=new_assignment.to_dict(),
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        # Auto-sync overall allocation - use KRA's year if available
        try:
            years_to_sync = [kra.year] if kra.year else None
            sync_employee_allocation(
                employee_id=data['employee_id'],
                years=years_to_sync,
                updated_by=get_jwt_identity()
            )
        except Exception as sync_error:
            logger.warning(f"Failed to auto-sync allocation after KRA assignment creation: {sync_error}")
            # Don't fail the main operation if sync fails
        
        log_route_success('CREATE', 'KRAAssignment', entity_id=new_assignment.id, employee_id=data['employee_id'], kra_id=data['kra_id'])
        return jsonify(new_assignment.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'KRAAssignment', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({'error': 'Failed to create KRA assignment'}), 500

@kra_assignment_bp.route('/kra-assignments/bulk', methods=['POST'])
@jwt_required()
@require_permission('kra-assign')
def bulk_create_kra_assignments():
    """Create multiple KRA assignments at once - OPTIMIZED to avoid N+1 queries"""
    try:
        log_route_entry('BULK_CREATE', 'KRAAssignment', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        # Validate required fields
        if 'assignments' not in data or not isinstance(data['assignments'], list):
            log_route_error('BULK_CREATE', 'KRAAssignment', error_message='Missing or invalid assignments array', error_code='INVALID_DATA')
            return jsonify({'error': 'Missing or invalid assignments array'}), 400
        
        assignments = data['assignments']
        if not assignments:
            log_route_error('BULK_CREATE', 'KRAAssignment', error_message='No assignments provided', error_code='NO_DATA')
            return jsonify({'error': 'No assignments provided'}), 400
        
        # OPTIMIZATION: Collect all unique employee IDs and KRA IDs
        employee_ids = set()
        kra_ids = set()
        for assignment_data in assignments:
            if 'employee_id' in assignment_data:
                employee_ids.add(assignment_data['employee_id'])
            if 'kra_id' in assignment_data:
                kra_ids.add(assignment_data['kra_id'])
        
        # OPTIMIZATION: Batch fetch all employees and KRAs in single queries
        employees_dict = {}
        if employee_ids:
            employees = Employee.query.filter(Employee.id.in_(employee_ids)).all()
            employees_dict = {emp.id: emp for emp in employees}
        
        kras_dict = {}
        if kra_ids:
            kras = KRA.query.filter(KRA.id.in_(kra_ids)).all()
            kras_dict = {kra.id: kra for kra in kras}
        
        # OPTIMIZATION: Batch check for existing assignments
        existing_pairs = set()
        if employee_ids and kra_ids:
            existing = KRAAssignment.query.filter(
                KRAAssignment.employee_id.in_(employee_ids),
                KRAAssignment.kra_id.in_(kra_ids)
            ).all()
            existing_pairs = {(a.employee_id, a.kra_id) for a in existing}
        
        created_assignments = []
        created_assignments_info = []  # Store employee/KRA info for audit logging
        errors = []
        
        for assignment_data in assignments:
            try:
                # Validate required fields for each assignment
                if 'employee_id' not in assignment_data or 'kra_id' not in assignment_data:
                    errors.append(f'Missing required fields in assignment: {assignment_data}')
                    continue
                
                emp_id = assignment_data['employee_id']
                kra_id = assignment_data['kra_id']
                
                # Check if assignment already exists (using pre-fetched data)
                if (emp_id, kra_id) in existing_pairs:
                    errors.append(f'KRA assignment already exists for employee {emp_id} and KRA {kra_id}')
                    continue
                
                # Validate employee exists (using pre-fetched data)
                employee = employees_dict.get(emp_id)
                if not employee:
                    errors.append(f'Employee not found: {emp_id}')
                    continue
                
                # Validate KRA exists (using pre-fetched data)
                kra = kras_dict.get(kra_id)
                if not kra:
                    errors.append(f'KRA not found: {kra_id}')
                    continue
                
                # Create new assignment
                new_assignment = KRAAssignment(
                    employee_id=emp_id,
                    kra_id=kra_id,
                    assigned_by=get_jwt_identity()
                )
                
                db.session.add(new_assignment)
                created_assignments.append(new_assignment)
                # Store info for audit logging (avoid re-fetching)
                created_assignments_info.append({
                    'assignment': new_assignment,
                    'employee': employee,
                    'kra': kra
                })
                
            except Exception as e:
                errors.append(f'Error processing assignment {assignment_data}: {str(e)}')
                continue
        
        # Commit all assignments
        db.session.commit()
        
        logger.info(f'Bulk KRA assignment completed: {len(created_assignments)} assignments created')
        
        # Log audit action for each assignment (using stored info, no extra queries)
        if len(created_assignments_info) > 0:
            current_user_identity = get_jwt_identity()
            jwt_payload = get_jwt()
            user_name = jwt_payload.get('name', current_user_identity)
            user_email = jwt_payload.get('email', current_user_identity)
            
            # Log each assignment creation individually (using pre-fetched data)
            for info in created_assignments_info:
                try:
                    assignment = info['assignment']
                    employee = info['employee']
                    kra = info['kra']
                    entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title}"
                    
                    log_audit_action(
                        action_page="KRA Assignment",
                        action_performed="CREATE",
                        entity_id=assignment.id,
                        entity_name=entity_name,
                        new_values=assignment.to_dict(),
                        user_name=user_name,
                        user_email=user_email
                    )
                except Exception as audit_error:
                    logger.error(f"Error logging audit action for assignment {assignment.id}: {str(audit_error)}")
                    # Don't fail the main operation if audit logging fails
        
        # Auto-sync overall allocations for affected employees (using pre-fetched KRA info)
        try:
            # Get unique employee IDs and their KRA years (from stored info, no extra queries)
            employee_years_map = {}
            for info in created_assignments_info:
                employee_id = info['assignment'].employee_id
                kra = info['kra']
                if kra and kra.year:
                    if employee_id not in employee_years_map:
                        employee_years_map[employee_id] = set()
                    employee_years_map[employee_id].add(kra.year)
            
            # Sync each employee's allocations
            for employee_id, years_set in employee_years_map.items():
                try:
                    sync_employee_allocation(
                        employee_id=employee_id,
                        years=list(years_set),
                        updated_by=get_jwt_identity()
                    )
                except Exception as sync_error:
                    logger.warning(f"Failed to auto-sync allocation for employee {employee_id}: {sync_error}")
        except Exception as sync_error:
            logger.warning(f"Failed to auto-sync allocations after bulk KRA assignment creation: {sync_error}")
            # Don't fail the main operation if sync fails
        
        # Convert created assignments to dictionary format
        created_assignments_data = [assignment.to_dict() for assignment in created_assignments]
        
        log_bulk_operation('CREATE', 'KRAAssignment', len(assignments), len(created_assignments), len(errors))
        return jsonify({
            'success': True,
            'data': {
                'created_assignments': created_assignments_data,
                'created_count': len(created_assignments),
                'errors': errors
            }
        }), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('BULK_CREATE', 'KRAAssignment', error_message=str(e), error_code='BULK_CREATE_ERROR', exception=e)
        return jsonify({'success': False, 'error': 'Failed to create bulk KRA assignments'}), 500

@kra_assignment_bp.route('/kra-assignments/bulk-order', methods=['PUT'])
@jwt_required()
@require_permission('kra-assign')
def bulk_update_assignment_order():
    """Update display order for multiple KRA assignments"""
    try:
        log_route_entry('BULK_UPDATE_ORDER', 'KRAAssignment', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        # Validate required fields
        if 'orders' not in data or not isinstance(data['orders'], list):
            log_route_error('BULK_UPDATE_ORDER', 'KRAAssignment', error_message='Missing or invalid "orders" field', error_code='INVALID_DATA')
            return jsonify({'error': 'Missing or invalid "orders" field. Expected a list of {assignment_id, display_order}'}), 400
        
        employee_id = data.get('employee_id')
        if not employee_id:
            log_route_error('BULK_UPDATE_ORDER', 'KRAAssignment', error_message='Missing required field: employee_id', error_code='MISSING_FIELD')
            return jsonify({'error': 'Missing required field: employee_id'}), 400
        
        # Update each assignment's display_order
        updated_count = 0
        for order_item in data['orders']:
            if 'assignment_id' not in order_item or 'display_order' not in order_item:
                continue
            
            assignment_id = order_item['assignment_id']
            display_order = order_item['display_order']
            
            assignment = KRAAssignment.query.get(assignment_id)
            if assignment and assignment.employee_id == employee_id:
                assignment.display_order = display_order
                assignment.updated_at = datetime.utcnow()
                updated_count += 1
        
        db.session.commit()
        
        log_route_success('BULK_UPDATE_ORDER', 'KRAAssignment', updated_count=updated_count, employee_id=employee_id)
        return jsonify({
            'success': True,
            'message': f'Updated display order for {updated_count} assignment(s)',
            'updated_count': updated_count
        }), 200
        
    except Exception as e:
        db.session.rollback()
        log_route_error('BULK_UPDATE_ORDER', 'KRAAssignment', error_message=str(e), error_code='UPDATE_ERROR', exception=e)
        return jsonify({'error': 'Failed to update assignment order'}), 500

@kra_assignment_bp.route('/kra-assignments/<int:assignment_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-assign')
def update_kra_assignment(assignment_id):
    """Update an existing KRA assignment"""
    try:
        log_route_entry('UPDATE', 'KRAAssignment', entity_id=assignment_id, **request.get_json() if request.get_json() else {})
        data = request.get_json()
        # Find the assignment
        assignment = KRAAssignment.query.get(assignment_id)
        if not assignment:
            log_route_error('UPDATE', 'KRAAssignment', error_message='KRA assignment not found', error_code='ASSIGNMENT_NOT_FOUND', entity_id=assignment_id)
            return jsonify({'error': 'KRA assignment not found'}), 404
        
        # Store old values for audit logging
        old_values = assignment.to_dict()
        
        # Update fields if provided
        if 'employee_id' in data:
            # Validate employee exists
            employee = Employee.query.get(data['employee_id'])
            if not employee:
                log_route_error('UPDATE', 'KRAAssignment', error_message='Employee not found', error_code='EMPLOYEE_NOT_FOUND', entity_id=assignment_id)
                return jsonify({'error': 'Employee not found'}), 400
            assignment.employee_id = data['employee_id']
        
        if 'kra_id' in data:
            # Validate KRA exists
            kra = KRA.query.get(data['kra_id'])
            if not kra:
                log_route_error('UPDATE', 'KRAAssignment', error_message='KRA not found', error_code='KRA_NOT_FOUND', entity_id=assignment_id)
                return jsonify({'error': 'KRA not found'}), 400
            assignment.kra_id = data['kra_id']
        
        if 'display_order' in data:
            assignment.display_order = data['display_order']
        
        # Update metadata
        assignment.updated_at = datetime.utcnow()
        
        db.session.commit()
        logger.info(f'KRA assignment {assignment_id} updated successfully')
        
        # Log KRA assignment update
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for KRA ASSIGNMENT EDIT: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for KRA ASSIGNMENT EDIT: {jwt_payload}")
        logger.info(f"Logging KRA assignment edit for user: {user_name} ({user_email})")
        
        try:
            # Get employee and KRA names for entity_name
            employee = Employee.query.get(assignment.employee_id)
            kra = KRA.query.get(assignment.kra_id)
            entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title}" if employee and kra else f"Assignment {assignment_id}"
            
            log_audit_action(
                action_page="KRA Assignment",
                action_performed="EDIT",
                entity_id=assignment.id,
                entity_name=entity_name,
                old_values=old_values,
                new_values=data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        # Auto-sync overall allocation - determine affected years
        try:
            employee_id = assignment.employee_id
            years_to_sync = None
            if assignment.kra and assignment.kra.year:
                years_to_sync = [assignment.kra.year]
            # Also check if employee_id or kra_id changed
            if 'employee_id' in data or 'kra_id' in data:
                # Re-sync with auto-detection
                sync_employee_allocation(
                    employee_id=employee_id,
                    years=years_to_sync,
                    updated_by=get_jwt_identity()
                )
        except Exception as sync_error:
            logger.warning(f"Failed to auto-sync allocation after KRA assignment update: {sync_error}")
        
        log_route_success('UPDATE', 'KRAAssignment', entity_id=assignment_id)
        return jsonify(assignment.to_dict()), 200
        
    except Exception as e:
        db.session.rollback()
        log_route_error('UPDATE', 'KRAAssignment', error_message=str(e), error_code='UPDATE_ERROR', entity_id=assignment_id, exception=e)
        return jsonify({'error': 'Failed to update KRA assignment'}), 500

@kra_assignment_bp.route('/kra-assignments/<int:assignment_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-assign')
def delete_kra_assignment(assignment_id):
    """Delete a KRA assignment - OPTIMIZED to avoid N+1 queries"""
    try:
        # OPTIMIZATION: Use joinedload to fetch KRA and Employee in single query
        assignment = db.session.query(KRAAssignment).options(
            joinedload(KRAAssignment.kra),
            joinedload(KRAAssignment.employee)
        ).filter(KRAAssignment.id == assignment_id).first()
        
        log_route_entry('DELETE', 'KRAAssignment', entity_id=assignment_id)
        # Find the assignment
        assignment = KRAAssignment.query.get(assignment_id)
        if not assignment:
            log_route_error('DELETE', 'KRAAssignment', error_message='KRA assignment not found', error_code='ASSIGNMENT_NOT_FOUND', entity_id=assignment_id)
            return jsonify({'error': 'KRA assignment not found'}), 404
        
        # Store assignment info for logging (using already-loaded relationships)
        employee_id = assignment.employee_id
        employee = assignment.employee
        kra = assignment.kra
        
        # Build entity_name using pre-loaded data
        entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title}" if employee and kra else f"Assignment {assignment_id}"
        
        # Store year before deletion for sync
        year_to_sync = [kra.year] if kra and kra.year else None
        
        # Capture assignment data before deletion (optimized - build dict manually to avoid to_dict() N+1)
        assignment_data = {
            'id': assignment.id,
            'employee_id': assignment.employee_id,
            'kra_id': assignment.kra_id,
            'assigned_by': assignment.assigned_by,
            'display_order': assignment.display_order,
            'created_at': assignment.created_at.isoformat() if assignment.created_at else None,
            'updated_at': assignment.updated_at.isoformat() if assignment.updated_at else None,
        }
        
        db.session.delete(assignment)
        db.session.commit()
        
        logger.info(f'KRA assignment {assignment_id} deleted successfully')
        
        # Log KRA assignment deletion
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        try:
            log_audit_action(
                action_page="KRA Assignment",
                action_performed="DELETE",
                entity_id=assignment_id,
                entity_name=entity_name,
                old_values=assignment_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        # Auto-sync overall allocation after deletion
        try:
            sync_employee_allocation(
                employee_id=employee_id,
                years=year_to_sync,
                updated_by=get_jwt_identity()
            )
        except Exception as sync_error:
            logger.warning(f"Failed to auto-sync allocation after KRA assignment deletion: {sync_error}")
        
        log_route_success('DELETE', 'KRAAssignment', entity_id=assignment_id, employee_name=employee.first_name + ' ' + employee.last_name if employee else 'Unknown', kra_name=kra.kra_title if kra else 'Unknown')
        return jsonify({'message': 'KRA assignment deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'KRAAssignment', error_message=str(e), error_code='DELETE_ERROR', entity_id=assignment_id, exception=e)
        return jsonify({'error': 'Failed to delete KRA assignment'}), 500

@kra_assignment_bp.route('/kra-assignments/available/<int:employee_id>', methods=['GET'])
@jwt_required()
@require_permission('kra-assign-view')
def get_available_kras_for_employee(employee_id):
    """Get KRAs that are not assigned to a specific employee"""
    try:
        log_route_entry('GET', 'AvailableKRA', entity_id=employee_id, employee_id=employee_id)
        # Get employee's current assignments
        assigned_kra_ids = db.session.query(KRAAssignment.kra_id).filter_by(employee_id=employee_id).all()
        assigned_kra_ids = [kra_id[0] for kra_id in assigned_kra_ids]
        
        # Get all KRAs except those already assigned
        available_kras = db.session.query(KRA).filter(~KRA.id.in_(assigned_kra_ids)).all()
        
        # Convert to dictionary format
        kras_data = [kra.to_dict() for kra in available_kras]
        
        log_route_success('GET', 'AvailableKRA', entity_id=employee_id, total_count=len(kras_data))
        return jsonify({
            'success': True,
            'data': {
                'available_kras': kras_data
            }
        }), 200
        
    except Exception as e:
        log_route_error('GET', 'AvailableKRA', error_message=str(e), error_code='FETCH_ERROR', entity_id=employee_id, exception=e)
        return jsonify({'success': False, 'error': 'Failed to fetch available KRAs'}), 500
