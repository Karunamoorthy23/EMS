"""
Customer management routes - OPTIMIZED VERSION

PERFORMANCE IMPROVEMENTS:
1. Single query with JOIN for project counts (eliminates N+1)
2. Eager loading for account_manager relationship
3. Guard clauses for cleaner control flow
4. Batch validation for manager lookups
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from sqlalchemy import func
from sqlalchemy.orm import joinedload
from datetime import datetime

from backend_v2.database.models import db, Customer, Project, Employee
from backend_v2.utils.audit_utils import log_audit_action
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
customer_bp = Blueprint('customers_v2', __name__)


def _find_employee_by_name(name: str) -> Employee:
    """
    Find employee by name using multiple strategies.
    
    OPTIMIZATION: Uses early return pattern (guard clauses) to avoid
    unnecessary database queries once a match is found.
    """
    if not name:
        return None
    
    name = name.strip()
    
    # Strategy 1: Exact first_name match (most common case)
    if employee := Employee.query.filter_by(first_name=name).first():
        return employee
    
    # Strategy 2: Case-insensitive first_name
    if employee := Employee.query.filter(
        func.lower(Employee.first_name) == func.lower(name)
    ).first():
        return employee
    
    # Strategy 3: Employee ID match
    if employee := Employee.query.filter_by(employee_id=name).first():
        return employee
    
    # Strategy 4: Full name match (first + last)
    name_parts = name.split()
    if len(name_parts) >= 2:
        first_name, last_name = name_parts[0], ' '.join(name_parts[1:])
        
        if employee := Employee.query.filter_by(
            first_name=first_name, last_name=last_name
        ).first():
            return employee
        
        # Case-insensitive full name
        if employee := Employee.query.filter(
            func.lower(Employee.first_name) == func.lower(first_name),
            func.lower(Employee.last_name) == func.lower(last_name)
        ).first():
            return employee
    
    # Strategy 5: Concatenated name match
    if employee := Employee.query.filter(
        func.lower(Employee.first_name + ' ' + Employee.last_name) == func.lower(name)
    ).first():
        return employee
    
    return None


def format_customer_response(customer):
    """Format customer response excluding created_at and updated_at fields"""
    # Get account manager name from relationship if account_manager_id exists
    account_manager_name = None
    if customer.account_manager_id and customer.account_manager:
        account_manager_name = customer.account_manager.first_name
    
    return {
        'id': customer.id,
        'name': customer.name,
        'customer_location': customer.customer_location,
        'domain_account': customer.domain_account,
        'account_manager_name': account_manager_name,
        'account_manager_id': customer.account_manager_id,
        'account_status': customer.account_status,
        'expiry_date': customer.expiry_date.isoformat() if customer.expiry_date else None,
        'description': customer.description
    }


@customer_bp.route('', methods=['GET'])
@jwt_required()
def get_customers():
    """
    Get all customers with project counts.
    
    OPTIMIZATION: Uses single query with subquery JOIN to get project counts,
    eliminating N+1 query problem. Previously: 1 + N queries, now: 1 query.
    """
    try:
        log_route_entry('GET', 'Customer')
        
        # Subquery to count projects per customer
        project_counts = db.session.query(
            Project.customer_id,
            func.count(Project.id).label('project_count')
        ).group_by(Project.customer_id).subquery()
        
        # Main query with LEFT JOIN for counts and eager load account_manager
        results = db.session.query(
            Customer,
            func.coalesce(project_counts.c.project_count, 0).label('project_count')
        ).outerjoin(
            project_counts,
            Customer.id == project_counts.c.customer_id
        ).options(
            joinedload(Customer.account_manager)
        ).all()
        
        # Build response - uses list comprehension for speed
        customers_data = [
            {**format_customer_response(customer), 'project_count': count}
            for customer, count in results
        ]
        
        log_route_success('GET', 'Customer', total_count=len(customers_data))
        return jsonify({
            'customers': customers_data,
            'total': len(customers_data)
        })
        
    except Exception as e:
        log_route_error('GET', 'Customer', error_message=str(e), exception=e)
        return jsonify({
            'error': 'Error fetching customers',
            'code': 'FETCH_ERROR'
        }), 500


@customer_bp.route('/<int:customer_id>', methods=['GET'])
@jwt_required()
def get_customer(customer_id: int):
    """
    Get single customer with projects.
    
    OPTIMIZATION: Eager loads account_manager and uses single query for projects.
    """
    try:
        log_route_entry('GET', 'Customer', entity_id=customer_id)
        
        customer = Customer.query.options(
            joinedload(Customer.account_manager)
        ).get_or_404(customer_id)
        
        # Get projects in single query
        projects = Project.query.filter_by(customer_id=customer_id).all()
        
        customer_dict = customer.to_dict()
        customer_dict['projects'] = [p.to_dict() for p in projects]
        customer_dict['project_count'] = len(projects)
        
        log_route_success('GET', 'Customer', entity_id=customer_id, project_count=len(projects))
        return jsonify({'customer': customer_dict})
        
    except Exception as e:
        log_route_error('GET', 'Customer', error_message=str(e), exception=e, entity_id=customer_id)
        return jsonify({
            'error': 'Error fetching customer',
            'code': 'FETCH_ERROR'
        }), 500


@customer_bp.route('', methods=['POST'])
@jwt_required()
def create_customer():
    """
    Create a new customer.
    
    OPTIMIZATION: Uses guard clauses for validation, reducing nesting.
    """
    try:
        log_route_entry('POST', 'Customer', **request.get_json() if request.get_json() else {})
        
        data = request.get_json()
        
        # Guard clause: No data
        if not data:
            log_route_error('POST', 'Customer', error_message='No data provided', error_code='NO_DATA')
            return jsonify({'error': 'No data provided', 'code': 'NO_DATA'}), 400
        
        # Guard clause: Required fields
        required_fields = ['name', 'customer_location', 'domain_account', 'expiry_date']
        for field in required_fields:
            if not data.get(field):
                log_route_error('POST', 'Customer', error_message=f'{field} is required', error_code='MISSING_REQUIRED_FIELD')
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_REQUIRED_FIELD'
                }), 400
        
        # Guard clause: Account manager required
        if not data.get('account_manager_name') and not data.get('account_manager_id'):
            log_route_error('POST', 'Customer', error_message='account_manager_name or account_manager_id is required', error_code='MISSING_REQUIRED_FIELD')
            return jsonify({
                'error': 'account_manager_name or account_manager_id is required',
                'code': 'MISSING_REQUIRED_FIELD'
            }), 400
        
        # Resolve account manager
        account_manager_id = data.get('account_manager_id')
        if data.get('account_manager_name') and not account_manager_id:
            manager = _find_employee_by_name(data['account_manager_name'])
            if not manager:
                log_route_warning('POST', 'Customer', warning_message=f'Account manager "{data["account_manager_name"]}" not found', error_code='MANAGER_NOT_FOUND')
                return jsonify({
                    'error': f'Account manager "{data["account_manager_name"]}" not found',
                    'code': 'MANAGER_NOT_FOUND'
                }), 400
            account_manager_id = manager.id
        elif account_manager_id:
            # Validate manager exists
            try:
                account_manager_id = int(account_manager_id)
                if not Employee.query.get(account_manager_id):
                    log_route_warning('POST', 'Customer', warning_message=f'Invalid account_manager_id: {account_manager_id}', error_code='INVALID_MANAGER_ID')
                    return jsonify({
                        'error': f'Invalid account_manager_id: {account_manager_id}',
                        'code': 'INVALID_MANAGER_ID'
                    }), 400
            except (ValueError, TypeError):
                log_route_error('POST', 'Customer', error_message='Invalid account_manager_id. Must be a valid integer', error_code='INVALID_MANAGER_ID')
                return jsonify({
                    'error': 'Invalid account_manager_id. Must be a valid integer',
                    'code': 'INVALID_MANAGER_ID'
                }), 400
        
        # Check for duplicate
        existing = Customer.query.filter_by(
            name=data['name'],
            customer_location=data['customer_location'],
            domain_account=data['domain_account'],
            account_manager_id=account_manager_id
        ).first()
        
        if existing:
            log_route_warning('POST', 'Customer', warning_message='Customer with these details already exists', error_code='CUSTOMER_EXISTS')
            return jsonify({
                'error': 'Customer with these details already exists',
                'code': 'CUSTOMER_EXISTS'
            }), 400
        
        # Create customer
        customer = Customer(
            name=data['name'],
            customer_location=data['customer_location'],
            domain_account=data['domain_account'],
            account_manager_id=account_manager_id,
            account_status=data.get('account_status', 'Planning'),
            expiry_date=datetime.strptime(data['expiry_date'], '%Y-%m-%d').date() if data['expiry_date'] else None,
            description=data.get('description')
        )
        
        db.session.add(customer)
        db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', get_jwt_identity())
        user_email = jwt_payload.get('email', get_jwt_identity())
        
        try:
            log_audit_action(
                action_page="Customer",
                action_performed="CREATE",
                entity_id=customer.id,
                entity_name=customer.name,
                new_values=customer.to_dict(),
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        log_route_success('POST', 'Customer', entity_id=customer.id, customer_name=customer.name)
        return jsonify({
            'message': 'Customer created successfully',
            'customer': customer.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('POST', 'Customer', error_message=str(e), exception=e)
        return jsonify({
            'error': 'Error creating customer',
            'code': 'CREATE_ERROR'
        }), 500


@customer_bp.route('/<int:customer_id>', methods=['PUT'])
@jwt_required()
def update_customer(customer_id: int):
    """
    Update a customer.
    
    OPTIMIZATION: Uses guard clauses and early validation.
    """
    try:
        log_route_entry('PUT', 'Customer', entity_id=customer_id, **request.get_json() if request.get_json() else {})
        
        customer = Customer.query.get_or_404(customer_id)
        data = request.get_json()
        
        if not data:
            log_route_error('PUT', 'Customer', error_message='No data provided', error_code='NO_DATA', entity_id=customer_id)
            return jsonify({'error': 'No data provided', 'code': 'NO_DATA'}), 400
        
        # Capture old values for audit
        old_values = {k: getattr(customer, k) for k in data.keys() if hasattr(customer, k)}
        
        # Validate status change to 'Completed'
        if data.get('account_status') == 'Completed':
            incomplete_projects = Project.query.filter(
                Project.customer_id == customer_id,
                Project.status != 'Completed'
            ).count()
            
            if incomplete_projects > 0:
                log_route_warning('PUT', 'Customer', warning_message=f'Cannot set status to Completed. {incomplete_projects} project(s) not completed.', error_code='INCOMPLETE_CHILD_PROJECTS', entity_id=customer_id)
                return jsonify({
                    'error': f'Cannot set status to Completed. {incomplete_projects} project(s) not completed.',
                    'code': 'INCOMPLETE_CHILD_PROJECTS'
                }), 400
        
        # Handle account manager update
        if 'account_manager_name' in data and data.get('account_manager_name') and not data.get('account_manager_id'):
            manager = _find_employee_by_name(data['account_manager_name'])
            if not manager:
                log_route_warning('PUT', 'Customer', warning_message=f'Account manager "{data["account_manager_name"]}" not found', error_code='MANAGER_NOT_FOUND', entity_id=customer_id)
                return jsonify({
                    'error': f'Account manager "{data["account_manager_name"]}" not found',
                    'code': 'MANAGER_NOT_FOUND'
                }), 400
            data['account_manager_id'] = manager.id
        elif 'account_manager_id' in data and data['account_manager_id']:
            try:
                data['account_manager_id'] = int(data['account_manager_id'])
                if not Employee.query.get(data['account_manager_id']):
                    log_route_warning('PUT', 'Customer', warning_message='Invalid account_manager_id', error_code='INVALID_MANAGER_ID', entity_id=customer_id)
                    return jsonify({
                        'error': f'Invalid account_manager_id',
                        'code': 'INVALID_MANAGER_ID'
                    }), 400
            except (ValueError, TypeError):
                log_route_error('PUT', 'Customer', error_message='Invalid account_manager_id', error_code='INVALID_MANAGER_ID', entity_id=customer_id)
                return jsonify({
                    'error': 'Invalid account_manager_id',
                    'code': 'INVALID_MANAGER_ID'
                }), 400
        
        # Update fields
        updatable_fields = ['name', 'customer_location', 'domain_account', 
                          'account_manager_id', 'account_status', 'description']
        
        for field in updatable_fields:
            if field in data:
                setattr(customer, field, data[field])
        
        if 'expiry_date' in data:
            customer.expiry_date = datetime.strptime(data['expiry_date'], '%Y-%m-%d').date() if data['expiry_date'] else None
        
        customer.updated_at = datetime.utcnow()
        db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
            log_audit_action(
                action_page="Customer",
                action_performed="EDIT",
                entity_id=customer.id,
                entity_name=customer.name,
                old_values=old_values,
                new_values=data,
                user_name=jwt_payload.get('name', get_jwt_identity()),
                user_email=jwt_payload.get('email', get_jwt_identity())
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        log_route_success('PUT', 'Customer', entity_id=customer_id)
        return jsonify({
            'message': 'Customer updated successfully',
            'customer': customer.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('PUT', 'Customer', error_message=str(e), exception=e, entity_id=customer_id)
        return jsonify({
            'error': 'Error updating customer',
            'code': 'UPDATE_ERROR'
        }), 500


@customer_bp.route('/<int:customer_id>', methods=['DELETE'])
@jwt_required()
def delete_customer(customer_id: int):
    """
    Delete a customer and their projects.
    
    OPTIMIZATION: Uses COUNT query instead of fetching all projects.
    """
    try:
        log_route_entry('DELETE', 'Customer', entity_id=customer_id)
        
        customer = Customer.query.get_or_404(customer_id)
        
        # Check for live projects using COUNT (faster than fetching all)
        live_projects_count = Project.query.filter(
            Project.customer_id == customer_id,
            Project.status.in_(['Planning', 'Active', 'On Hold'])
        ).count()
        
        if live_projects_count > 0:
            log_route_warning('DELETE', 'Customer', warning_message=f'Cannot delete. Customer has {live_projects_count} live project(s).', error_code='HAS_LIVE_PROJECTS', entity_id=customer_id, live_projects_count=live_projects_count)
            return jsonify({
                'error': f'Cannot delete. Customer has {live_projects_count} live project(s).',
                'code': 'HAS_LIVE_PROJECTS',
                'live_projects_count': live_projects_count
            }), 400
        
        # Store for audit
        customer_name = customer.name
        customer_data = customer.to_dict()
        
        # Delete projects first (cascade)
        Project.query.filter_by(customer_id=customer_id).delete()
        
        # Delete customer
        db.session.delete(customer)
        db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
            log_audit_action(
                action_page="Customer",
                action_performed="DELETE",
                entity_id=customer_id,
                entity_name=customer_name,
                old_values=customer_data,
                user_name=jwt_payload.get('name', get_jwt_identity()),
                user_email=jwt_payload.get('email', get_jwt_identity())
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        log_route_success('DELETE', 'Customer', entity_id=customer_id)
        return jsonify({'message': 'Customer deleted successfully'})
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'Customer', error_message=str(e), exception=e, entity_id=customer_id)
        return jsonify({
            'error': 'Error deleting customer',
            'code': 'DELETE_ERROR'
        }), 500
