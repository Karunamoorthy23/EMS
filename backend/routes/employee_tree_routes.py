"""
Employee Tree management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from collections import defaultdict

from database.models import db, Employee, EmployeeHierarchy
from middlewares.permission_middleware import require_permission
from utils.audit_utils import log_employee_tree_action

logger = logging.getLogger(__name__)
employee_tree_bp = Blueprint('employee_tree', __name__)


@employee_tree_bp.route('/employee-tree', methods=['GET'])
@jwt_required()
@require_permission('view-employee-tree')
def get_employee_tree():
    """Get the complete employee tree hierarchy"""
    try:
        # Get all employees
        employees = Employee.query.filter(
            Employee.employee_status != 'Inactive'
        ).all()
        
        # Get all hierarchy relationships
        hierarchies = EmployeeHierarchy.query.all()
        
        # Build employee lookup
        employee_dict = {emp.id: emp.to_dict() for emp in employees}
        
        # Build hierarchy map: manager_id -> [employee_ids]
        hierarchy_map = defaultdict(list)
        for hier in hierarchies:
            hierarchy_map[hier.manager_id].append(hier.employee_id)
        
        # Calculate team sizes (direct + indirect reports)
        def calculate_team_size(emp_id, visited=None):
            if visited is None:
                visited = set()
            if emp_id in visited:
                return 0
            visited.add(emp_id)
            
            direct_reports = hierarchy_map.get(emp_id, [])
            total = len(direct_reports)
            for report_id in direct_reports:
                total += calculate_team_size(report_id, visited.copy())
            return total
        
        # Build tree structure
        def build_node(emp_id, level=0):
            emp_data = employee_dict.get(emp_id)
            if not emp_data:
                return None
            
            direct_reports = hierarchy_map.get(emp_id, [])
            team_size = calculate_team_size(emp_id)
            
            node = {
                'id': emp_id,
                'name': f"{emp_data.get('first_name', '')} {emp_data.get('last_name', '')}".strip(),
                'title': emp_data.get('designation', '') or emp_data.get('zoho_role', ''),
                'avatar': emp_data.get('photo'),
                'email': emp_data.get('email'),
                'employee_id': emp_data.get('employee_id'),
                'team_size': team_size,
                'direct_reports_count': len(direct_reports),
                'children': []
            }
            
            # Add children
            for child_id in direct_reports:
                child_node = build_node(child_id, level + 1)
                if child_node:
                    node['children'].append(child_node)
            
            return node
        
        # Find root nodes (employees who are not managed by anyone, or have no hierarchy entry as employee)
        all_employee_ids = set(emp.id for emp in employees)
        managed_employee_ids = set(hier.employee_id for hier in hierarchies)
        root_ids = all_employee_ids - managed_employee_ids
        
        # If no root nodes found, use all employees without hierarchy
        if not root_ids:
            root_ids = all_employee_ids
        
        # Build tree starting from roots
        tree_nodes = []
        for root_id in root_ids:
            node = build_node(root_id)
            if node:
                tree_nodes.append(node)
        
        return jsonify({
            'success': True,
            'tree': tree_nodes,
            'total_employees': len(employees),
            'total_relationships': len(hierarchies)
        }), 200
        
    except Exception as e:
        logger.error(f'Error fetching employee tree: {str(e)}')
        return jsonify({
            'success': False,
            'error': 'Failed to fetch employee tree',
            'details': str(e)
        }), 500


@employee_tree_bp.route('/employee-tree/employee/<int:employee_id>', methods=['GET'])
@jwt_required()
@require_permission('view-employee-tree')
def get_employee_subtree(employee_id):
    """Get subtree starting from a specific employee"""
    try:
        employee = Employee.query.get(employee_id)
        if not employee:
            return jsonify({
                'success': False,
                'error': 'Employee not found'
            }), 404
        
        # Get all employees
        employees = Employee.query.filter(
            Employee.employee_status != 'Inactive'
        ).all()
        employee_dict = {emp.id: emp.to_dict() for emp in employees}
        
        # Get hierarchy relationships
        hierarchies = EmployeeHierarchy.query.all()
        hierarchy_map = defaultdict(list)
        for hier in hierarchies:
            hierarchy_map[hier.manager_id].append(hier.employee_id)
        
        def calculate_team_size(emp_id, visited=None):
            if visited is None:
                visited = set()
            if emp_id in visited:
                return 0
            visited.add(emp_id)
            
            direct_reports = hierarchy_map.get(emp_id, [])
            total = len(direct_reports)
            for report_id in direct_reports:
                total += calculate_team_size(report_id, visited.copy())
            return total
        
        def build_node(emp_id):
            emp_data = employee_dict.get(emp_id)
            if not emp_data:
                return None
            
            direct_reports = hierarchy_map.get(emp_id, [])
            team_size = calculate_team_size(emp_id)
            
            node = {
                'id': emp_id,
                'name': f"{emp_data.get('first_name', '')} {emp_data.get('last_name', '')}".strip(),
                'title': emp_data.get('designation', '') or emp_data.get('zoho_role', ''),
                'avatar': emp_data.get('photo'),
                'email': emp_data.get('email'),
                'employee_id': emp_data.get('employee_id'),
                'team_size': team_size,
                'direct_reports_count': len(direct_reports),
                'children': []
            }
            
            for child_id in direct_reports:
                child_node = build_node(child_id)
                if child_node:
                    node['children'].append(child_node)
            
            return node
        
        root_node = build_node(employee_id)
        
        return jsonify({
            'success': True,
            'tree': root_node
        }), 200
        
    except Exception as e:
        logger.error(f'Error fetching employee subtree: {str(e)}')
        return jsonify({
            'success': False,
            'error': 'Failed to fetch employee subtree',
            'details': str(e)
        }), 500


@employee_tree_bp.route('/employee-tree/assign', methods=['POST'])
@jwt_required()
@require_permission('edit-employee-tree')
def assign_employee():
    """Assign employee(s) to a manager (allows duplicates)"""
    try:
        # Check if EmployeeHierarchy table exists
        try:
            test_query = EmployeeHierarchy.query.limit(1).all()
        except Exception as table_error:
            logger.error(f'EmployeeHierarchy table error: {str(table_error)}')
            return jsonify({
                'success': False,
                'error': 'Employee hierarchy table not found. Please run database migration.',
                'code': 'TABLE_NOT_FOUND',
                'details': str(table_error) if request.environ.get('FLASK_ENV') == 'development' else None
            }), 500
        
        data = request.get_json()
        manager_id = data.get('manager_id')
        employee_ids = data.get('employee_ids', [])
        
        if not manager_id:
            return jsonify({
                'success': False,
                'error': 'Manager ID is required'
            }), 400
        
        if not employee_ids:
            return jsonify({
                'success': False,
                'error': 'At least one employee ID is required'
            }), 400
        
        # Verify manager exists
        manager = Employee.query.get(manager_id)
        if not manager:
            return jsonify({
                'success': False,
                'error': 'Manager not found'
            }), 404
        
        # Verify employees exist
        employees = Employee.query.filter(Employee.id.in_(employee_ids)).all()
        if len(employees) != len(employee_ids):
            return jsonify({
                'success': False,
                'error': 'One or more employees not found'
            }), 404
        
        # Prevent self-assignment
        if manager_id in employee_ids:
            return jsonify({
                'success': False,
                'error': 'Cannot assign employee to themselves'
            }), 400
        
        # Create hierarchy entries (allow duplicates - same employee under multiple managers)
        created = []
        existing = []
        
        for emp_id in employee_ids:
            # Check if relationship already exists
            existing_hier = EmployeeHierarchy.query.filter_by(
                manager_id=manager_id,
                employee_id=emp_id
            ).first()
            
            if existing_hier:
                existing.append(emp_id)
            else:
                new_hier = EmployeeHierarchy(
                    manager_id=manager_id,
                    employee_id=emp_id
                )
                db.session.add(new_hier)
                created.append(emp_id)
        
        db.session.commit()
        
        # Log action - get user name and email from JWT claims
        claims = get_jwt()
        user_email = claims.get('email') or get_jwt_identity()
        user_name = claims.get('name')
        log_employee_tree_action(
            action_performed='ASSIGN_HIERARCHY',
            employee=manager,
            new_values={'assigned_employees': employee_ids},
            user_name=user_name,
            user_email=user_email
        )
        
        return jsonify({
            'success': True,
            'message': f'Successfully assigned {len(created)} employee(s)',
            'created': created,
            'existing': existing
        }), 201
        
    except Exception as e:
        db.session.rollback()
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'Error assigning employee: {str(e)}')
        logger.error(f'Traceback: {error_trace}')
        return jsonify({
            'success': False,
            'error': 'Failed to assign employee',
            'details': str(e),
            'traceback': error_trace if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


@employee_tree_bp.route('/employee-tree/unassign', methods=['POST'])
@jwt_required()
@require_permission('edit-employee-tree')
def unassign_employee():
    """Remove employee(s) from a manager"""
    try:
        data = request.get_json()
        manager_id = data.get('manager_id')
        employee_ids = data.get('employee_ids', [])
        
        if not manager_id or not employee_ids:
            return jsonify({
                'success': False,
                'error': 'Manager ID and employee IDs are required'
            }), 400
        
        # Delete hierarchy entries
        deleted = EmployeeHierarchy.query.filter(
            EmployeeHierarchy.manager_id == manager_id,
            EmployeeHierarchy.employee_id.in_(employee_ids)
        ).delete(synchronize_session=False)
        
        db.session.commit()
        
        # Log action - get user name and email from JWT claims
        manager = Employee.query.get(manager_id)
        if manager:
            claims = get_jwt()
            user_email = claims.get('email') or get_jwt_identity()
            user_name = claims.get('name')
            log_employee_tree_action(
                action_performed='UNASSIGN_HIERARCHY',
                employee=manager,
                old_values={'unassigned_employees': employee_ids},
                user_name=user_name,
                user_email=user_email
            )
        
        return jsonify({
            'success': True,
            'message': f'Successfully unassigned {deleted} employee(s)',
            'deleted_count': deleted
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error unassigning employee: {str(e)}')
        return jsonify({
            'success': False,
            'error': 'Failed to unassign employee',
            'details': str(e)
        }), 500


@employee_tree_bp.route('/employee-tree/employees', methods=['GET'])
@jwt_required()
@require_permission('view-employee-tree')
def get_all_employees():
    """Get all employees for selection dropdown"""
    try:
        employees = Employee.query.filter(
            Employee.employee_status != 'Inactive'
        ).order_by(Employee.first_name, Employee.last_name).all()
        
        employee_list = [{
            'id': emp.id,
            'name': f"{emp.first_name} {emp.last_name}".strip(),
            'title': emp.designation or emp.zoho_role or '',
            'email': emp.email,
            'employee_id': emp.employee_id,
            'avatar': emp.photo
        } for emp in employees]
        
        return jsonify({
            'success': True,
            'employees': employee_list
        }), 200
        
    except Exception as e:
        logger.error(f'Error fetching employees: {str(e)}')
        return jsonify({
            'success': False,
            'error': 'Failed to fetch employees',
            'details': str(e)
        }), 500

