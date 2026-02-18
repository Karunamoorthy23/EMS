"""
KRA Assignment management routes - OPTIMIZED VERSION

PERFORMANCE IMPROVEMENTS:
1. Batch fetching for employees and KRAs in bulk operations
2. Pre-computed lookups to avoid N+1 queries
3. Eager loading with joinedload for relationships
4. Guard clauses for cleaner control flow
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from datetime import datetime
from sqlalchemy.orm import joinedload

from backend_v2.models.models import db, KRAAssignment, KRA, Employee, Department
from backend_v2.routes.overall_kra_allocation_routes import sync_employee_allocation
from backend_v2.services.audit_service import log_audit_action
from backend_v2.middlewares.permission_middleware import require_permission

logger = logging.getLogger(__name__)
kra_assignment_bp = Blueprint('kra_assignments_v2', __name__)


def _batch_load_departments(kras: list) -> dict:
    """
    Batch load department names for KRAs.
    
    OPTIMIZATION: Single query instead of N queries.
    """
    all_dept_ids = set()
    for kra in kras:
        if kra and kra.department_id:
            all_dept_ids.update(kra.department_id)
    
    if not all_dept_ids:
        return {}
    
    departments = Department.query.filter(
        Department.department_id.in_(all_dept_ids)
    ).all()
    
    return {d.department_id: d.department_name for d in departments}


def _serialize_kra_for_assignment(kra, dept_lookup: dict) -> dict:
    """Serialize KRA with pre-loaded department data."""
    if not kra:
        return None
    
    dept_names = [
        dept_lookup.get(did) 
        for did in (kra.department_id or []) 
        if dept_lookup.get(did)
    ]
    
    return {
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


@kra_assignment_bp.route('/kra-assignments', methods=['GET'])
@jwt_required()
@require_permission('kra-assign-view')
def get_kra_assignments():
    """Get all KRA assignments."""
    try:
        assignments = KRAAssignment.query.all()
        return jsonify([a.to_dict() for a in assignments]), 200
    except Exception as e:
        logger.error(f"Error fetching KRA assignments: {e}", exc_info=True)
        return jsonify({'error': 'Failed to fetch KRA assignments'}), 500


@kra_assignment_bp.route('/kra-assignments/employee/<int:employee_id>', methods=['GET'])
@jwt_required()
@require_permission('kra-assign-view')
def get_employee_kra_assignments(employee_id: int):
    """
    Get KRA assignments for an employee.
    
    OPTIMIZATION: Eager loads KRA relationship and batch fetches
    department names to avoid N+1 queries.
    """
    try:
        # Eager load KRA relationship
        assignments = db.session.query(KRAAssignment).options(
            joinedload(KRAAssignment.kra)
        ).filter_by(employee_id=employee_id).order_by(
            KRAAssignment.display_order.asc().nullslast(),
            KRAAssignment.created_at.asc()
        ).all()
        
        # Batch load departments
        kras = [a.kra for a in assignments if a.kra]
        dept_lookup = _batch_load_departments(kras)
        
        # Build response with pre-loaded data
        assignments_data = []
        for assignment in assignments:
            try:
                assignments_data.append({
                    'id': assignment.id,
                    'employee_id': assignment.employee_id,
                    'kra_id': assignment.kra_id,
                    'assigned_by': assignment.assigned_by,
                    'display_order': assignment.display_order,
                    'created_at': assignment.created_at.isoformat() if assignment.created_at else None,
                    'updated_at': assignment.updated_at.isoformat() if assignment.updated_at else None,
                    'kra': _serialize_kra_for_assignment(assignment.kra, dept_lookup),
                    'employee': None  # Not needed - frontend has employee data
                })
            except Exception as e:
                logger.error(f"Error serializing assignment {assignment.id}: {e}")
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
            'data': {'assignments': assignments_data}
        }), 200
        
    except Exception as e:
        logger.error(f"Error fetching employee KRA assignments: {e}", exc_info=True)
        return jsonify({'success': False, 'error': str(e)}), 500


@kra_assignment_bp.route('/kra-assignments', methods=['POST'])
@jwt_required()
@require_permission('kra-assign')
def create_kra_assignment():
    """Create a new KRA assignment."""
    try:
        data = request.get_json()
        
        # Guard clauses
        if not data.get('employee_id'):
            return jsonify({'error': 'Missing required field: employee_id'}), 400
        if not data.get('kra_id'):
            return jsonify({'error': 'Missing required field: kra_id'}), 400
        
        # Check for duplicate
        existing = KRAAssignment.query.filter_by(
            employee_id=data['employee_id'],
            kra_id=data['kra_id']
        ).first()
        
        if existing:
            return jsonify({'error': 'KRA assignment already exists'}), 400
        
        # Validate employee
        employee = Employee.query.get(data['employee_id'])
        if not employee:
            return jsonify({'error': 'Employee not found'}), 400
        
        # Validate KRA
        kra = KRA.query.get(data['kra_id'])
        if not kra:
            return jsonify({'error': 'KRA not found'}), 400
        
        # Create assignment
        new_assignment = KRAAssignment(
            employee_id=data['employee_id'],
            kra_id=data['kra_id'],
            assigned_by=get_jwt_identity()
        )
        
        db.session.add(new_assignment)
        db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
            log_audit_action(
                action_page="KRA Assignment",
                action_performed="CREATE",
                entity_id=new_assignment.id,
                entity_name=f"{employee.first_name} {employee.last_name} -> {kra.kra_title}",
                new_values=new_assignment.to_dict(),
                user_name=jwt_payload.get('name', get_jwt_identity()),
                user_email=jwt_payload.get('email', get_jwt_identity())
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        # Auto-sync allocation
        try:
            years_to_sync = [kra.year] if kra.year else None
            sync_employee_allocation(
                employee_id=data['employee_id'],
                years=years_to_sync,
                updated_by=get_jwt_identity()
            )
        except Exception as sync_error:
            logger.warning(f"Allocation sync failed: {sync_error}")
        
        return jsonify(new_assignment.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error creating KRA assignment: {e}", exc_info=True)
        return jsonify({'error': 'Failed to create KRA assignment'}), 500


@kra_assignment_bp.route('/kra-assignments/bulk', methods=['POST'])
@jwt_required()
@require_permission('kra-assign')
def bulk_create_kra_assignments():
    """
    Create multiple KRA assignments.
    
    OPTIMIZATION: Batch fetches all employees and KRAs upfront,
    then validates against pre-loaded data to avoid N queries.
    """
    try:
        data = request.get_json()
        
        if not data.get('assignments') or not isinstance(data['assignments'], list):
            return jsonify({'error': 'Missing or invalid assignments array'}), 400
        
        assignments = data['assignments']
        if not assignments:
            return jsonify({'error': 'No assignments provided'}), 400
        
        # Collect all IDs for batch fetching
        employee_ids = {a.get('employee_id') for a in assignments if a.get('employee_id')}
        kra_ids = {a.get('kra_id') for a in assignments if a.get('kra_id')}
        
        # Batch fetch employees and KRAs
        employees_dict = {}
        if employee_ids:
            employees = Employee.query.filter(Employee.id.in_(employee_ids)).all()
            employees_dict = {e.id: e for e in employees}
        
        kras_dict = {}
        if kra_ids:
            kras = KRA.query.filter(KRA.id.in_(kra_ids)).all()
            kras_dict = {k.id: k for k in kras}
        
        # Batch check existing assignments
        existing_pairs = set()
        if employee_ids and kra_ids:
            existing = KRAAssignment.query.filter(
                KRAAssignment.employee_id.in_(employee_ids),
                KRAAssignment.kra_id.in_(kra_ids)
            ).all()
            existing_pairs = {(a.employee_id, a.kra_id) for a in existing}
        
        created_assignments = []
        created_info = []
        errors = []
        
        for assignment_data in assignments:
            emp_id = assignment_data.get('employee_id')
            kra_id = assignment_data.get('kra_id')
            
            # Validate
            if not emp_id or not kra_id:
                errors.append(f'Missing required fields: {assignment_data}')
                continue
            
            if (emp_id, kra_id) in existing_pairs:
                errors.append(f'Assignment already exists: employee {emp_id}, KRA {kra_id}')
                continue
            
            employee = employees_dict.get(emp_id)
            if not employee:
                errors.append(f'Employee not found: {emp_id}')
                continue
            
            kra = kras_dict.get(kra_id)
            if not kra:
                errors.append(f'KRA not found: {kra_id}')
                continue
            
            # Create assignment
            new_assignment = KRAAssignment(
                employee_id=emp_id,
                kra_id=kra_id,
                assigned_by=get_jwt_identity()
            )
            
            db.session.add(new_assignment)
            created_assignments.append(new_assignment)
            created_info.append({
                'assignment': new_assignment,
                'employee': employee,
                'kra': kra
            })
        
        db.session.commit()
        
        # Audit logging
        if created_info:
            jwt_payload = get_jwt()
            user_name = jwt_payload.get('name', get_jwt_identity())
            user_email = jwt_payload.get('email', get_jwt_identity())
            
            for info in created_info:
                try:
                    log_audit_action(
                        action_page="KRA Assignment",
                        action_performed="CREATE",
                        entity_id=info['assignment'].id,
                        entity_name=f"{info['employee'].first_name} {info['employee'].last_name} -> {info['kra'].kra_title}",
                        new_values=info['assignment'].to_dict(),
                        user_name=user_name,
                        user_email=user_email
                    )
                except Exception as audit_error:
                    logger.error(f"Audit logging failed: {audit_error}")
        
        # Auto-sync allocations
        try:
            employee_years_map = {}
            for info in created_info:
                emp_id = info['assignment'].employee_id
                kra = info['kra']
                if kra and kra.year:
                    if emp_id not in employee_years_map:
                        employee_years_map[emp_id] = set()
                    employee_years_map[emp_id].add(kra.year)
            
            for emp_id, years_set in employee_years_map.items():
                try:
                    sync_employee_allocation(
                        employee_id=emp_id,
                        years=list(years_set),
                        updated_by=get_jwt_identity()
                    )
                except Exception as sync_error:
                    logger.warning(f"Sync failed for employee {emp_id}: {sync_error}")
        except Exception as sync_error:
            logger.warning(f"Bulk sync failed: {sync_error}")
        
        return jsonify({
            'success': True,
            'data': {
                'created_assignments': [a.to_dict() for a in created_assignments],
                'created_count': len(created_assignments),
                'errors': errors
            }
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error in bulk create: {e}", exc_info=True)
        return jsonify({'success': False, 'error': 'Failed to create bulk KRA assignments'}), 500


@kra_assignment_bp.route('/kra-assignments/bulk-order', methods=['PUT'])
@jwt_required()
@require_permission('kra-assign')
def bulk_update_assignment_order():
    """Update display order for multiple assignments."""
    try:
        data = request.get_json()
        
        if not data.get('orders') or not isinstance(data['orders'], list):
            return jsonify({'error': 'Missing or invalid "orders" field'}), 400
        
        employee_id = data.get('employee_id')
        if not employee_id:
            return jsonify({'error': 'Missing required field: employee_id'}), 400
        
        updated_count = 0
        for order_item in data['orders']:
            assignment_id = order_item.get('assignment_id')
            display_order = order_item.get('display_order')
            
            if assignment_id is None or display_order is None:
                continue
            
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
        logger.error(f"Error updating order: {e}", exc_info=True)
        return jsonify({'error': 'Failed to update assignment order'}), 500


@kra_assignment_bp.route('/kra-assignments/<int:assignment_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-assign')
def update_kra_assignment(assignment_id: int):
    """Update a KRA assignment."""
    try:
        data = request.get_json()
        
        assignment = KRAAssignment.query.get(assignment_id)
        if not assignment:
            return jsonify({'error': 'KRA assignment not found'}), 404
        
        old_values = assignment.to_dict()
        
        if 'employee_id' in data:
            employee = Employee.query.get(data['employee_id'])
            if not employee:
                return jsonify({'error': 'Employee not found'}), 400
            assignment.employee_id = data['employee_id']
        
        if 'kra_id' in data:
            kra = KRA.query.get(data['kra_id'])
            if not kra:
                return jsonify({'error': 'KRA not found'}), 400
            assignment.kra_id = data['kra_id']
        
        if 'display_order' in data:
            assignment.display_order = data['display_order']
        
        assignment.updated_at = datetime.utcnow()
        db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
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
                user_name=jwt_payload.get('name', get_jwt_identity()),
                user_email=jwt_payload.get('email', get_jwt_identity())
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        return jsonify(assignment.to_dict()), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating assignment: {e}", exc_info=True)
        return jsonify({'error': 'Failed to update KRA assignment'}), 500


@kra_assignment_bp.route('/kra-assignments/<int:assignment_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-assign')
def delete_kra_assignment(assignment_id: int):
    """
    Delete a KRA assignment.
    
    OPTIMIZATION: Eager loads relationships in single query.
    """
    try:
        # Eager load relationships
        assignment = db.session.query(KRAAssignment).options(
            joinedload(KRAAssignment.kra),
            joinedload(KRAAssignment.employee)
        ).filter(KRAAssignment.id == assignment_id).first()
        
        if not assignment:
            return jsonify({'error': 'KRA assignment not found'}), 404
        
        # Store info before deletion
        employee_id = assignment.employee_id
        employee = assignment.employee
        kra = assignment.kra
        entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title}" if employee and kra else f"Assignment {assignment_id}"
        year_to_sync = [kra.year] if kra and kra.year else None
        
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
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
            log_audit_action(
                action_page="KRA Assignment",
                action_performed="DELETE",
                entity_id=assignment_id,
                entity_name=entity_name,
                old_values=assignment_data,
                user_name=jwt_payload.get('name', get_jwt_identity()),
                user_email=jwt_payload.get('email', get_jwt_identity())
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        # Auto-sync allocation
        try:
            sync_employee_allocation(
                employee_id=employee_id,
                years=year_to_sync,
                updated_by=get_jwt_identity()
            )
        except Exception as sync_error:
            logger.warning(f"Allocation sync failed: {sync_error}")
        
        return jsonify({'message': 'KRA assignment deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting assignment: {e}", exc_info=True)
        return jsonify({'error': 'Failed to delete KRA assignment'}), 500


@kra_assignment_bp.route('/kra-assignments/available/<int:employee_id>', methods=['GET'])
@jwt_required()
@require_permission('kra-assign-view')
def get_available_kras_for_employee(employee_id: int):
    """Get KRAs not assigned to an employee."""
    try:
        # Get assigned KRA IDs
        assigned_kra_ids = db.session.query(KRAAssignment.kra_id).filter_by(
            employee_id=employee_id
        ).all()
        assigned_ids = {kra_id[0] for kra_id in assigned_kra_ids}
        
        # Get available KRAs
        if assigned_ids:
            available_kras = KRA.query.filter(~KRA.id.in_(assigned_ids)).all()
        else:
            available_kras = KRA.query.all()
        
        return jsonify({
            'success': True,
            'data': {'available_kras': [k.to_dict() for k in available_kras]}
        }), 200
        
    except Exception as e:
        logger.error(f"Error fetching available KRAs: {e}", exc_info=True)
        return jsonify({'success': False, 'error': 'Failed to fetch available KRAs'}), 500
