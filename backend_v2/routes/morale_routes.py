"""
Morale Tracker routes
"""
from flask import Blueprint, request, jsonify, Response
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from flask import g
import logging
import csv
import io
from datetime import datetime
from sqlalchemy import and_, or_, func
from backend_v2.models.models import (
    db, MoraleEntry, PeerResponse, PeerResponseEmployee, 
    PeerQuestion, PeerCategory, Employee, Project, ProjectAllocation
)
from backend_v2.services.morale_service import (
    get_current_user_employee, can_access_employee, 
    get_accessible_employee_ids, get_direct_reports
)
from backend_v2.services.audit_service import log_audit_action
from backend_v2.services.auth_service import get_user_permissions_from_role
from backend_v2.middlewares.permission_middleware import require_permission, get_current_user
from backend_v2.utils.logger import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
morale_bp = Blueprint('morale_entries', __name__)
peer_questions_bp = Blueprint('peer_questions', __name__)


@morale_bp.route('/accessible-employees', methods=['GET'])
@jwt_required()
def get_accessible_employees():
    """Get list of employees user can record entries for - returns all active employees if user has culture-morale-read permission"""
    try:
        log_route_entry('GET', 'AccessibleEmployee', **{k: v for k, v in request.args.items()})
        # Get email from JWT claims
        claims = get_jwt()
        user_email = claims.get('email') if claims else None
        
        # Fallback to identity if email not in claims
        if not user_email:
            user_email = get_jwt_identity()
        
        if not user_email:
            logger.warning('No user email found in JWT token')
            return jsonify({'employees': [], 'message': 'User not authenticated'}), 200
        
        # Get current user's employee record
        current_employee = get_current_user_employee(user_email)
        if not current_employee:
            logger.warning(f'Employee record not found for email: {user_email}')
            return jsonify({
                'employees': [],
                'message': 'Your email does not match an employee record. Please contact your administrator.'
            }), 403
        
        if not current_employee.user_role:
            logger.warning(f'Employee {user_email} exists but has no user_role assigned')
            return jsonify({
                'employees': [],
                'message': 'Your account does not have a role assigned. Please contact your administrator.'
            }), 403
        
        # Check if user has culture-morale-read permission (required to access the page)
        # Note: get_user_permissions_from_role requires an employee record to exist
        user_permissions = get_user_permissions_from_role(user_email)
        logger.debug(f'User {user_email} has permissions: {user_permissions}')
        
        if 'culture-morale-read' not in user_permissions:
            logger.warning(f'User {user_email} (employee_id: {current_employee.id}, role_id: {current_employee.user_role}) does not have culture-morale-read permission. Available permissions: {user_permissions}')
            return jsonify({
                'employees': [],
                'message': 'You do not have permission to view employees. Please contact your administrator to request the culture-morale-read permission.'
            }), 403
        
        # Get accessible employee IDs (hierarchy + project teams only)
        accessible_employee_ids = get_accessible_employee_ids(current_employee)
        
        if not accessible_employee_ids:
            logger.warning(f'User {user_email} (employee_id: {current_employee.id}) has no accessible employees')
            return jsonify({
                'employees': [],
                'message': 'No employees found in your hierarchy or project teams. You can only view morale records for employees who report to you or are in your project teams.'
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
                    'department': (emp.department_rel.department_name if emp.department_rel else None) or 'N/A'
                }
                for emp in employees
            ]
        })
    except Exception as e:
        log_route_error('GET', 'AccessibleEmployee', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({'error': 'Error fetching accessible employees', 'details': str(e), 'employees': []}), 500


@morale_bp.route('/employee/<int:employee_id>/history', methods=['GET'])
@jwt_required()
def get_employee_history(employee_id):
    """Get 4-month morale entry history for an employee"""
    try:
        log_route_entry('GET', 'MoraleHistory', entity_id=employee_id, **{k: v for k, v in request.args.items()})
        # Get current user's employee record
        claims = get_jwt()
        user_email = claims.get('email') if claims else get_jwt_identity()
        
        if not user_email:
            return jsonify({'error': 'User not authenticated'}), 401
        
        current_employee = get_current_user_employee(user_email)
        if not current_employee:
            return jsonify({'error': 'Employee record not found'}), 404
        
        # Check access
        if not can_access_employee(current_employee, employee_id):
            return jsonify({'error': 'Access denied'}), 403
        
        # Get period from query params or use current
        period_month = request.args.get('period_month', type=int)
        period_year = request.args.get('period_year', type=int)
        
        if not period_month or not period_year:
            now = datetime.now()
            period_month = now.month
            period_year = now.year
        
        # Get 4 months of data (selected period + 3 previous)
        history_data = []
        for i in range(4):
            # Calculate month and year
            month = period_month - i
            year = period_year
            while month <= 0:
                month += 12
                year -= 1
            
            # Get entry for this period
            entry = MoraleEntry.query.filter_by(
                employee_id=employee_id,
                period_month=month,
                period_year=year
            ).first()
            
            period_data = {
                'period_month': month,
                'period_year': year,
                'entry': entry.to_dict() if entry else None,
                'peer_response': None
            }
            
            if entry:
                # Get peer response if exists
                peer_response = PeerResponse.query.filter_by(entry_id=entry.entry_id).first()
                if peer_response:
                    period_data['peer_response'] = peer_response.to_dict()
            
            history_data.append(period_data)
        
        log_route_success('GET', 'MoraleHistory', entity_id=employee_id, history_count=len(history_data))
        return jsonify({
            'employee_id': employee_id,
            'selected_period': {'month': period_month, 'year': period_year},
            'history': history_data
        })
    except Exception as e:
        log_route_error('GET', 'MoraleHistory', error_message=str(e), error_code='FETCH_ERROR', entity_id=employee_id, exception=e)
        return jsonify({'error': 'Error fetching history', 'details': str(e)}), 500


@morale_bp.route('/<int:entry_id>', methods=['GET'])
@jwt_required()
def get_entry(entry_id):
    """Get single morale entry by ID"""
    try:
        log_route_entry('GET', 'MoraleEntry', entity_id=entry_id)
        # Get current user's employee record
        claims = get_jwt()
        user_email = claims.get('email') if claims else get_jwt_identity()
        
        if not user_email:
            return jsonify({'error': 'User not authenticated'}), 401
        
        current_employee = get_current_user_employee(user_email)
        if not current_employee:
            return jsonify({'error': 'Employee record not found'}), 404
        
        entry = MoraleEntry.query.get(entry_id)
        if not entry:
            return jsonify({'error': 'Entry not found'}), 404
        
        # Check access
        if not can_access_employee(current_employee, entry.employee_id):
            return jsonify({'error': 'Access denied'}), 403
        
        # Get peer response if exists
        peer_response = PeerResponse.query.filter_by(entry_id=entry_id).first()
        
        result = {
            'entry': entry.to_dict(),
            'peer_response': peer_response.to_dict() if peer_response else None
        }
        
        log_route_success('GET', 'MoraleEntry', entity_id=entry_id)
        return jsonify(result)
    except Exception as e:
        log_route_error('GET', 'MoraleEntry', error_message=str(e), error_code='FETCH_ERROR', entity_id=entry_id, exception=e)
        return jsonify({'error': 'Error fetching entry', 'details': str(e)}), 500


@morale_bp.route('', methods=['POST'])
@jwt_required()
@require_permission('culture-morale-create')
def create_or_update_entry():
    """Create or update morale entry"""
    try:
        log_route_entry('CREATE_OR_UPDATE', 'MoraleEntry', **request.get_json() if request.get_json() else {})
        # Get current user's employee record
        claims = get_jwt()
        user_email = claims.get('email') if claims else get_jwt_identity()
        
        if not user_email:
            return jsonify({'error': 'User not authenticated'}), 401
        
        current_employee = get_current_user_employee(user_email)
        if not current_employee:
            return jsonify({'error': 'Employee record not found'}), 404
        
        data = request.get_json()
        if not data:
            log_route_error('CREATE_OR_UPDATE', 'MoraleEntry', error_message='No data provided', error_code='NO_DATA')
            return jsonify({'error': 'No data provided'}), 400
        
        employee_id = data.get('employee_id')
        period_month = data.get('period_month')
        period_year = data.get('period_year')
        morale_score = data.get('morale_score')
        engagement_score = data.get('engagement_score')
        enps_score = data.get('enps_score')
        assessment_notes = data.get('assessment_notes')
        session_notes = data.get('session_notes')
        one_on_one_occurred = data.get('one_on_one_occurred', False)
        skip_level_occurred = data.get('skip_level_occurred', False)
        peer_responses = data.get('peer_responses', {})  # Dict with question_number as keys
        
        # Validation
        if not all([employee_id, period_month, period_year, morale_score, engagement_score, 
                   enps_score is not None, assessment_notes]):
            log_route_error('CREATE_OR_UPDATE', 'MoraleEntry', error_message='Missing required fields', error_code='MISSING_FIELDS')
            return jsonify({'error': 'Missing required fields'}), 400
        
        if not isinstance(period_month, int) or not (1 <= period_month <= 12):
            log_route_error('CREATE_OR_UPDATE', 'MoraleEntry', error_message='period_month must be between 1 and 12', error_code='INVALID_PERIOD_MONTH')
            return jsonify({'error': 'period_month must be between 1 and 12'}), 400
        
        if not isinstance(morale_score, int) or not (1 <= morale_score <= 5):
            log_route_error('CREATE_OR_UPDATE', 'MoraleEntry', error_message='morale_score must be between 1 and 5', error_code='INVALID_MORALE_SCORE')
            return jsonify({'error': 'morale_score must be between 1 and 5'}), 400
        
        if not isinstance(engagement_score, int) or not (1 <= engagement_score <= 5):
            log_route_error('CREATE_OR_UPDATE', 'MoraleEntry', error_message='engagement_score must be between 1 and 5', error_code='INVALID_ENGAGEMENT_SCORE')
            return jsonify({'error': 'engagement_score must be between 1 and 5'}), 400
        
        if not isinstance(enps_score, int) or not (0 <= enps_score <= 10):
            log_route_error('CREATE_OR_UPDATE', 'MoraleEntry', error_message='enps_score must be between 0 and 10', error_code='INVALID_ENPS_SCORE')
            return jsonify({'error': 'enps_score must be between 0 and 10'}), 400
        
        # Check access
        if not can_access_employee(current_employee, employee_id):
            return jsonify({'error': 'Access denied'}), 403
        
        # Validate peer_responses if provided
        if peer_responses:
            if not isinstance(peer_responses, dict):
                return jsonify({'error': 'peer_responses must be a dictionary'}), 400
            
            # Validate exactly 3 questions
            if len(peer_responses) != 3:
                log_route_error('CREATE_OR_UPDATE', 'MoraleEntry', error_message='peer_responses must contain exactly 3 questions', error_code='INVALID_PEER_RESPONSES')
                return jsonify({'error': 'peer_responses must contain exactly 3 questions'}), 400
            
            # Validate question numbers exist
            question_numbers = list(peer_responses.keys())
            existing_questions = PeerQuestion.query.filter(
                PeerQuestion.question_number.in_(question_numbers)
            ).all()
            existing_numbers = {q.question_number for q in existing_questions}
            
            if len(existing_numbers) != 3:
                invalid = set(question_numbers) - existing_numbers
                log_route_error('CREATE_OR_UPDATE', 'MoraleEntry', error_message=f'Invalid question numbers: {", ".join(invalid)}', error_code='INVALID_QUESTION_NUMBERS')
                return jsonify({'error': f'Invalid question numbers: {", ".join(invalid)}'}), 400
        
        # Find existing entry or create new
        entry = MoraleEntry.query.filter_by(
            employee_id=employee_id,
            period_month=period_month,
            period_year=period_year
        ).first()
        
        old_values = None
        if entry:
            old_values = entry.to_dict()
            # Update existing
            entry.evaluator_id = current_employee.id
            entry.morale_score = morale_score
            entry.engagement_score = engagement_score
            entry.enps_score = enps_score
            entry.assessment_notes = assessment_notes
            entry.session_notes = session_notes
            entry.one_on_one_occurred = one_on_one_occurred
            entry.skip_level_occurred = skip_level_occurred
            entry.updated_at = datetime.utcnow()
        else:
            # Create new
            entry = MoraleEntry(
                employee_id=employee_id,
                evaluator_id=current_employee.id,
                period_month=period_month,
                period_year=period_year,
                morale_score=morale_score,
                engagement_score=engagement_score,
                enps_score=enps_score,
                assessment_notes=assessment_notes,
                session_notes=session_notes,
                one_on_one_occurred=one_on_one_occurred,
                skip_level_occurred=skip_level_occurred
            )
            db.session.add(entry)
        
        db.session.flush()  # Get entry_id
        
        # Handle peer responses
        if peer_responses:
            # Check if peer response already exists
            existing_peer_response = PeerResponse.query.filter_by(entry_id=entry.entry_id).first()
            
            if existing_peer_response:
                # Update existing peer response
                existing_peer_response.enabled_questions = peer_responses
                existing_peer_response.updated_at = datetime.utcnow()
                peer_response = existing_peer_response
                
                # Delete existing employee mentions
                PeerResponseEmployee.query.filter_by(response_id=existing_peer_response.id).delete()
            else:
                # Create new peer response
                peer_response = PeerResponse(
                    entry_id=entry.entry_id,
                    enabled_questions=peer_responses
                )
                db.session.add(peer_response)
            
            db.session.flush()  # Get response_id
            
            # Create employee mentions
            for question_number, response_data in peer_responses.items():
                if not isinstance(response_data, dict):
                    continue
                
                employee_ids = response_data.get('employee_ids', [])
                if not isinstance(employee_ids, list):
                    continue
                
                # Get question_id for this question_number
                question = PeerQuestion.query.filter_by(question_number=question_number).first()
                if not question:
                    continue
                
                # Create employee mentions
                for emp_id in employee_ids:
                    # Check if mention already exists (shouldn't due to unique constraint, but be safe)
                    existing = PeerResponseEmployee.query.filter_by(
                        response_id=peer_response.id,
                        employee_id=emp_id,
                        question_id=question.question_id
                    ).first()
                    
                    if not existing:
                        mention = PeerResponseEmployee(
                            response_id=peer_response.id,
                            employee_id=emp_id,
                            question_id=question.question_id
                        )
                        db.session.add(mention)
        
        db.session.commit()
        
        # Log audit action
        try:
            user_info = get_current_user()
            log_audit_action(
                action_page='Morale Tracker',
                action_performed='CREATE' if not old_values else 'EDIT',
                entity_id=entry.entry_id,
                entity_name=f'Morale Entry for Employee {employee_id} - {period_month}/{period_year}',
                old_values=old_values,
                new_values=entry.to_dict(),
                user_name=current_employee.first_name + ' ' + current_employee.last_name,
                user_email=current_employee.email
            )
        except Exception as audit_error:
            logger.error(f'Error logging audit action: {str(audit_error)}')
        
        # Fetch complete entry with peer response
        peer_response = PeerResponse.query.filter_by(entry_id=entry.entry_id).first()
        result = {
            'entry': entry.to_dict(),
            'peer_response': peer_response.to_dict() if peer_response else None
        }
        
        log_route_success('CREATE_OR_UPDATE', 'MoraleEntry', entity_id=entry.entry_id, employee_id=employee_id, is_update=old_values is not None)
        return jsonify(result), 201 if not old_values else 200
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE_OR_UPDATE', 'MoraleEntry', error_message=str(e), error_code='SAVE_ERROR', exception=e)
        return jsonify({'error': 'Error saving entry', 'details': str(e)}), 500


@morale_bp.route('/<int:entry_id>', methods=['DELETE'])
@jwt_required()
@require_permission('culture-morale-delete')
def delete_entry(entry_id):
    """Delete a morale entry"""
    try:
        log_route_entry('DELETE', 'MoraleEntry', entity_id=entry_id)
        # Get current user's employee record
        claims = get_jwt()
        user_email = claims.get('email') if claims else get_jwt_identity()
        
        if not user_email:
            return jsonify({'error': 'User not authenticated'}), 401
        
        current_employee = get_current_user_employee(user_email)
        if not current_employee:
            return jsonify({'error': 'Employee record not found'}), 404
        
        entry = MoraleEntry.query.get(entry_id)
        if not entry:
            return jsonify({'error': 'Entry not found'}), 404
        
        # Check access
        if not can_access_employee(current_employee, entry.employee_id):
            return jsonify({'error': 'Access denied'}), 403
        
        # Store old values for audit
        old_values = entry.to_dict()
        employee_name = f'{entry.employee.first_name} {entry.employee.last_name}'
        
        # Delete related peer response and employee mentions
        peer_response = PeerResponse.query.filter_by(entry_id=entry_id).first()
        if peer_response:
            PeerResponseEmployee.query.filter_by(response_id=peer_response.id).delete()
            db.session.delete(peer_response)
        
        # Delete the entry
        db.session.delete(entry)
        db.session.commit()
        
        # Log audit action
        try:
            user_info = get_current_user()
            log_audit_action(
                action_page='Morale Tracker',
                action_performed='DELETE',
                entity_id=entry_id,
                entity_name=f'Morale Entry for {employee_name} - {old_values.get("period_month")}/{old_values.get("period_year")}',
                old_values=old_values,
                new_values=None,
                user_name=current_employee.first_name + ' ' + current_employee.last_name,
                user_email=current_employee.email
            )
        except Exception as audit_error:
            logger.error(f'Error logging audit action: {str(audit_error)}')
        
        log_route_success('DELETE', 'MoraleEntry', entity_id=entry_id, employee_name=employee_name)
        return jsonify({
            'message': 'Entry deleted successfully',
            'deleted_entry_id': entry_id
        }), 200
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'MoraleEntry', error_message=str(e), error_code='DELETE_ERROR', entity_id=entry_id, exception=e)
        return jsonify({'error': 'Error deleting entry', 'details': str(e)}), 500


