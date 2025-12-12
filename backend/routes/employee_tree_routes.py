"""
Employee Tree management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from collections import defaultdict

from database.models import db, Employee, Project, ProjectAllocation
from middlewares.permission_middleware import require_permission, require_any_permission
from utils.audit_utils import log_employee_tree_action

logger = logging.getLogger(__name__)
employee_tree_bp = Blueprint('employee_tree', __name__)


@employee_tree_bp.route('/employee-tree', methods=['GET'])
@jwt_required()
@require_permission('view-employee-tree')
def get_employee_tree():
    """Get the complete employee tree hierarchy based on reporting_manager_name"""
    try:
        # Get all employees - only Active status
        employees = Employee.query.filter(
            Employee.employee_status == 'Active'
        ).all()
        
        # Build employee lookup by ID
        employee_dict = {emp.id: emp.to_dict() for emp in employees}
        
        # Build lookup maps for matching reporting_manager_name
        # Map 1: Full name (case-insensitive) -> employee_id
        name_to_id_map = {}
        # Map 2: Full name (case-sensitive) -> employee_id (for exact match)
        name_to_id_map_exact = {}
        # Map 3: employee_id -> employee_id
        employee_id_to_id_map = {}
        
        for emp in employees:
            full_name = f"{emp.first_name} {emp.last_name}".strip()
            if full_name:
                # Case-sensitive exact match
                name_to_id_map_exact[full_name] = emp.id
                # Case-insensitive match (normalize to lowercase)
                name_to_id_map[full_name.lower()] = emp.id
            if emp.employee_id:
                employee_id_to_id_map[emp.employee_id] = emp.id
        
        # Build hierarchy map: manager_id -> [employee_ids]
        # by matching reporting_manager_name with employee names/IDs
        hierarchy_map = defaultdict(list)
        
        for emp in employees:
            if emp.reporting_manager_name:
                manager_name = emp.reporting_manager_name.strip()
                manager_id = None
                
                # Try exact match first (case-sensitive)
                manager_id = name_to_id_map_exact.get(manager_name)
                
                # If not found, try matching the beginning of the string
                # (in case reporting_manager_name has employee ID appended, e.g., "John Doe EMP001")
                if not manager_id:
                    for full_name, emp_id in name_to_id_map_exact.items():
                        if manager_name.startswith(full_name):
                            manager_id = emp_id
                            break
                
                # If not found, try case-insensitive match
                if not manager_id:
                    manager_id = name_to_id_map.get(manager_name.lower())
                
                # If still not found, try matching beginning with case-insensitive
                if not manager_id:
                    for full_name_lower, emp_id in name_to_id_map.items():
                        if manager_name.lower().startswith(full_name_lower):
                            manager_id = emp_id
                            break
                
                # If still not found, try by employee_id
                if not manager_id:
                    manager_id = employee_id_to_id_map.get(manager_name)
                
                # If still not found, try extracting employee_id from the end of manager_name
                # (e.g., if manager_name is "John Doe EMP001", try matching "EMP001")
                if not manager_id:
                    # Try to extract potential employee_id from the end (last word)
                    parts = manager_name.split()
                    if len(parts) > 0:
                        potential_employee_id = parts[-1]
                        manager_id = employee_id_to_id_map.get(potential_employee_id)
                
                if manager_id and manager_id != emp.id:  # Prevent self-assignment
                    hierarchy_map[manager_id].append(emp.id)
                elif manager_id == emp.id:
                    logger.warning(f'Circular reference detected: Employee {emp.first_name} {emp.last_name} (ID: {emp.id}) reports to themselves')
                elif manager_name:
                    logger.debug(f'Manager "{manager_name}" not found for employee {emp.first_name} {emp.last_name} (ID: {emp.id})')
        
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
        
        # Find root nodes (employees who don't have a reporting_manager_name or manager not found)
        all_employee_ids = set(emp.id for emp in employees)
        managed_employee_ids = set()
        
        for emp in employees:
            if emp.reporting_manager_name:
                manager_name = emp.reporting_manager_name.strip()
                manager_id = name_to_id_map.get(manager_name) or employee_id_to_id_map.get(manager_name)
                if manager_id:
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
        
        return jsonify({
            'success': True,
            'tree': tree_nodes,
            'total_employees': len(employees),
            'total_relationships': total_relationships
        }), 200
        
    except Exception as e:
        logger.error(f'Error fetching employee tree: {str(e)}')
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'Traceback: {error_trace}')
        return jsonify({
            'success': False,
            'error': 'Failed to fetch employee tree',
            'details': str(e)
        }), 500


@employee_tree_bp.route('/employee-tree/employee/<int:employee_id>', methods=['GET'])
@jwt_required()
@require_any_permission(['view-employee-tree', 'kra-assign-view'])
def get_employee_subtree(employee_id):
    """Get subtree starting from a specific employee based on reporting_manager_name
    
    Accessible to:
    - Users with 'view-employee-tree' permission (full access to Employee Tree page)
    - Users with KRA permissions (kra-assign-view, kra-assign, kra-view) for KRA assignment purposes
    """
    try:
        employee = Employee.query.get(employee_id)
        if not employee:
            return jsonify({
                'success': False,
                'error': 'Employee not found'
            }), 404
        
        # Get all employees - only Active status
        employees = Employee.query.filter(
            Employee.employee_status == 'Active'
        ).all()
        employee_dict = {emp.id: emp.to_dict() for emp in employees}
        
        # Build lookup maps for matching reporting_manager_name
        # Map 1: Full name (case-insensitive) -> employee_id
        name_to_id_map = {}
        # Map 2: Full name (case-sensitive) -> employee_id (for exact match)
        name_to_id_map_exact = {}
        # Map 3: employee_id -> employee_id
        employee_id_to_id_map = {}
        
        for emp in employees:
            full_name = f"{emp.first_name} {emp.last_name}".strip()
            if full_name:
                # Case-sensitive exact match
                name_to_id_map_exact[full_name] = emp.id
                # Case-insensitive match (normalize to lowercase)
                name_to_id_map[full_name.lower()] = emp.id
            if emp.employee_id:
                employee_id_to_id_map[emp.employee_id] = emp.id
        
        # Build hierarchy map by matching reporting_manager_name
        hierarchy_map = defaultdict(list)
        
        for emp in employees:
            if emp.reporting_manager_name:
                manager_name = emp.reporting_manager_name.strip()
                manager_id = None
                
                # Try exact match first (case-sensitive)
                manager_id = name_to_id_map_exact.get(manager_name)
                
                # If not found, try matching the beginning of the string
                # (in case reporting_manager_name has employee ID appended, e.g., "John Doe EMP001")
                if not manager_id:
                    for full_name, emp_id in name_to_id_map_exact.items():
                        if manager_name.startswith(full_name):
                            manager_id = emp_id
                            break
                
                # If not found, try case-insensitive match
                if not manager_id:
                    manager_id = name_to_id_map.get(manager_name.lower())
                
                # If still not found, try matching beginning with case-insensitive
                if not manager_id:
                    for full_name_lower, emp_id in name_to_id_map.items():
                        if manager_name.lower().startswith(full_name_lower):
                            manager_id = emp_id
                            break
                
                # If still not found, try by employee_id
                if not manager_id:
                    manager_id = employee_id_to_id_map.get(manager_name)
                
                # If still not found, try extracting employee_id from the end of manager_name
                # (e.g., if manager_name is "John Doe EMP001", try matching "EMP001")
                if not manager_id:
                    # Try to extract potential employee_id from the end (last word)
                    parts = manager_name.split()
                    if len(parts) > 0:
                        potential_employee_id = parts[-1]
                        manager_id = employee_id_to_id_map.get(potential_employee_id)
                
                if manager_id and manager_id != emp.id:
                    hierarchy_map[manager_id].append(emp.id)
                elif manager_id == emp.id:
                    logger.warning(f'Circular reference detected: Employee {emp.first_name} {emp.last_name} (ID: {emp.id}) reports to themselves')
                elif manager_name:
                    logger.debug(f'Manager "{manager_name}" not found for employee {emp.first_name} {emp.last_name} (ID: {emp.id})')
        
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
        if employee.reporting_manager_name:
            manager_name = employee.reporting_manager_name.strip()
            # Try to find parent using the same matching logic
            parent_id = name_to_id_map_exact.get(manager_name)
            if not parent_id:
                # Try matching beginning of string
                for full_name, emp_id in name_to_id_map_exact.items():
                    if manager_name.startswith(full_name):
                        parent_id = emp_id
                        break
            if not parent_id:
                parent_id = name_to_id_map.get(manager_name.lower())
            if not parent_id:
                for full_name_lower, emp_id in name_to_id_map.items():
                    if manager_name.lower().startswith(full_name_lower):
                        parent_id = emp_id
                        break
            if not parent_id:
                parent_id = employee_id_to_id_map.get(manager_name)
            if not parent_id:
                parts = manager_name.split()
                if len(parts) > 0:
                    potential_employee_id = parts[-1]
                    parent_id = employee_id_to_id_map.get(potential_employee_id)
            
            if parent_id:
                parent_emp = Employee.query.get(parent_id)
                if parent_emp:
                    parent_employee = {
                        'id': parent_emp.id,
                        'name': f"{parent_emp.first_name} {parent_emp.last_name}".strip(),
                        'title': parent_emp.designation or parent_emp.zoho_role or '',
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
    """Assign employee(s) to a manager by updating reporting_manager_name"""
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
        
        # Get manager's full name for reporting_manager_name
        manager_name = f"{manager.first_name} {manager.last_name}".strip()
        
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
        
        # Update reporting_manager_name for each employee
        updated = []
        already_assigned = []
        
        for emp in employees:
            # Check if already assigned to this manager
            if emp.reporting_manager_name and emp.reporting_manager_name.strip() == manager_name:
                already_assigned.append(emp.id)
            else:
                emp.reporting_manager_name = manager_name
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
    """Remove employee(s) from a manager by clearing reporting_manager_name"""
    try:
        data = request.get_json()
        manager_id = data.get('manager_id')
        employee_ids = data.get('employee_ids', [])
        
        if not manager_id or not employee_ids:
            return jsonify({
                'success': False,
                'error': 'Manager ID and employee IDs are required'
            }), 400
        
        # Get manager's full name to verify assignments
        manager = Employee.query.get(manager_id)
        if not manager:
            return jsonify({
                'success': False,
                'error': 'Manager not found'
            }), 404
        
        manager_name = f"{manager.first_name} {manager.last_name}".strip()
        
        # Get employees and clear their reporting_manager_name if it matches the manager
        employees = Employee.query.filter(Employee.id.in_(employee_ids)).all()
        unassigned_count = 0
        
        for emp in employees:
            if emp.reporting_manager_name and emp.reporting_manager_name.strip() == manager_name:
                emp.reporting_manager_name = None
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
        employees = Employee.query.filter(
            Employee.employee_status == 'Active'
        ).order_by(Employee.first_name, Employee.last_name).all()
        
        employee_list = [{
            'id': emp.id,
            'name': f"{emp.first_name} {emp.last_name}".strip(),
            'title': emp.designation or emp.zoho_role or '',
            'email': emp.email,
            'employee_id': emp.employee_id,
            'avatar': emp.photo,
            'reporting_manager_name': emp.reporting_manager_name  # Include to identify root employees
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

