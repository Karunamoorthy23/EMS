"""
Employee Tree management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from collections import defaultdict

from backend_v2.database.models import db, Employee, Project, ProjectAllocation
from backend_v2.middlewares.permission_middleware import require_permission, require_any_permission
from backend_v2.utils.audit_utils import log_employee_tree_action
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
employee_tree_bp = Blueprint('employee_tree', __name__)


@employee_tree_bp.route('/employee-tree', methods=['GET'])
@jwt_required()
@require_permission('view-employee-tree')
def get_employee_tree():
    """Get the complete employee tree hierarchy based on reporting_manager_id"""
    try:
        log_route_entry('GET', 'EmployeeTree')
        # Get all employees - only Active status
        # Use eager loading to prevent N+1 query problem
        from sqlalchemy.orm import joinedload
        employees = Employee.query.options(
            joinedload(Employee.department_rel),
            joinedload(Employee.designation_rel),
            joinedload(Employee.role),
            joinedload(Employee.reporting_manager)
        ).filter(
            Employee.employee_status == 'Active'
        ).all()
        
        # Build employee lookup by ID
        employee_dict = {emp.id: emp.to_dict() for emp in employees}
        
        # Build hierarchy map: manager_id -> [employee_ids]
        # Now we can directly use reporting_manager_id
        hierarchy_map = defaultdict(list)
        
        for emp in employees:
            if emp.reporting_manager_id:
                manager_id = emp.reporting_manager_id
                
                if manager_id != emp.id:  # Prevent self-assignment
                    hierarchy_map[manager_id].append(emp.id)
                else:
                    logger.warning(f'Circular reference detected: Employee {emp.first_name} {emp.last_name} (ID: {emp.id}) reports to themselves')
        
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
        
        # Find root nodes (employees who don't have a reporting_manager_id)
        all_employee_ids = set(emp.id for emp in employees)
        managed_employee_ids = set()
        
        for emp in employees:
            if emp.reporting_manager_id:
                    managed_employee_ids.add(emp.id)
        
        root_ids = all_employee_ids - managed_employee_ids
        
        # If no root nodes found, use all employees
        if not root_ids:
            root_ids = all_employee_ids
        
        # Build tree starting from roots
        tree_nodes = []
        for root_id in root_ids:
            node = build_node(root_id)
            if node:
                tree_nodes.append(node)
        
        # Count total relationships
        total_relationships = sum(len(children) for children in hierarchy_map.values())
        
        log_route_success('GET', 'EmployeeTree', total_employees=len(employees), total_relationships=total_relationships)
        return jsonify({
            'success': True,
            'tree': tree_nodes,
            'total_employees': len(employees),
            'total_relationships': total_relationships
        }), 200
        
    except Exception as e:
        log_route_error('GET', 'EmployeeTree', error_message=str(e), exception=e)
        return jsonify({
            'success': False,
            'error': 'Failed to fetch employee tree',
            'details': str(e)
        }), 500


@employee_tree_bp.route('/employee-tree/employee/<int:employee_id>', methods=['GET'])
@jwt_required()
@require_any_permission(['view-employee-tree', 'kra-assign-view'])
def get_employee_subtree(employee_id):
    """Get subtree starting from a specific employee based on reporting_manager_id
    
    Accessible to:
    - Users with 'view-employee-tree' permission (full access to Employee Tree page)
    - Users with KRA permissions (kra-assign-view, kra-assign, kra-view) for KRA assignment purposes
    """
    try:
        log_route_entry('GET', 'EmployeeSubtree', entity_id=employee_id)
        employee = Employee.query.get(employee_id)
        if not employee:
            return jsonify({
                'success': False,
                'error': 'Employee not found'
            }), 404
        
        # Get all employees - only Active status
        from sqlalchemy.orm import joinedload
        employees = Employee.query.options(
            joinedload(Employee.department_rel),
            joinedload(Employee.designation_rel),
            joinedload(Employee.role),
            joinedload(Employee.reporting_manager)
        ).filter(
            Employee.employee_status == 'Active'
        ).all()
        employee_dict = {emp.id: emp.to_dict() for emp in employees}
        
        # Build hierarchy map using reporting_manager_id directly
        hierarchy_map = defaultdict(list)
        
        for emp in employees:
            if emp.reporting_manager_id:
                manager_id = emp.reporting_manager_id
                
                if manager_id != emp.id:  # Prevent self-assignment
                    hierarchy_map[manager_id].append(emp.id)
                else:
                    logger.warning(f'Circular reference detected: Employee {emp.first_name} {emp.last_name} (ID: {emp.id}) reports to themselves')
        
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
        
        # Get direct reports count for debugging
        direct_reports = hierarchy_map.get(employee_id, [])
        
        # Find parent employee (manager)
        parent_employee = None
        if employee.reporting_manager_id:
            parent_emp = Employee.query.get(employee.reporting_manager_id)
            if parent_emp:
                parent_employee = {
                    'id': parent_emp.id,
                    'name': f"{parent_emp.first_name} {parent_emp.last_name}".strip(),
                    'title': (parent_emp.designation_rel.designation_name if parent_emp.designation_rel else None) or parent_emp.zoho_role or '',
                    'avatar': parent_emp.photo,
                    'employee_id': parent_emp.employee_id
                }
        
        return jsonify({
            'success': True,
            'tree': root_node,
            'parent': parent_employee,
            'debug': {
                'employee_id': employee_id,
                'employee_name': f"{employee.first_name} {employee.last_name}".strip(),
                'direct_reports_count': len(direct_reports),
                'direct_reports_ids': direct_reports,
                'team_size': root_node.get('team_size', 0) if root_node else 0,
                'children_count': len(root_node.get('children', [])) if root_node else 0
            }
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
    """Assign employee(s) to a manager by updating reporting_manager_id"""
    try:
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
        
        # Update reporting_manager_id for each employee
        updated = []
        already_assigned = []
        
        for emp in employees:
            # Check if already assigned to this manager
            if emp.reporting_manager_id == manager_id:
                already_assigned.append(emp.id)
            else:
                emp.reporting_manager_id = manager_id
                updated.append(emp.id)
        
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
            'message': f'Successfully assigned {len(updated)} employee(s)',
            'updated': updated,
            'already_assigned': already_assigned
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
    """Remove employee(s) from a manager by clearing reporting_manager_id"""
    try:
        data = request.get_json()
        manager_id = data.get('manager_id')
        employee_ids = data.get('employee_ids', [])
        
        if not manager_id or not employee_ids:
            return jsonify({
                'success': False,
                'error': 'Manager ID and employee IDs are required'
            }), 400
        
        # Verify manager exists
        manager = Employee.query.get(manager_id)
        if not manager:
            return jsonify({
                'success': False,
                'error': 'Manager not found'
            }), 404
        
        # Get employees and clear their reporting_manager_id if it matches the manager
        employees = Employee.query.filter(Employee.id.in_(employee_ids)).all()
        unassigned_count = 0
        
        for emp in employees:
            if emp.reporting_manager_id == manager_id:
                emp.reporting_manager_id = None
                unassigned_count += 1
        
        db.session.commit()
        
        # Log action - get user name and email from JWT claims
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
            'message': f'Successfully unassigned {unassigned_count} employee(s)',
            'deleted_count': unassigned_count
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
        # Use eager loading to prevent N+1 query problem
        from sqlalchemy.orm import joinedload
        employees = Employee.query.options(
            joinedload(Employee.designation_rel),
            joinedload(Employee.reporting_manager)
        ).filter(
            Employee.employee_status == 'Active'
        ).order_by(Employee.first_name, Employee.last_name).all()
        
        employee_list = [{
            'id': emp.id,
            'name': f"{emp.first_name} {emp.last_name}".strip(),
            'title': (emp.designation_rel.designation_name if emp.designation_rel else None) or emp.zoho_role or '',
            'email': emp.email,
            'employee_id': emp.employee_id,
            'avatar': emp.photo,
            'reporting_manager_name': f"{emp.reporting_manager.first_name} {emp.reporting_manager.last_name}".strip() if emp.reporting_manager else None,  # Get from relationship
            'reporting_manager_id': emp.reporting_manager_id  # Include to identify root employees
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


@employee_tree_bp.route('/employee-tree/project-team-employees/<int:employee_id>', methods=['GET'])
@jwt_required()
def get_project_team_employees(employee_id):
    """Get employee IDs from all projects where the given employee is the Project Manager"""
    try:
        # Verify employee exists
        employee = Employee.query.get(employee_id)
        if not employee:
            return jsonify({
                'success': False,
                'error': 'Employee not found'
            }), 404
        
        # Find all projects where this employee is the project manager
        projects = Project.query.filter_by(project_manager_id=employee_id).all()
        
        if not projects:
            return jsonify({
                'success': True,
                'employee_ids': []
            }), 200
        
        # Get all project IDs
        project_ids = [project.id for project in projects]
        
        # Get all employees from project_allocations for these projects
        # Only get active allocations
        allocations = ProjectAllocation.query.filter(
            ProjectAllocation.project_id.in_(project_ids),
            ProjectAllocation.status == 'Active'
        ).all()
        
        # Extract unique employee IDs
        employee_ids = list(set([allocation.employee_id for allocation in allocations if allocation.employee_id]))
        
        return jsonify({
            'success': True,
            'employee_ids': employee_ids,
            'project_count': len(project_ids),
            'employee_count': len(employee_ids)
        }), 200
        
    except Exception as e:
        logger.error(f'Error fetching project team employees for employee {employee_id}: {str(e)}')
        return jsonify({
            'success': False,
            'error': 'Failed to fetch project team employees',
            'details': str(e)
        }), 500