@morale_bp.route('/analytics', methods=['GET'])
@jwt_required()
def get_analytics():
    """Get morale analytics with filtering"""
    try:
        log_route_entry('GET', 'MoraleAnalytics', **{k: v for k, v in request.args.items()})
        # Get current user's employee record
        claims = get_jwt()
        user_email = claims.get('email') if claims else get_jwt_identity()
        
        if not user_email:
            return jsonify({'error': 'User not authenticated'}), 401
        
        current_employee = get_current_user_employee(user_email)
        if not current_employee:
            return jsonify({'error': 'Employee record not found'}), 404
        
        # Get filters
        employee_id = request.args.get('employee_id', type=int)
        period_month = request.args.get('period_month', type=int)
        period_year = request.args.get('period_year', type=int)
        
        # Check if user has view-all permission
        user_permissions = get_user_permissions_from_role(user_email)
        has_view_all = 'culture-morale-view-all' in user_permissions
        
        # Get accessible employee IDs
        if has_view_all:
            # If user has view-all permission, get all active employees
            all_employees = Employee.query.filter(
                Employee.employee_status != 'Inactive'
            ).all()
            accessible_ids = [emp.id for emp in all_employees]
            logger.info(f'User {user_email} has culture-morale-view-all permission - accessing all {len(accessible_ids)} active employees')
        else:
            # Otherwise, use hierarchy + project team employees
            # Get hierarchy employee IDs (direct reports) - call get_direct_reports directly
            # to bypass super admin check in get_accessible_employee_ids
            hierarchy_ids = get_direct_reports(current_employee.id)
            
            # Get project team employee IDs (employees from projects where user is PM)
            project_team_ids = []
            try:
                projects = Project.query.filter_by(project_manager_id=current_employee.id).all()
                if projects:
                    project_ids = [project.id for project in projects]
                    allocations = ProjectAllocation.query.filter(
                        ProjectAllocation.project_id.in_(project_ids),
                        ProjectAllocation.status == 'Active'
                    ).all()
                    project_team_ids = list(set([allocation.employee_id for allocation in allocations if allocation.employee_id]))
            except Exception as e:
                logger.error(f'Error getting project team employees: {str(e)}', exc_info=True)
            
            # Combine hierarchy and project team employee IDs
            accessible_ids = list(set(hierarchy_ids + project_team_ids))
            logger.info(f'User {user_email} accessing {len(accessible_ids)} employees ({len(hierarchy_ids)} from hierarchy, {len(project_team_ids)} from project teams)')
        
        if not accessible_ids:
            return jsonify({
                'statistics': {
                    'total_employees': 0,
                    'entries_count': 0,
                    'avg_morale': 0,
                    'avg_engagement': 0,
                    'avg_enps': 0
                },
                'entries': []
            })
        
        # Build query
        query = db.session.query(MoraleEntry).join(
            Employee, MoraleEntry.employee_id == Employee.id
        ).filter(
            MoraleEntry.employee_id.in_(accessible_ids)
        )
        
        # Apply filters
        if employee_id:
            if employee_id not in accessible_ids:
                return jsonify({'error': 'Access denied'}), 403
            query = query.filter(MoraleEntry.employee_id == employee_id)
        
        if period_month and period_year:
            query = query.filter(
                MoraleEntry.period_month == period_month,
                MoraleEntry.period_year == period_year
            )
        
        entries = query.all()
        
        # Calculate statistics
        total_employees = len(accessible_ids)
        entries_count = len(entries)
        avg_morale = sum(e.morale_score for e in entries) / entries_count if entries_count > 0 else 0
        avg_engagement = sum(e.engagement_score for e in entries) / entries_count if entries_count > 0 else 0
        avg_enps = sum(e.enps_score for e in entries) / entries_count if entries_count > 0 else 0
        
        # Build response
        entries_data = []
        for entry in entries:
            emp = entry.employee
            entry_dict = entry.to_dict()
            entry_dict['employee_name'] = f'{emp.first_name} {emp.last_name}'
            entry_dict['employee_role'] = (emp.designation_rel.designation_name if emp.designation_rel else None) or emp.zoho_role or 'N/A'
            entry_dict['employee_department'] = (emp.department_rel.department_name if emp.department_rel else None) or 'N/A'
            entries_data.append(entry_dict)
        
        return jsonify({
            'statistics': {
                'total_employees': total_employees,
                'entries_count': entries_count,
                'avg_morale': round(avg_morale, 2),
                'avg_engagement': round(avg_engagement, 2),
            'avg_enps': round(avg_enps, 2)
        },
        'entries': entries_data
        })
        log_route_success('GET', 'MoraleAnalytics', total_employees=total_employees, entries_count=entries_count)
        return jsonify({
            'statistics': {
                'total_employees': total_employees,
                'entries_count': entries_count,
                'avg_morale': round(avg_morale, 2),
                'avg_engagement': round(avg_engagement, 2),
                'avg_enps': round(avg_enps, 2)
            },
            'entries': entries_data
        })
    except Exception as e:
        log_route_error('GET', 'MoraleAnalytics', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({'error': 'Error fetching analytics', 'details': str(e)}), 500


@morale_bp.route('/export', methods=['GET'])
@jwt_required()
@require_permission('culture-morale-export')
def export_entries():
    """Export morale entries to CSV"""
    try:
        # Get current user's employee record
        claims = get_jwt()
        user_email = claims.get('email') if claims else get_jwt_identity()
        
        if not user_email:
            return jsonify({'error': 'User not authenticated'}), 401
        
        current_employee = get_current_user_employee(user_email)
        if not current_employee:
            return jsonify({'error': 'Employee record not found'}), 404
        
        # Get filters (same as analytics)
        employee_id = request.args.get('employee_id', type=int)
        period_month = request.args.get('period_month', type=int)
        period_year = request.args.get('period_year', type=int)
        
        # Check if user has view-all permission
        user_permissions = get_user_permissions_from_role(user_email)
        has_view_all = 'culture-morale-view-all' in user_permissions
        
        # Get accessible employee IDs
        if has_view_all:
            # If user has view-all permission, get all active employees
            all_employees = Employee.query.filter(
                Employee.employee_status != 'Inactive'
            ).all()
            accessible_ids = [emp.id for emp in all_employees]
            logger.info(f'User {user_email} has culture-morale-view-all permission - exporting all {len(accessible_ids)} active employees')
        else:
            # Otherwise, use hierarchy + project team employees
            # Get hierarchy employee IDs (direct reports) - call get_direct_reports directly
            # to bypass super admin check in get_accessible_employee_ids
            hierarchy_ids = get_direct_reports(current_employee.id)
            
            # Get project team employee IDs (employees from projects where user is PM)
            project_team_ids = []
            try:
                projects = Project.query.filter_by(project_manager_id=current_employee.id).all()
                if projects:
                    project_ids = [project.id for project in projects]
                    allocations = ProjectAllocation.query.filter(
                        ProjectAllocation.project_id.in_(project_ids),
                        ProjectAllocation.status == 'Active'
                    ).all()
                    project_team_ids = list(set([allocation.employee_id for allocation in allocations if allocation.employee_id]))
            except Exception as e:
                logger.error(f'Error getting project team employees: {str(e)}', exc_info=True)
            
            # Combine hierarchy and project team employee IDs
            accessible_ids = list(set(hierarchy_ids + project_team_ids))
            logger.info(f'User {user_email} exporting {len(accessible_ids)} employees ({len(hierarchy_ids)} from hierarchy, {len(project_team_ids)} from project teams)')
        
        # Build query similar to analytics
        query = db.session.query(MoraleEntry).join(
            Employee, MoraleEntry.employee_id == Employee.id
        ).filter(MoraleEntry.employee_id.in_(accessible_ids))
        
        # Apply filters
        if employee_id:
            if employee_id not in accessible_ids:
                return jsonify({'error': 'Access denied'}), 403
            query = query.filter(MoraleEntry.employee_id == employee_id)
        
        if period_month and period_year:
            query = query.filter(
                MoraleEntry.period_month == period_month,
                MoraleEntry.period_year == period_year
            )
        
        entries = query.all()
        
        # Create CSV
        output = io.StringIO()
        writer = csv.writer(output)
        
        # Header row
        header = [
            'Employee Name', 'Role', 'Department',
            'Period Month', 'Period Year',
            'Morale Score', 'Engagement Score', 'ENPS Score',
            'Assessment Notes', 'Session Notes',
            'One-on-One Occurred', 'Skip Level Occurred',
            'Created At', 'Updated At'
        ]
        writer.writerow(header)
        
        # Data rows
        for entry in entries:
            emp = entry.employee
            row = [
                f'{emp.first_name} {emp.last_name}',
                (emp.designation_rel.designation_name if emp.designation_rel else None) or emp.zoho_role or 'N/A',
                (emp.department_rel.department_name if emp.department_rel else None) or 'N/A',
                entry.period_month,
                entry.period_year,
                entry.morale_score,
                entry.engagement_score,
                entry.enps_score,
                entry.assessment_notes,
                entry.session_notes or '',
                'Yes' if entry.one_on_one_occurred else 'No',
                'Yes' if entry.skip_level_occurred else 'No',
                entry.created_at.strftime('%m/%d/%Y') if entry.created_at else '',
                entry.updated_at.strftime('%m/%d/%Y') if entry.updated_at else ''
            ]
            writer.writerow(row)
        
        # Prepare response
        output.seek(0)
        filename = f'morale_entries_export_{datetime.now().strftime("%Y-%m-%d")}.csv'
        
        log_route_success('EXPORT', 'MoraleEntry', entries_count=len(entries))
        return Response(
            output.getvalue(),
            mimetype='text/csv',
            headers={'Content-Disposition': f'attachment; filename={filename}'}
        )
    except Exception as e:
        log_route_error('EXPORT', 'MoraleEntry', error_message=str(e), error_code='EXPORT_ERROR', exception=e)
        return jsonify({'error': 'Error exporting entries', 'details': str(e)}), 500


@peer_questions_bp.route('/peer-questions', methods=['GET'])
@jwt_required()
def get_peer_questions():
    """Get all peer questions with categories"""
    try:
        # Get all categories
        categories = PeerCategory.query.order_by(PeerCategory.category_id).all()
        
        # Get all active questions
        questions = PeerQuestion.query.filter_by(is_active=True).order_by(
            PeerQuestion.question_number
        ).all()
        
        return jsonify({
            'categories': [c.to_dict() for c in categories],
            'questions': [q.to_dict() for q in questions]
        })
    except Exception as e:
        logger.error(f'Error fetching peer questions: {str(e)}', exc_info=True)
        return jsonify({'error': 'Error fetching peer questions', 'details': str(e)}), 500

