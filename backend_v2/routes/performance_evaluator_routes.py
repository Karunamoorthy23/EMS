"""
Performance Evaluator routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from flask import g
import logging
import csv
import io
from datetime import datetime, date
from decimal import Decimal
from sqlalchemy import and_, or_, func
from backend_v2.database.models import db, PerformanceEvaluation, EvaluationCriteria, Employee, Project, ProjectAllocation
from collections import defaultdict
from backend_v2.utils.audit_utils import log_audit_action
from backend_v2.middlewares.permission_middleware import require_permission, get_current_user
from backend_v2.utils.auth_utils import get_user_permissions_from_role
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
performance_evaluator_bp = Blueprint('performance_evaluator', __name__)

# Define the 17 criteria with their categories
CRITERIA_LIST = [
    # Role Effectiveness (20%)
    {'name': 'Domain Mastery', 'category': 'Role Effectiveness'},
    {'name': 'Execution Quality', 'category': 'Role Effectiveness'},
    # Core Values & Work Ethic (35%)
    {'name': 'Hustle & Grit', 'category': 'Core Values & Work Ethic'},
    {'name': 'Learning Velocity', 'category': 'Core Values & Work Ethic'},
    {'name': 'Organized Execution', 'category': 'Core Values & Work Ethic'},
    {'name': 'Professional Maturity', 'category': 'Core Values & Work Ethic'},
    {'name': 'Team Amplifier', 'category': 'Core Values & Work Ethic'},
    # SquareShift DNA (30%)
    {'name': 'Resourcefulness', 'category': 'SquareShift DNA'},
    {'name': 'Chaos Navigation', 'category': 'SquareShift DNA'},
    {'name': 'Solution Builder', 'category': 'SquareShift DNA'},
    {'name': 'Speed with Judgment', 'category': 'SquareShift DNA'},
    {'name': 'Direct Communication', 'category': 'SquareShift DNA'},
    # Growth & Leadership (15%)
    {'name': 'Mentorship', 'category': 'Growth & Leadership'},
    {'name': 'Initiative Taking', 'category': 'Growth & Leadership'},
    {'name': 'Strategic Thinking', 'category': 'Growth & Leadership'},
    {'name': 'Influence', 'category': 'Growth & Leadership'},
    {'name': 'Building for Scale', 'category': 'Growth & Leadership'},
]

CATEGORY_WEIGHTS = {
    'Role Effectiveness': 0.20,
    'Core Values & Work Ethic': 0.35,
    'SquareShift DNA': 0.30,
    'Growth & Leadership': 0.15
}


def get_current_user_employee():
    """Get current user's employee record"""
    try:
        # Get email from JWT claims (identity might be Google user ID)
        claims = get_jwt()
        user_email = claims.get('email') if claims else None
        
        # Fallback to identity if email not in claims
        if not user_email:
            user_email = get_jwt_identity()
        
        if not user_email:
            return None
        return Employee.query.filter_by(email=user_email.lower()).first()
    except Exception as e:
        logger.error(f'Error getting current user employee: {str(e)}')
        return None


def extract_employee_ids_from_tree(node):
    """Extract all employee IDs from hierarchy tree recursively"""
    if not node:
        return []
    ids = [node.get('id')]
    if node.get('children'):
        for child in node['children']:
            ids.extend(extract_employee_ids_from_tree(child))
    return ids


def get_hierarchy_employee_ids(employee_id):
    """Get all employee IDs from the hierarchy tree starting from the given employee"""
    try:
        # Get all employees
        employees = Employee.query.filter(
            Employee.employee_status != 'Inactive'
        ).all()
        employee_dict = {emp.id: emp.to_dict() for emp in employees}
        
        # Build hierarchy map using reporting_manager_id directly
        hierarchy_map = defaultdict(list)
        
        for emp in employees:
            if emp.reporting_manager_id:
                manager_id = emp.reporting_manager_id
                if manager_id != emp.id:  # Prevent self-assignment
                    hierarchy_map[manager_id].append(emp.id)
        
        # Recursively get all employee IDs in the subtree
        def get_subtree_ids(emp_id, visited=None):
            if visited is None:
                visited = set()
            if emp_id in visited:
                return []
            visited.add(emp_id)
            
            ids = [emp_id]
            for child_id in hierarchy_map.get(emp_id, []):
                ids.extend(get_subtree_ids(child_id, visited))
            return ids
        
        return get_subtree_ids(employee_id)
    except Exception as e:
        logger.error(f'Error getting hierarchy employee IDs for {employee_id}: {str(e)}', exc_info=True)
        return []


