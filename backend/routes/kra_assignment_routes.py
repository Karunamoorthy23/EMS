"""
KRA Assignment management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from middlewares.permission_middleware import require_permission
from database.models import db, KRAAssignment, KRA, Employee
from datetime import datetime
from routes.overall_kra_allocation_routes import sync_employee_allocation
from utils.audit_utils import log_audit_action

logger = logging.getLogger(__name__)
kra_assignment_bp = Blueprint('kra_assignments', __name__)

@kra_assignment_bp.route('/kra-assignments', methods=['GET'])
@jwt_required()
@require_permission('kra-assign-view')
def get_kra_assignments():
    """Get all KRA assignments"""
    try:
        # Get all KRA assignments
        assignments = db.session.query(KRAAssignment).all()
        
        # Convert to dictionary format
        assignments_data = [assignment.to_dict() for assignment in assignments]
        
        return jsonify(assignments_data), 200
        
    except Exception as e:
        logger.error(f"Error fetching KRA assignments: {e}")
        return jsonify({'error': 'Failed to fetch KRA assignments'}), 500

@kra_assignment_bp.route('/kra-assignments/employee/<int:employee_id>', methods=['GET'])
@jwt_required()
@require_permission('kra-assign-view')
def get_employee_kra_assignments(employee_id):
    """Get KRA assignments for a specific employee"""
    try:
        # Get assignments for the employee, ordered by display_order (nulls last) then by created_at
        assignments = db.session.query(KRAAssignment).filter_by(employee_id=employee_id).order_by(
            KRAAssignment.display_order.asc().nullslast(),
            KRAAssignment.created_at.asc()
        ).all()
        logger.info(f"Found {len(assignments)} assignments for employee {employee_id}")
        
        # Convert to dictionary format
        assignments_data = []
        for assignment in assignments:
            try:
                # Try to get KRA data manually if relationship fails
                kra_data = None
                try:
                    if assignment.kra:
                        kra_data = assignment.kra.to_dict()
                except:
                    # If KRA relationship fails, try to get KRA data directly
                    try:
                        from database.models import KRA
                        kra = KRA.query.get(assignment.kra_id)
                        if kra:
                            kra_data = kra.to_dict()
                    except:
                        logger.warning(f"Could not load KRA data for assignment {assignment.id}")
                
                # Try to get Employee data manually if relationship fails
                employee_data = None
                try:
                    if assignment.employee:
                        employee_data = assignment.employee.to_dict()
                except:
                    # If Employee relationship fails, try to get Employee data directly
                    try:
                        from database.models import Employee
                        employee = Employee.query.get(assignment.employee_id)
                        if employee:
                            employee_data = employee.to_dict()
                    except:
                        logger.warning(f"Could not load Employee data for assignment {assignment.id}")
                
                # Create assignment dict with manually loaded data
                assignment_dict = {
                    'id': assignment.id,
                    'employee_id': assignment.employee_id,
                    'kra_id': assignment.kra_id,
                    'assigned_by': assignment.assigned_by,
                    'display_order': assignment.display_order,
                    'created_at': assignment.created_at.isoformat() if assignment.created_at else None,
                    'updated_at': assignment.updated_at.isoformat() if assignment.updated_at else None,
                    'kra': kra_data,
                    'employee': employee_data
                }
                
                assignments_data.append(assignment_dict)
                logger.info(f"Successfully converted assignment {assignment.id} to dict")
                
            except Exception as dict_error:
                logger.error(f"Error converting assignment {assignment.id} to dict: {dict_error}")
                # Add a basic assignment dict without relationships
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
        
        return jsonify({
            'success': True,
            'data': {
                'assignments': assignments_data
            }
        }), 200
        
    except Exception as e:
        logger.error(f"Error fetching employee KRA assignments: {e}")
        logger.error(f"Error type: {type(e)}")
        logger.error(f"Error details: {str(e)}")
        return jsonify({'success': False, 'error': f'Failed to fetch employee KRA assignments: {str(e)}'}), 500

@kra_assignment_bp.route('/kra-assignments', methods=['POST'])
@jwt_required()
@require_permission('kra-assign')
def create_kra_assignment():
    """Create a new KRA assignment"""
    try:
        data = request.get_json()
        
        # Validate required fields
        required_fields = ['employee_id', 'kra_id']
        for field in required_fields:
            if field not in data or not data[field]:
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        # Check if assignment already exists
        existing_assignment = KRAAssignment.query.filter_by(
            employee_id=data['employee_id'],
            kra_id=data['kra_id']
        ).first()
        
        if existing_assignment:
            return jsonify({'error': 'KRA assignment already exists'}), 400
        
        # Validate employee exists
        employee = Employee.query.get(data['employee_id'])
        if not employee:
            return jsonify({'error': 'Employee not found'}), 400
        
        # Validate KRA exists
        kra = KRA.query.get(data['kra_id'])
        if not kra:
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
        
        return jsonify(new_assignment.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error creating KRA assignment: {e}")
        return jsonify({'error': 'Failed to create KRA assignment'}), 500

@kra_assignment_bp.route('/kra-assignments/bulk', methods=['POST'])
@jwt_required()
@require_permission('kra-assign')
def bulk_create_kra_assignments():
    """Create multiple KRA assignments at once"""
    try:
        data = request.get_json()
        
        # Validate required fields
        if 'assignments' not in data or not isinstance(data['assignments'], list):
            return jsonify({'error': 'Missing or invalid assignments array'}), 400
        
        assignments = data['assignments']
        if not assignments:
            return jsonify({'error': 'No assignments provided'}), 400
        
        created_assignments = []
        errors = []
        
        for assignment_data in assignments:
            try:
                # Validate required fields for each assignment
                if 'employee_id' not in assignment_data or 'kra_id' not in assignment_data:
                    errors.append(f'Missing required fields in assignment: {assignment_data}')
                    continue
                
                # Check if assignment already exists
                existing_assignment = KRAAssignment.query.filter_by(
                    employee_id=assignment_data['employee_id'],
                    kra_id=assignment_data['kra_id']
                ).first()
                
                if existing_assignment:
                    errors.append(f'KRA assignment already exists for employee {assignment_data["employee_id"]} and KRA {assignment_data["kra_id"]}')
                    continue
                
                # Validate employee exists
                employee = Employee.query.get(assignment_data['employee_id'])
                if not employee:
                    errors.append(f'Employee not found: {assignment_data["employee_id"]}')
                    continue
                
                # Validate KRA exists
                kra = KRA.query.get(assignment_data['kra_id'])
                if not kra:
                    errors.append(f'KRA not found: {assignment_data["kra_id"]}')
                    continue
                
                # Create new assignment
                new_assignment = KRAAssignment(
                    employee_id=assignment_data['employee_id'],
                    kra_id=assignment_data['kra_id'],
                    assigned_by=get_jwt_identity()
                )
                
                db.session.add(new_assignment)
                created_assignments.append(new_assignment)
                
            except Exception as e:
                errors.append(f'Error processing assignment {assignment_data}: {str(e)}')
                continue
        
        # Commit all assignments
        db.session.commit()
        
        logger.info(f'Bulk KRA assignment completed: {len(created_assignments)} assignments created')
        
        # Log audit action for each assignment individually (not as BULK_IMPORT since there's no file import)
        if len(created_assignments) > 0:
            current_user_identity = get_jwt_identity()
            jwt_payload = get_jwt()
            user_name = jwt_payload.get('name', current_user_identity)
            user_email = jwt_payload.get('email', current_user_identity)
            
            # Log each assignment creation individually
            for assignment in created_assignments:
                try:
                    # Get employee and KRA for entity_name
                    employee = Employee.query.get(assignment.employee_id)
                    kra = KRA.query.get(assignment.kra_id)
                    entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title}" if employee and kra else f"Assignment {assignment.id}"
                    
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
        
        # Auto-sync overall allocations for affected employees
        try:
            # Get unique employee IDs and their KRA years
            employee_years_map = {}
            for assignment in created_assignments:
                employee_id = assignment.employee_id
                if assignment.kra and assignment.kra.year:
                    if employee_id not in employee_years_map:
                        employee_years_map[employee_id] = set()
                    employee_years_map[employee_id].add(assignment.kra.year)
            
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
        logger.error(f"Error creating bulk KRA assignments: {e}")
        return jsonify({'success': False, 'error': 'Failed to create bulk KRA assignments'}), 500

@kra_assignment_bp.route('/kra-assignments/bulk-order', methods=['PUT'])
@jwt_required()
@require_permission('kra-assign')
def bulk_update_assignment_order():
    """Update display order for multiple KRA assignments"""
    try:
        data = request.get_json()
        
        # Validate required fields
        if 'orders' not in data or not isinstance(data['orders'], list):
            return jsonify({'error': 'Missing or invalid "orders" field. Expected a list of {assignment_id, display_order}'}), 400
        
        employee_id = data.get('employee_id')
        if not employee_id:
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
        
        return jsonify({
            'success': True,
            'message': f'Updated display order for {updated_count} assignment(s)',
            'updated_count': updated_count
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating bulk assignment order: {e}")
        return jsonify({'error': 'Failed to update assignment order'}), 500

@kra_assignment_bp.route('/kra-assignments/<int:assignment_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-assign')
def update_kra_assignment(assignment_id):
    """Update an existing KRA assignment"""
    try:
        data = request.get_json()
        # Find the assignment
        assignment = KRAAssignment.query.get(assignment_id)
        if not assignment:
            return jsonify({'error': 'KRA assignment not found'}), 404
        
        # Store old values for audit logging
        old_values = assignment.to_dict()
        
        # Update fields if provided
        if 'employee_id' in data:
            # Validate employee exists
            employee = Employee.query.get(data['employee_id'])
            if not employee:
                return jsonify({'error': 'Employee not found'}), 400
            assignment.employee_id = data['employee_id']
        
        if 'kra_id' in data:
            # Validate KRA exists
            kra = KRA.query.get(data['kra_id'])
            if not kra:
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
        
        return jsonify(assignment.to_dict()), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating KRA assignment: {e}")
        return jsonify({'error': 'Failed to update KRA assignment'}), 500

@kra_assignment_bp.route('/kra-assignments/<int:assignment_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-assign')
def delete_kra_assignment(assignment_id):
    """Delete a KRA assignment"""
    try:
        # Find the assignment
        assignment = KRAAssignment.query.get(assignment_id)
        if not assignment:
            return jsonify({'error': 'KRA assignment not found'}), 404
        
        # Store assignment info for logging
        employee_id = assignment.employee_id
        assignment_data = assignment.to_dict()  # Capture data before deletion
        
        # Get employee and KRA names for entity_name
        employee = Employee.query.get(employee_id)
        kra = KRA.query.get(assignment.kra_id) if assignment.kra_id else None
        entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title}" if employee and kra else f"Assignment {assignment_id}"
        
        # Store year before deletion for sync
        year_to_sync = None
        if assignment.kra and assignment.kra.year:
            year_to_sync = [assignment.kra.year]
        
        db.session.delete(assignment)
        db.session.commit()
        
        logger.info(f'KRA assignment {assignment_id} deleted successfully')
        
        # Log KRA assignment deletion
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for KRA ASSIGNMENT DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for KRA ASSIGNMENT DELETE: {jwt_payload}")
        logger.info(f"Logging KRA assignment deletion for user: {user_name} ({user_email})")
        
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
        
        return jsonify({'message': 'KRA assignment deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting KRA assignment: {e}")
        return jsonify({'error': 'Failed to delete KRA assignment'}), 500

@kra_assignment_bp.route('/kra-assignments/available/<int:employee_id>', methods=['GET'])
@jwt_required()
@require_permission('kra-assign-view')
def get_available_kras_for_employee(employee_id):
    """Get KRAs that are not assigned to a specific employee"""
    try:
        # Get employee's current assignments
        assigned_kra_ids = db.session.query(KRAAssignment.kra_id).filter_by(employee_id=employee_id).all()
        assigned_kra_ids = [kra_id[0] for kra_id in assigned_kra_ids]
        
        # Get all KRAs except those already assigned
        available_kras = db.session.query(KRA).filter(~KRA.id.in_(assigned_kra_ids)).all()
        
        # Convert to dictionary format
        kras_data = [kra.to_dict() for kra in available_kras]
        
        return jsonify({
            'success': True,
            'data': {
                'available_kras': kras_data
            }
        }), 200
        
    except Exception as e:
        logger.error(f"Error fetching available KRAs for employee: {e}")
        return jsonify({'success': False, 'error': 'Failed to fetch available KRAs'}), 500
