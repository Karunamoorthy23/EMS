"""
Customer management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from sqlalchemy import func
from sqlalchemy.orm import joinedload
from database.models import db, Customer, Project
from datetime import datetime
from utils.audit_utils import log_audit_action
from utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
customer_bp = Blueprint('customers', __name__)

@customer_bp.route('', methods=['GET'])
@jwt_required()
def get_customers():
    """Get all customers with their project counts"""
    try:
        # OPTIMIZATION: Get project counts in a single query using GROUP BY
        # This eliminates N+1 query problem (was: 1 query + N queries, now: 2 queries total)
        project_counts_subquery = db.session.query(
            Project.customer_id,
            func.count(Project.id).label('project_count')
        ).group_by(Project.customer_id).subquery()
        log_route_entry('GET', 'Customer')
        customers = Customer.query.all()
        
        # OPTIMIZATION: Eager load account_manager to avoid lazy loading
        # OPTIMIZATION: Left join project counts to get all customers (even with 0 projects)
        customers = db.session.query(
            Customer,
            project_counts_subquery.c.project_count
        ).outerjoin(
            project_counts_subquery, 
            Customer.id == project_counts_subquery.c.customer_id
        ).options(
            joinedload(Customer.account_manager)
        ).all()
        
        # Build response with counts
        customers_with_counts = []
        for customer, project_count in customers:
            customer_dict = customer.to_dict()
            customer_dict['project_count'] = project_count if project_count else 0
            customers_with_counts.append(customer_dict)
        
        log_route_success('GET', 'Customer', total_count=len(customers_with_counts))
        return jsonify({
            'customers': customers_with_counts,
            'total': len(customers_with_counts)
        })
    except Exception as e:
        log_route_error('GET', 'Customer', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching customers',
            'code': 'FETCH_ERROR'
        }), 500

@customer_bp.route('/<int:customer_id>', methods=['GET'])
@jwt_required()
def get_customer(customer_id):
    """Get a specific customer with their projects"""
    try:
        log_route_entry('GET', 'Customer', entity_id=customer_id)
        customer = Customer.query.get_or_404(customer_id)
        customer_dict = customer.to_dict()
        
        # Get projects for this customer
        projects = Project.query.filter_by(customer_id=customer_id).all()
        customer_dict['projects'] = [project.to_dict() for project in projects]
        customer_dict['project_count'] = len(projects)
        
        log_route_success('GET', 'Customer', entity_id=customer_id, project_count=len(projects))
        return jsonify({
            'customer': customer_dict
        })
    except Exception as e:
        log_route_error('GET', 'Customer', error_message=str(e), error_code='FETCH_ERROR', entity_id=customer_id, exception=e)
        return jsonify({
            'error': 'Error fetching customer',
            'code': 'FETCH_ERROR'
        }), 500

@customer_bp.route('', methods=['POST'])
@jwt_required()
def create_customer():
    """Create a new customer"""
    try:
        log_route_entry('CREATE', 'Customer', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        if not data:
            log_route_error('CREATE', 'Customer', error_message='No data provided', error_code='NO_DATA')
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['name', 'customer_location', 'domain_account', 'expiry_date']
        # account_manager_name or account_manager_id is required
        if not data.get('account_manager_name') and not data.get('account_manager_id'):
            log_route_error('CREATE', 'Customer', error_message='account_manager_name or account_manager_id is required', error_code='MISSING_REQUIRED_FIELD')
            return jsonify({
                'error': 'account_manager_name or account_manager_id is required',
                'code': 'MISSING_REQUIRED_FIELD'
            }), 400
        
        for field in required_fields:
            if not data.get(field):
                log_route_error('CREATE', 'Customer', error_message=f'{field} is required', error_code='MISSING_REQUIRED_FIELD')
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_REQUIRED_FIELD'
                }), 400
        
        # Handle account_manager: accept account_manager_name or account_manager_id
        # Remove account_manager_name string from data - only store account_manager_id
        from database.models import Employee
        
        if data.get('account_manager_name') and not data.get('account_manager_id'):
            # Try to find manager by first_name
            manager_name = data['account_manager_name'].strip()
            manager = None
            
            # Strategy 1: Try exact match with first_name (case-sensitive)
            manager = Employee.query.filter_by(first_name=manager_name).first()
            
            # Strategy 2: Try case-insensitive match
            if not manager:
                manager = Employee.query.filter(
                    func.lower(Employee.first_name) == func.lower(manager_name)
                ).first()
            
            # Strategy 3: Try matching by employee_id
            if not manager:
                manager = Employee.query.filter_by(employee_id=manager_name).first()
            
            # Strategy 4: Try matching full name (first_name + last_name)
            if not manager:
                name_parts = manager_name.split()
                if len(name_parts) >= 2:
                    first_name = name_parts[0]
                    last_name = ' '.join(name_parts[1:])
                    manager = Employee.query.filter_by(
                        first_name=first_name,
                        last_name=last_name
                    ).first()
            
            # Strategy 5: Try case-insensitive full name match
            if not manager:
                name_parts = manager_name.split()
                if len(name_parts) >= 2:
                    first_name = name_parts[0]
                    last_name = ' '.join(name_parts[1:])
                    manager = Employee.query.filter(
                        func.lower(Employee.first_name) == func.lower(first_name),
                        func.lower(Employee.last_name) == func.lower(last_name)
                    ).first()
            
            # Strategy 6: Try matching by concatenated full name (handles different name part distributions)
            if not manager:
                # Try matching the full name as stored in database (first_name + ' ' + last_name)
                # Use simple concatenation (works in most databases)
                manager = Employee.query.filter(
                    func.lower(Employee.first_name + ' ' + Employee.last_name) == func.lower(manager_name)
                ).first()
            
            # Strategy 7: Try partial match (name contains or starts with employee name)
            if not manager:
                manager = Employee.query.filter(
                    func.lower(Employee.first_name + ' ' + Employee.last_name).like(func.lower(manager_name) + '%')
                ).first()
            
            if manager:
                data['account_manager_id'] = manager.id
            else:
                return jsonify({
                    'error': f'Account manager "{manager_name}" not found',
                    'code': 'MANAGER_NOT_FOUND'
                }), 400
            
            # Remove account_manager_name string from data
            data.pop('account_manager_name', None)
        elif data.get('account_manager_id'):
            # If account_manager_id is provided directly, validate it exists
            try:
                data['account_manager_id'] = int(data['account_manager_id'])
                manager = Employee.query.get(data['account_manager_id'])
                if not manager:
                    log_route_error('CREATE', 'Customer', error_message=f'Invalid account_manager_id: {data["account_manager_id"]}', error_code='INVALID_MANAGER_ID')
                    return jsonify({
                        'error': f'Invalid account_manager_id: {data["account_manager_id"]}',
                        'code': 'INVALID_MANAGER_ID'
                    }), 400
            except (ValueError, TypeError) as e:
                log_route_error('CREATE', 'Customer', error_message='Invalid account_manager_id. Must be a valid integer', error_code='INVALID_MANAGER_ID', exception=e)
                return jsonify({
                    'error': 'Invalid account_manager_id. Must be a valid integer',
                    'code': 'INVALID_MANAGER_ID'
                }), 400
            # Remove account_manager_name string if provided
            data.pop('account_manager_name', None)
        else:
            # Both are None, which is fine
            data['account_manager_id'] = None
            data.pop('account_manager_name', None)
        
        # Check if customer with same details already exists
        existing_customer = Customer.query.filter_by(
            name=data['name'],
            customer_location=data['customer_location'],
            domain_account=data['domain_account'],
            account_manager_id=data.get('account_manager_id')
        ).first()
        if existing_customer:
            log_route_warning('CREATE', 'Customer', warning_message='Customer with these details already exists', error_code='CUSTOMER_EXISTS')
            return jsonify({
                'error': 'Customer with these details already exists',
                'code': 'CUSTOMER_EXISTS'
            }), 400
        
        # Create customer
        customer = Customer(
            name=data['name'],
            customer_location=data['customer_location'],
            domain_account=data['domain_account'],
            account_manager_id=data.get('account_manager_id'),
            account_status=data.get('account_status', 'Planning'),
            expiry_date=datetime.strptime(data['expiry_date'], '%Y-%m-%d').date() if data['expiry_date'] else None,
            description=data.get('description')
        )
        
        db.session.add(customer)
        db.session.commit()
        
        # Log customer creation
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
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
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('CREATE', 'Customer', entity_id=customer.id, customer_name=customer.name)
        return jsonify({
            'message': 'Customer created successfully',
            'customer': customer.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'Customer', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({
            'error': 'Error creating customer',
            'code': 'CREATE_ERROR'
        }), 500

@customer_bp.route('/<int:customer_id>', methods=['PUT'])
@jwt_required()
def update_customer(customer_id):
    """Update a customer"""
    try:
        log_route_entry('UPDATE', 'Customer', entity_id=customer_id, **request.get_json() if request.get_json() else {})
        customer = Customer.query.get_or_404(customer_id)
        data = request.get_json()
        
        if not data:
            log_route_error('UPDATE', 'Customer', error_message='No data provided', error_code='NO_DATA', entity_id=customer_id)
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Capture old values for audit logging
        old_values = {}
        for field in data.keys():
            if hasattr(customer, field):
                old_values[field] = getattr(customer, field)
        
        # Validate account status change to 'Completed'
        if 'account_status' in data and data['account_status'] == 'Completed':
            # Check if customer has any child projects that are not completed
            child_projects = Project.query.filter_by(customer_id=customer_id).all()
            
            if child_projects:
                completed_projects = [p for p in child_projects if p.status == 'Completed']
                incomplete_projects = [p for p in child_projects if p.status != 'Completed']
                
                if incomplete_projects:
                    return jsonify({
                        'error': f'Cannot set customer status to Completed. {len(incomplete_projects)} out of {len(child_projects)} child projects are not completed.',
                        'code': 'INCOMPLETE_CHILD_PROJECTS',
                        'total_projects': len(child_projects),
                        'completed_projects': len(completed_projects),
                        'incomplete_projects': len(incomplete_projects),
                        'incomplete_project_names': [p.name for p in incomplete_projects]
                    }), 400
        
        # Handle account_manager: accept account_manager_name or account_manager_id
        from database.models import Employee
        
        if 'account_manager_name' in data and data.get('account_manager_name') and not data.get('account_manager_id'):
            # Try to find manager by first_name
            manager_name = data['account_manager_name'].strip()
            manager = None
            
            # Strategy 1: Try exact match with first_name (case-sensitive)
            manager = Employee.query.filter_by(first_name=manager_name).first()
            
            # Strategy 2: Try case-insensitive match
            if not manager:
                manager = Employee.query.filter(
                    func.lower(Employee.first_name) == func.lower(manager_name)
                ).first()
            
            # Strategy 3: Try matching by employee_id
            if not manager:
                manager = Employee.query.filter_by(employee_id=manager_name).first()
            
            # Strategy 4: Try matching full name (first_name + last_name)
            if not manager:
                name_parts = manager_name.split()
                if len(name_parts) >= 2:
                    first_name = name_parts[0]
                    last_name = ' '.join(name_parts[1:])
                    manager = Employee.query.filter_by(
                        first_name=first_name,
                        last_name=last_name
                    ).first()
            
            # Strategy 5: Try case-insensitive full name match
            if not manager:
                name_parts = manager_name.split()
                if len(name_parts) >= 2:
                    first_name = name_parts[0]
                    last_name = ' '.join(name_parts[1:])
                    manager = Employee.query.filter(
                        func.lower(Employee.first_name) == func.lower(first_name),
                        func.lower(Employee.last_name) == func.lower(last_name)
                    ).first()
            
            # Strategy 6: Try matching by concatenated full name (handles different name part distributions)
            if not manager:
                # Try matching the full name as stored in database (first_name + ' ' + last_name)
                # Use simple concatenation (works in most databases)
                manager = Employee.query.filter(
                    func.lower(Employee.first_name + ' ' + Employee.last_name) == func.lower(manager_name)
                ).first()
            
            # Strategy 7: Try partial match (name contains or starts with employee name)
            if not manager:
                manager = Employee.query.filter(
                    func.lower(Employee.first_name + ' ' + Employee.last_name).like(func.lower(manager_name) + '%')
                ).first()
            
            if manager:
                data['account_manager_id'] = manager.id
            else:
                return jsonify({
                    'error': f'Account manager "{manager_name}" not found',
                    'code': 'MANAGER_NOT_FOUND'
                }), 400
            
            # Remove account_manager_name string from data
            data.pop('account_manager_name', None)
        elif 'account_manager_id' in data:
            # Validate account_manager_id exists
            if data['account_manager_id']:
                try:
                    data['account_manager_id'] = int(data['account_manager_id'])
                    manager = Employee.query.get(data['account_manager_id'])
                    if not manager:
                        return jsonify({
                            'error': f'Invalid account_manager_id: {data["account_manager_id"]}',
                            'code': 'INVALID_MANAGER_ID'
                        }), 400
                except (ValueError, TypeError):
                    return jsonify({
                        'error': 'Invalid account_manager_id. Must be a valid integer',
                        'code': 'INVALID_MANAGER_ID'
                    }), 400
            # Remove account_manager_name string if provided
            data.pop('account_manager_name', None)
        
        # Update fields
        if 'name' in data:
            customer.name = data['name']
        if 'customer_location' in data:
            customer.customer_location = data['customer_location']
        if 'domain_account' in data:
            customer.domain_account = data['domain_account']
        if 'account_manager_id' in data:
            customer.account_manager_id = data['account_manager_id']
        if 'account_status' in data:
            customer.account_status = data['account_status']
        if 'expiry_date' in data:
            customer.expiry_date = datetime.strptime(data['expiry_date'], '%Y-%m-%d').date() if data['expiry_date'] else None
        if 'description' in data:
            customer.description = data['description']
        
        customer.updated_at = datetime.utcnow()
        db.session.commit()
        
        logger.info(f'Customer {customer_id} updated successfully')
        
        # Log customer update
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        try:
            log_audit_action(
                action_page="Customer",
                action_performed="EDIT",
                entity_id=customer.id,
                entity_name=customer.name,
                old_values=old_values,
                new_values=data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('UPDATE', 'Customer', entity_id=customer_id, customer_name=customer.name)
        return jsonify({
            'message': 'Customer updated successfully',
            'customer': customer.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('UPDATE', 'Customer', error_message=str(e), error_code='UPDATE_ERROR', entity_id=customer_id, exception=e)
        return jsonify({
            'error': 'Error updating customer',
            'code': 'UPDATE_ERROR'
        }), 500

@customer_bp.route('/<int:customer_id>', methods=['DELETE'])
@jwt_required()
def delete_customer(customer_id):
    """Delete a customer and their projects"""
    try:
        log_route_entry('DELETE', 'Customer', entity_id=customer_id)
        customer = Customer.query.get_or_404(customer_id)
        
        # Check if customer has any live projects (not completed or cancelled)
        live_projects = Project.query.filter(
            Project.customer_id == customer_id,
            Project.status.in_(['Planning', 'Active', 'On Hold'])
        ).count()
        
        if live_projects > 0:
            log_route_warning('DELETE', 'Customer', warning_message=f'Customer has {live_projects} live project(s)', error_code='HAS_LIVE_PROJECTS', entity_id=customer_id)
            return jsonify({
                'error': f'Cannot delete customer. Customer has {live_projects} live project(s). Please complete or cancel all projects before deleting the customer.',
                'code': 'HAS_LIVE_PROJECTS',
                'live_projects_count': live_projects
            }), 400
        
        # Store customer data for audit logging
        customer_name = customer.name
        customer_data = customer.to_dict()
        
        # Delete all projects for this customer first
        Project.query.filter_by(customer_id=customer_id).delete()
        
        # Delete the customer
        db.session.delete(customer)
        db.session.commit()
        
        # Log customer deletion
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        try:
            log_audit_action(
                action_page="Customer",
                action_performed="DELETE",
                entity_id=customer_id,
                entity_name=customer_name,
                old_values=customer_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('DELETE', 'Customer', entity_id=customer_id, customer_name=customer_name)
        return jsonify({
            'message': 'Customer and their projects deleted successfully'
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'Customer', error_message=str(e), error_code='DELETE_ERROR', entity_id=customer_id, exception=e)
        return jsonify({
            'error': 'Error deleting customer',
            'code': 'DELETE_ERROR'
        }), 500