def get_project_team_employee_ids(employee_id):
    """Get employee IDs from all projects where the given employee is the Project Manager"""
    try:
        # Find all projects where this employee is the project manager
        projects = Project.query.filter_by(project_manager_id=employee_id).all()
        
        if not projects:
            return []
        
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
        
        return employee_ids
    except Exception as e:
        logger.error(f'Error getting project team employee IDs for {employee_id}: {str(e)}', exc_info=True)
        return []


def get_accessible_employee_ids(current_employee):
    """Get list of employee IDs the current user can evaluate - returns hierarchy and project team employees only"""
    if not current_employee:
        logger.warning('get_accessible_employee_ids called with None current_employee')
        return []
    
    user_email = current_employee.email
    
    try:
        # Always get hierarchy and project team employees (permission check is done at page level)
        logger.info(f'User {user_email} fetching hierarchy and project team employees')
        
        # Get hierarchy employee IDs
        hierarchy_ids = get_hierarchy_employee_ids(current_employee.id)
        
        # Get project team employee IDs
        project_team_ids = get_project_team_employee_ids(current_employee.id)
        
        # Combine and deduplicate
        all_accessible_ids = list(set(hierarchy_ids + project_team_ids))
        
        logger.info(f'User {user_email} can access {len(all_accessible_ids)} employees ({len(hierarchy_ids)} from hierarchy, {len(project_team_ids)} from project teams)')
        
        return all_accessible_ids
    except Exception as e:
        logger.error(f'Error in get_accessible_employee_ids: {str(e)}', exc_info=True)
        return []


def can_access_employee(current_employee, employee_id):
    """Check if current user can access the given employee - returns True if employee is in their hierarchy/project teams"""
    if not current_employee:
        return False
    try:
        # Always check if employee is in hierarchy or project teams
        accessible_ids = get_accessible_employee_ids(current_employee)
        return employee_id in accessible_ids
    except Exception as e:
        logger.error(f'Error checking access for employee {employee_id}: {str(e)}', exc_info=True)
        return False


def calculate_section_average(criteria_scores, category):
    """Calculate average score for a category"""
    category_scores = [
        score for crit_name, score in criteria_scores.items()
        if any(c['name'] == crit_name and c['category'] == category for c in CRITERIA_LIST)
        and score is not None
    ]
    if not category_scores:
        return None
    return sum(category_scores) / len(category_scores)


def calculate_overall_score(role_score, values_score, dna_score, leadership_score):
    """Calculate overall weighted score"""
    if not all([role_score, values_score, dna_score, leadership_score]):
        return None
    return (
        (role_score * 0.20) +
        (values_score * 0.35) +
        (dna_score * 0.30) +
        (leadership_score * 0.15)
    )


def determine_talent_segment(overall_score):
    """Determine talent segment based on overall score"""
    if overall_score is None:
        return None
    if overall_score >= 4.5:
        return 'Star'
    elif overall_score >= 3.8:
        return 'High Potential'
    elif overall_score >= 3.0:
        return 'Core'
    else:
        return 'Development Zone'


@performance_evaluator_bp.route('/accessible-employees', methods=['GET'])
@jwt_required()
def get_accessible_employees():
    """Get list of employees user can evaluate - returns all active employees if user has culture-performance-read permission"""
    try:
        log_route_entry('GET', 'AccessibleEmployee', **{k: v for k, v in request.args.items()})
        # Get email from JWT claims (identity might be Google user ID)
        claims = get_jwt()
        user_email = claims.get('email') if claims else None
        
        # Fallback to identity if email not in claims
        if not user_email:
            user_email = get_jwt_identity()
        
        if not user_email:
            logger.warning('No user email found in JWT token')
            return jsonify({'employees': [], 'message': 'User not authenticated'}), 200
        
        # Check if employee record exists
        employee = Employee.query.filter_by(email=user_email.lower()).first()
        if not employee:
            logger.warning(f'Employee record not found for email: {user_email}')
            return jsonify({
                'employees': [],
                'message': 'Your email does not match an employee record. Please contact your administrator.'
            }), 403
        
        if not employee.user_role:
            logger.warning(f'Employee {user_email} exists but has no user_role assigned')
            return jsonify({
                'employees': [],
                'message': 'Your account does not have a role assigned. Please contact your administrator.'
            }), 403
        
        # Check if user has culture-performance-read permission (required to access the page)
        # Note: get_user_permissions_from_role requires an employee record to exist
        user_permissions = get_user_permissions_from_role(user_email)
        logger.debug(f'User {user_email} has permissions: {user_permissions}')
        
        if 'culture-performance-read' not in user_permissions:
            logger.warning(f'User {user_email} (employee_id: {employee.id}, role_id: {employee.user_role}) does not have culture-performance-read permission. Available permissions: {user_permissions}')
            return jsonify({
                'employees': [],
                'message': 'You do not have permission to view employees. Please contact your administrator to request the culture-performance-read permission.'
            }), 403
        
        # Get accessible employee IDs (hierarchy + project teams only)
        accessible_employee_ids = get_accessible_employee_ids(employee)
        
        if not accessible_employee_ids:
            logger.warning(f'User {user_email} (employee_id: {employee.id}) has no accessible employees')
            return jsonify({
                'employees': [],
                'message': 'No employees found in your hierarchy or project teams. You can only view performance evaluations for employees who report to you or are in your project teams.'
            }), 200
        
        # Get employee records for accessible IDs
        employees = Employee.query.filter(
            Employee.id.in_(accessible_employee_ids),
            Employee.employee_status != 'Inactive'
        ).all()
        
        logger.info(f'User {user_email} can access {len(employees)} employees from hierarchy and project teams')
        
        log_route_success('GET', 'AccessibleEmployee', total_count=len(employees))
        return jsonify({
            'employees': [
                {
                    'id': emp.id,
                    'name': f'{emp.first_name} {emp.last_name}',
                    'role': (emp.designation_rel.designation_name if emp.designation_rel else None) or emp.zoho_role or 'N/A',
                    'department': (emp.department_rel.department_name if emp.department_rel else None) or 'N/A',
                    'level': getattr(emp, 'level', 'N/A')
                }
                for emp in employees
            ]
        })
    except Exception as e:
        log_route_error('GET', 'AccessibleEmployee', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({'error': 'Error fetching accessible employees', 'details': str(e), 'employees': []}), 500


@performance_evaluator_bp.route('/employee/<int:employee_id>/history', methods=['GET'])
@jwt_required()
def get_employee_history(employee_id):
    """Get 12-month evaluation history for an employee"""
    try:
        log_route_entry('GET', 'PerformanceHistory', entity_id=employee_id, **{k: v for k, v in request.args.items()})
        current_employee = get_current_user_employee()
        if not current_employee:
            log_route_error('GET', 'PerformanceHistory', error_message='Employee record not found', error_code='EMPLOYEE_NOT_FOUND')
            return jsonify({'error': 'Employee record not found'}), 404
        
        # Check access
        # if not can_access_employee(current_employee, employee_id):
        #     return jsonify({'error': 'Access denied'}), 403
        
        # Get period from query params or use current
        period_month = request.args.get('period_month', type=int)
        period_year = request.args.get('period_year', type=int)
        
        if not period_month or not period_year:
            now = datetime.now()
            period_month = now.month
            period_year = now.year
        
        # Get 12 months of data (selected period + 11 previous)
        history_data = []
        for i in range(12):
            # Calculate month and year
            month = period_month - i
            year = period_year
            while month <= 0:
                month += 12
                year -= 1
            
            # Get evaluation for this period
            evaluation = PerformanceEvaluation.query.filter_by(
                employee_id=employee_id,
                period_month=month,
                period_year=year
            ).first()
            
            period_data = {
                'period_month': month,
                'period_year': year,
                'evaluation': evaluation.to_dict() if evaluation else None,
                'criteria': []
            }
            
            if evaluation:
                criteria = EvaluationCriteria.query.filter_by(evaluation_id=evaluation.evaluation_id).all()
                period_data['criteria'] = [c.to_dict() for c in criteria]
            
            history_data.append(period_data)
        
        log_route_success('GET', 'PerformanceHistory', entity_id=employee_id, history_count=len(history_data))
        return jsonify({
            'employee_id': employee_id,
            'selected_period': {'month': period_month, 'year': period_year},
            'history': history_data
        })
    except Exception as e:
        log_route_error('GET', 'PerformanceHistory', error_message=str(e), error_code='FETCH_ERROR', entity_id=employee_id, exception=e)
        return jsonify({'error': 'Error fetching history', 'details': str(e)}), 500


@performance_evaluator_bp.route('/<int:evaluation_id>', methods=['GET'])
@jwt_required()
def get_evaluation(evaluation_id):
    """Get single evaluation by ID"""
    try:
        log_route_entry('GET', 'PerformanceEvaluation', entity_id=evaluation_id)
        current_employee = get_current_user_employee()
        if not current_employee:
            log_route_error('GET', 'PerformanceEvaluation', error_message='Employee record not found', error_code='EMPLOYEE_NOT_FOUND')
            return jsonify({'error': 'Employee record not found'}), 404
        
        evaluation = PerformanceEvaluation.query.get(evaluation_id)
        if not evaluation:
            log_route_error('GET', 'PerformanceEvaluation', error_message='Evaluation not found', error_code='EVALUATION_NOT_FOUND', entity_id=evaluation_id)
            return jsonify({'error': 'Evaluation not found'}), 404
        
        # Check access
        # if not can_access_employee(current_employee, evaluation.employee_id):
        #     return jsonify({'error': 'Access denied'}), 403
        
        criteria = EvaluationCriteria.query.filter_by(evaluation_id=evaluation_id).all()
        
        result = evaluation.to_dict()
        result['criteria'] = [c.to_dict() for c in criteria]
        
        log_route_success('GET', 'PerformanceEvaluation', entity_id=evaluation_id)
        return jsonify(result)
    except Exception as e:
        log_route_error('GET', 'PerformanceEvaluation', error_message=str(e), error_code='FETCH_ERROR', entity_id=evaluation_id, exception=e)
        return jsonify({'error': 'Error fetching evaluation', 'details': str(e)}), 500


@performance_evaluator_bp.route('', methods=['POST'])
@jwt_required()
@require_permission('culture-performance-create')
def create_or_update_evaluation():
    """Create or update evaluation"""
    try:
        log_route_entry('CREATE_OR_UPDATE', 'PerformanceEvaluation', **request.get_json() if request.get_json() else {})
        current_employee = get_current_user_employee()
        if not current_employee:
            log_route_error('CREATE_OR_UPDATE', 'PerformanceEvaluation', error_message='Employee record not found', error_code='EMPLOYEE_NOT_FOUND')
            return jsonify({'error': 'Employee record not found'}), 404
        
        data = request.get_json()
        if not data:
            log_route_error('CREATE_OR_UPDATE', 'PerformanceEvaluation', error_message='No data provided', error_code='NO_DATA')
            return jsonify({'error': 'No data provided'}), 400
        
        employee_id = data.get('employee_id')
        period_month = data.get('period_month')
        period_year = data.get('period_year')
        criteria_scores = data.get('criteria_scores', {})
        
        # Validation
        if not all([employee_id, period_month, period_year]):
            log_route_error('CREATE_OR_UPDATE', 'PerformanceEvaluation', error_message='employee_id, period_month, and period_year are required', error_code='MISSING_FIELDS')
            return jsonify({'error': 'employee_id, period_month, and period_year are required'}), 400
        
        if not isinstance(period_month, int) or not (1 <= period_month <= 12):
            log_route_error('CREATE_OR_UPDATE', 'PerformanceEvaluation', error_message='period_month must be between 1 and 12', error_code='INVALID_PERIOD_MONTH')
            return jsonify({'error': 'period_month must be between 1 and 12'}), 400
        
        # Check access
        # if not can_access_employee(current_employee, employee_id):
        #     return jsonify({'error': 'Access denied'}), 403
        
        # Validate all 17 criteria are provided
        criteria_names = {c['name'] for c in CRITERIA_LIST}
        provided_names = set(criteria_scores.keys())
        if criteria_names != provided_names:
            missing = criteria_names - provided_names
            log_route_error('CREATE_OR_UPDATE', 'PerformanceEvaluation', error_message=f'Missing criteria: {", ".join(missing)}', error_code='MISSING_CRITERIA')
            return jsonify({
                'error': f'Missing criteria: {", ".join(missing)}',
                'required': list(criteria_names)
            }), 400
        
        # Validate scores are 1-5 or None
        for crit_name, score in criteria_scores.items():
            if score is not None and (not isinstance(score, int) or not (1 <= score <= 5)):
                log_route_error('CREATE_OR_UPDATE', 'PerformanceEvaluation', error_message=f'Invalid score for {crit_name}: must be 1-5 or null', error_code='INVALID_SCORE')
                return jsonify({'error': f'Invalid score for {crit_name}: must be 1-5 or null'}), 400
        
        # Calculate section averages
        role_score = calculate_section_average(criteria_scores, 'Role Effectiveness')
        values_score = calculate_section_average(criteria_scores, 'Core Values & Work Ethic')
        dna_score = calculate_section_average(criteria_scores, 'SquareShift DNA')
        leadership_score = calculate_section_average(criteria_scores, 'Growth & Leadership')
        
        # Calculate overall score
        overall_score = calculate_overall_score(role_score, values_score, dna_score, leadership_score)
        
        # Determine talent segment
        talent_segment = determine_talent_segment(overall_score)
        
        # Find existing evaluation or create new
        evaluation = PerformanceEvaluation.query.filter_by(
            employee_id=employee_id,
            period_month=period_month,
            period_year=period_year
        ).first()
        
        old_values = None
        if evaluation:
            old_values = evaluation.to_dict()
            # Update existing
            evaluation.evaluator_id = current_employee.id
            evaluation.talent_segment = talent_segment
            evaluation.role_effectiveness_score = Decimal(str(role_score)) if role_score else None
            evaluation.values_score = Decimal(str(values_score)) if values_score else None
            evaluation.dna_score = Decimal(str(dna_score)) if dna_score else None
            evaluation.leadership_score = Decimal(str(leadership_score)) if leadership_score else None
            evaluation.updated_at = datetime.utcnow()
            
            # Delete old criteria
            EvaluationCriteria.query.filter_by(evaluation_id=evaluation.evaluation_id).delete()
        else:
            # Create new
            evaluation = PerformanceEvaluation(
                employee_id=employee_id,
                evaluator_id=current_employee.id,
                period_month=period_month,
                period_year=period_year,
                talent_segment=talent_segment,
                role_effectiveness_score=Decimal(str(role_score)) if role_score else None,
                values_score=Decimal(str(values_score)) if values_score else None,
                dna_score=Decimal(str(dna_score)) if dna_score else None,
                leadership_score=Decimal(str(leadership_score)) if leadership_score else None
            )
            db.session.add(evaluation)
        
        db.session.flush()  # Get evaluation_id
        
        # Create criteria records
        for crit_name, score in criteria_scores.items():
            crit_info = next(c for c in CRITERIA_LIST if c['name'] == crit_name)
            criterion = EvaluationCriteria(
                evaluation_id=evaluation.evaluation_id,
                category=crit_info['category'],
                criterion_name=crit_name,
                score=score
            )
            db.session.add(criterion)
        
        db.session.commit()
        
        # Log audit action
        try:
            user_info = get_current_user()
            log_audit_action(
                action_page='Performance Evaluator',
                action_performed='CREATE' if not old_values else 'EDIT',
                entity_id=evaluation.evaluation_id,
                entity_name=f'Evaluation for Employee {employee_id} - {period_month}/{period_year}',
                old_values=old_values,
                new_values=evaluation.to_dict(),
                user_name=current_employee.first_name + ' ' + current_employee.last_name,
                user_email=current_employee.email
            )
        except Exception as audit_error:
            logger.error(f'Error logging audit action: {str(audit_error)}')
        
        # Fetch complete evaluation with criteria
        criteria = EvaluationCriteria.query.filter_by(evaluation_id=evaluation.evaluation_id).all()
        result = evaluation.to_dict()
        result['criteria'] = [c.to_dict() for c in criteria]
        
        log_route_success('CREATE_OR_UPDATE', 'PerformanceEvaluation', entity_id=evaluation.evaluation_id, employee_id=employee_id, is_update=old_values is not None)
        return jsonify(result), 201 if not old_values else 200
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE_OR_UPDATE', 'PerformanceEvaluation', error_message=str(e), error_code='SAVE_ERROR', exception=e)
        return jsonify({'error': 'Error saving evaluation', 'details': str(e)}), 500


@performance_evaluator_bp.route('/<int:evaluation_id>', methods=['DELETE'])
@jwt_required()
@require_permission('culture-performance-delete')
def delete_evaluation(evaluation_id):
    """Delete a performance evaluation"""
    try:
        log_route_entry('DELETE', 'PerformanceEvaluation', entity_id=evaluation_id)
        current_employee = get_current_user_employee()
        if not current_employee:
            log_route_error('DELETE', 'PerformanceEvaluation', error_message='Employee record not found', error_code='EMPLOYEE_NOT_FOUND')
            return jsonify({'error': 'Employee record not found'}), 404
        
        evaluation = PerformanceEvaluation.query.get(evaluation_id)
        if not evaluation:
            log_route_error('DELETE', 'PerformanceEvaluation', error_message='Evaluation not found', error_code='EVALUATION_NOT_FOUND', entity_id=evaluation_id)
            return jsonify({'error': 'Evaluation not found'}), 404
        
        # Check access
        # if not can_access_employee(current_employee, evaluation.employee_id):
        #     return jsonify({'error': 'Access denied'}), 403
        
        # Store old values for audit
        old_values = evaluation.to_dict()
        employee_name = f'{evaluation.employee.first_name} {evaluation.employee.last_name}'
        
        # Delete related criteria first
        EvaluationCriteria.query.filter_by(evaluation_id=evaluation_id).delete()
        
        # Delete the evaluation
        db.session.delete(evaluation)
        db.session.commit()
        
        # Log audit action
        try:
            user_info = get_current_user()
            log_audit_action(
                action_page='Performance Evaluator',
                action_performed='DELETE',
                entity_id=evaluation_id,
                entity_name=f'Evaluation for {employee_name} - {old_values.get("period_month")}/{old_values.get("period_year")}',
                old_values=old_values,
                new_values=None,
                user_name=current_employee.first_name + ' ' + current_employee.last_name,
                user_email=current_employee.email
            )
        except Exception as audit_error:
            logger.error(f'Error logging audit action: {str(audit_error)}')
        
        log_route_success('DELETE', 'PerformanceEvaluation', entity_id=evaluation_id, employee_name=employee_name)
        return jsonify({
            'message': 'Evaluation deleted successfully',
            'deleted_evaluation_id': evaluation_id
        }), 200
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'PerformanceEvaluation', error_message=str(e), error_code='DELETE_ERROR', entity_id=evaluation_id, exception=e)
        return jsonify({'error': 'Error deleting evaluation', 'details': str(e)}), 500


@performance_evaluator_bp.route('/analytics', methods=['GET'])
@jwt_required()
def get_analytics():
    """Get team analytics with filtering"""
    try:
        log_route_entry('GET', 'PerformanceAnalytics', **{k: v for k, v in request.args.items()})
        # Get current user's employee record
        claims = get_jwt()
        user_email = claims.get('email') if claims else get_jwt_identity()
        
        if not user_email:
            return jsonify({'error': 'User not authenticated'}), 401
        
        current_employee = get_current_user_employee()
        if not current_employee:
            return jsonify({'error': 'Employee record not found'}), 404
        
        # Get filters
        name_filter = request.args.get('name', '').strip()
        department_filter = request.args.get('department', '').strip()
        talent_segment_filter = request.args.get('talent_segment', '').strip()
        period_month = request.args.get('period_month', type=int)
        period_year = request.args.get('period_year', type=int)
        
        # Check if user has view-all permission
        user_permissions = get_user_permissions_from_role(user_email)
        has_view_all = 'culture-performance-view-all' in user_permissions
        
        # Get accessible employee IDs
        if has_view_all:
            # If user has view-all permission, get all active employees
            all_employees = Employee.query.filter(
                Employee.employee_status != 'Inactive'
            ).all()
            accessible_ids = [emp.id for emp in all_employees]
            logger.info(f'User {user_email} has culture-performance-view-all permission - accessing all {len(accessible_ids)} active employees')
        else:
            # Otherwise, use hierarchy-based access
            accessible_ids = get_accessible_employee_ids(current_employee)
            logger.info(f'User {user_email} accessing {len(accessible_ids)} employees from hierarchy and project teams')
        
        if not accessible_ids:
            return jsonify({
                'statistics': {
                    'total_employees': 0,
                    'evaluated': 0,
                    'stars': 0,
                    'high_potential': 0,
                    'completion_percentage': 0
                },
                'evaluations': []
            })
        
        # Build query based on whether period filter is provided
        if period_month and period_year:
            # Filter by specific period
            query = db.session.query(PerformanceEvaluation).join(
                Employee, PerformanceEvaluation.employee_id == Employee.id
            ).filter(
                PerformanceEvaluation.employee_id.in_(accessible_ids),
                PerformanceEvaluation.period_month == period_month,
                PerformanceEvaluation.period_year == period_year
            )
        else:
            # Get latest evaluation for each employee (default behavior)
            subquery = db.session.query(
                PerformanceEvaluation.employee_id,
                func.max(PerformanceEvaluation.evaluation_id).label('latest_eval_id')
            ).group_by(PerformanceEvaluation.employee_id).subquery()
            
            query = db.session.query(PerformanceEvaluation).join(
                subquery,
                and_(
                    PerformanceEvaluation.employee_id == subquery.c.employee_id,
                    PerformanceEvaluation.evaluation_id == subquery.c.latest_eval_id
                )
            ).join(Employee, PerformanceEvaluation.employee_id == Employee.id).filter(
                PerformanceEvaluation.employee_id.in_(accessible_ids)
            )
        
        # Apply filters
        if name_filter:
            query = query.filter(
                or_(
                    Employee.first_name.ilike(f'%{name_filter}%'),
                    Employee.last_name.ilike(f'%{name_filter}%')
                )
            )
        
        if department_filter:
            # Join with departments table to filter by department name
            from backend_v2.database.models import Department
            query = query.join(Department, Employee.department_id == Department.department_id).filter(
                Department.department_name == department_filter
            )
        
        if talent_segment_filter:
            query = query.filter(PerformanceEvaluation.talent_segment == talent_segment_filter)
        
        evaluations = query.all()
        
        # Calculate statistics
        total_employees = len(accessible_ids)
        evaluated_count = len(evaluations)
        stars_count = sum(1 for e in evaluations if e.talent_segment == 'Star')
        high_potential_count = sum(1 for e in evaluations if e.talent_segment == 'High Potential')
        completion_percentage = (evaluated_count / total_employees * 100) if total_employees > 0 else 0
        
        # Build response
        evaluations_data = []
        for eval in evaluations:
            emp = eval.employee
            eval_dict = eval.to_dict()
            eval_dict['employee_name'] = f'{emp.first_name} {emp.last_name}'
            eval_dict['employee_role'] = (emp.designation_rel.designation_name if emp.designation_rel else None) or emp.zoho_role or 'N/A'
            eval_dict['employee_department'] = (emp.department_rel.department_name if emp.department_rel else None) or 'N/A'
            evaluations_data.append(eval_dict)
        
        return jsonify({
            'statistics': {
                'total_employees': total_employees,
                'evaluated': evaluated_count,
                'stars': stars_count,
                'high_potential': high_potential_count,
            'completion_percentage': round(completion_percentage, 1)
        },
        'evaluations': evaluations_data
        })
        log_route_success('GET', 'PerformanceAnalytics', total_employees=total_employees, evaluated_count=evaluated_count)
        return jsonify({
            'statistics': {
                'total_employees': total_employees,
                'evaluated': evaluated_count,
                'stars': stars_count,
                'high_potential': high_potential_count,
                'completion_percentage': round(completion_percentage, 1)
            },
            'evaluations': evaluations_data
        })
    except Exception as e:
        log_route_error('GET', 'PerformanceAnalytics', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({'error': 'Error fetching analytics', 'details': str(e)}), 500


@performance_evaluator_bp.route('/export', methods=['GET'])
@jwt_required()
@require_permission('culture-performance-export')
def export_evaluations():
    """Export evaluations to CSV"""
    try:
        log_route_entry('EXPORT', 'PerformanceEvaluation', **{k: v for k, v in request.args.items()})
        # Get current user's employee record
        claims = get_jwt()
        user_email = claims.get('email') if claims else get_jwt_identity()
        
        if not user_email:
            return jsonify({'error': 'User not authenticated'}), 401
        
        current_employee = get_current_user_employee()
        if not current_employee:
            return jsonify({'error': 'Employee record not found'}), 404
        
        # Get filters (same as analytics)
        name_filter = request.args.get('name', '').strip()
        department_filter = request.args.get('department', '').strip()
        talent_segment_filter = request.args.get('talent_segment', '').strip()
        period_month = request.args.get('period_month', type=int)
        period_year = request.args.get('period_year', type=int)
        
        # Check if user has view-all permission
        user_permissions = get_user_permissions_from_role(user_email)
        has_view_all = 'culture-performance-view-all' in user_permissions
        
        # Get accessible employee IDs
        if has_view_all:
            # If user has view-all permission, get all active employees
            all_employees = Employee.query.filter(
                Employee.employee_status != 'Inactive'
            ).all()
            accessible_ids = [emp.id for emp in all_employees]
            logger.info(f'User {user_email} has culture-performance-view-all permission - exporting all {len(accessible_ids)} active employees')
        else:
            # Otherwise, use hierarchy-based access
            accessible_ids = get_accessible_employee_ids(current_employee)
            logger.info(f'User {user_email} exporting {len(accessible_ids)} employees from hierarchy and project teams')
        
        # Build query similar to analytics
        query = db.session.query(PerformanceEvaluation).join(
            Employee, PerformanceEvaluation.employee_id == Employee.id
        ).filter(PerformanceEvaluation.employee_id.in_(accessible_ids))
        
        # Apply period filter if provided
        if period_month and period_year:
            query = query.filter(
                PerformanceEvaluation.period_month == period_month,
                PerformanceEvaluation.period_year == period_year
            )
        
        if name_filter:
            query = query.filter(
                or_(
                    Employee.first_name.ilike(f'%{name_filter}%'),
                    Employee.last_name.ilike(f'%{name_filter}%')
                )
            )
        
        if department_filter:
            # Join with departments table to filter by department name
            from backend_v2.database.models import Department
            query = query.join(Department, Employee.department_id == Department.department_id).filter(
                Department.department_name == department_filter
            )
        
        if talent_segment_filter:
            query = query.filter(PerformanceEvaluation.talent_segment == talent_segment_filter)
        
        evaluations = query.all()
        
        # Create CSV
        output = io.StringIO()
        writer = csv.writer(output)
        
        # Header row
        header = [
            'Employee Name', 'Role', 'Department',
            'Period Month', 'Period Year',
            'Overall Score', 'Talent Segment',
            'Role Score', 'Values Score', 'DNA Score', 'Leadership Score'
        ]
        # Add all 17 criteria columns
        for crit in CRITERIA_LIST:
            header.append(crit['name'])
        header.append('Date Evaluated')
        
        writer.writerow(header)
        
        # Data rows
        for eval in evaluations:
            emp = eval.employee
            row = [
                f'{emp.first_name} {emp.last_name}',
                (emp.designation_rel.designation_name if emp.designation_rel else None) or emp.zoho_role or 'N/A',
                (emp.department_rel.department_name if emp.department_rel else None) or 'N/A',
                eval.period_month,
                eval.period_year,
                eval.to_dict().get('overall_score', ''),
                eval.talent_segment,
                float(eval.role_effectiveness_score) if eval.role_effectiveness_score else '',
                float(eval.values_score) if eval.values_score else '',
                float(eval.dna_score) if eval.dna_score else '',
                float(eval.leadership_score) if eval.leadership_score else ''
            ]
            
            # Get criteria scores
            criteria = EvaluationCriteria.query.filter_by(evaluation_id=eval.evaluation_id).all()
            criteria_dict = {c.criterion_name: c.score for c in criteria}
            
            # Add criteria scores in order
            for crit in CRITERIA_LIST:
                row.append(criteria_dict.get(crit['name'], ''))
            
            # Format date as MM/DD/YYYY for Excel compatibility
            # This format is widely recognized by Excel and prevents #### display
            # Excel will auto-detect this as a date format
            if eval.created_at:
                date_str = eval.created_at.strftime('%m/%d/%Y')
            else:
                date_str = ''
            row.append(date_str)
            
            writer.writerow(row)
        
        # Prepare response
        output.seek(0)
        filename = f'performance_evaluations_export_{datetime.now().strftime("%Y-%m-%d")}.csv'
        
        from flask import Response
        log_route_success('EXPORT', 'PerformanceEvaluation', evaluations_count=len(evaluations))
        return Response(
            output.getvalue(),
            mimetype='text/csv',
            headers={'Content-Disposition': f'attachment; filename={filename}'}
        )
    except Exception as e:
        log_route_error('EXPORT', 'PerformanceEvaluation', error_message=str(e), error_code='EXPORT_ERROR', exception=e)
        return jsonify({'error': 'Error exporting evaluations', 'details': str(e)}), 500

