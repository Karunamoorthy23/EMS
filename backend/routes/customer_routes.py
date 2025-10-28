"""
Customer management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from database.models import db, Customer, Project
from datetime import datetime
from utils.audit_utils import log_audit_action

logger = logging.getLogger(__name__)
customer_bp = Blueprint('customers', __name__)

@customer_bp.route('', methods=['GET'])
@jwt_required()
def get_customers():
    """Get all customers with their project counts"""
    try:
        customers = Customer.query.all()
        
        # Get project counts for each customer
        customers_with_counts = []
        for customer in customers:
            customer_dict = customer.to_dict()
            project_count = Project.query.filter_by(customer_id=customer.id).count()
            customer_dict['project_count'] = project_count
            customers_with_counts.append(customer_dict)
        
        return jsonify({
            'customers': customers_with_counts,
            'total': len(customers_with_counts)
        })
    except Exception as e:
        logger.error(f'Error fetching customers: {str(e)}')
        return jsonify({
            'error': 'Error fetching customers',
            'code': 'FETCH_ERROR'
        }), 500

@customer_bp.route('/<int:customer_id>', methods=['GET'])
@jwt_required()
def get_customer(customer_id):
    """Get a specific customer with their projects"""
    try:
        customer = Customer.query.get_or_404(customer_id)
        customer_dict = customer.to_dict()
        
        # Get projects for this customer
        projects = Project.query.filter_by(customer_id=customer_id).all()
        customer_dict['projects'] = [project.to_dict() for project in projects]
        customer_dict['project_count'] = len(projects)
        
        return jsonify({
            'customer': customer_dict
        })
    except Exception as e:
        logger.error(f'Error fetching customer {customer_id}: {str(e)}')
        return jsonify({
            'error': 'Error fetching customer',
            'code': 'FETCH_ERROR'
        }), 500

@customer_bp.route('', methods=['POST'])
@jwt_required()
def create_customer():
    """Create a new customer"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['name', 'customer_location', 'domain_account', 'account_manager_name', 'expiry_date']
        for field in required_fields:
            if not data.get(field):
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_REQUIRED_FIELD'
                }), 400
        
        # Check if customer with same details already exists
        existing_customer = Customer.query.filter_by(
            name=data['name'],
            customer_location=data['customer_location'],
            domain_account=data['domain_account'],
            account_manager_name=data['account_manager_name']
        ).first()
        if existing_customer:
            return jsonify({
                'error': 'Customer with these details already exists',
                'code': 'CUSTOMER_EXISTS'
            }), 400
        
        # Create customer
        customer = Customer(
            name=data['name'],
            customer_location=data['customer_location'],
            domain_account=data['domain_account'],
            account_manager_name=data['account_manager_name'],
            account_status=data.get('account_status', 'Planning'),
            expiry_date=datetime.strptime(data['expiry_date'], '%Y-%m-%d').date() if data['expiry_date'] else None,
            description=data.get('description')
        )
        
        db.session.add(customer)
        db.session.commit()
        
        logger.info(f'Customer {customer.id} created successfully')
        
        # Log customer creation
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for CUSTOMER CREATE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for CUSTOMER CREATE: {jwt_payload}")
        logger.info(f"Logging customer creation for user: {user_name} ({user_email})")
        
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
        
        return jsonify({
            'message': 'Customer created successfully',
            'customer': customer.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating customer: {str(e)}')
        return jsonify({
            'error': 'Error creating customer',
            'code': 'CREATE_ERROR'
        }), 500

@customer_bp.route('/<int:customer_id>', methods=['PUT'])
@jwt_required()
def update_customer(customer_id):
    """Update a customer"""
    try:
        logger.info(f'Customer edit route called - customer_id: {customer_id}')
        logger.info(f'Request method: {request.method}')
        logger.info(f'Request URL: {request.url}')
        
        customer = Customer.query.get_or_404(customer_id)
        data = request.get_json()
        
        logger.info(f'Updating customer {customer_id} with data: {data}')
        
        if not data:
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
        
        # Update fields
        if 'name' in data:
            customer.name = data['name']
        if 'customer_location' in data:
            customer.customer_location = data['customer_location']
        if 'domain_account' in data:
            customer.domain_account = data['domain_account']
        if 'account_manager_name' in data:
            customer.account_manager_name = data['account_manager_name']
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
        logger.info(f"Current user identity for CUSTOMER EDIT: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for CUSTOMER EDIT: {jwt_payload}")
        logger.info(f"Logging customer edit for user: {user_name} ({user_email})")
        
        logger.info(f"About to call log_audit_action for customer edit")
        try:
            result = log_audit_action(
                action_page="Customer",
                action_performed="EDIT",
                entity_id=customer.id,
                entity_name=customer.name,
                old_values=old_values,
                new_values=data,
                user_name=user_name,
                user_email=user_email
            )
            logger.info(f"log_audit_action result: {result}")
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            import traceback
            logger.error(f"Audit error traceback: {traceback.format_exc()}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Customer updated successfully',
            'customer': customer.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating customer {customer_id}: {str(e)}')
        return jsonify({
            'error': 'Error updating customer',
            'code': 'UPDATE_ERROR'
        }), 500

@customer_bp.route('/<int:customer_id>', methods=['DELETE'])
@jwt_required()
def delete_customer(customer_id):
    """Delete a customer and their projects"""
    try:
        customer = Customer.query.get_or_404(customer_id)
        
        # Check if customer has any live projects (not completed or cancelled)
        live_projects = Project.query.filter(
            Project.customer_id == customer_id,
            Project.status.in_(['Planning', 'Active', 'On Hold'])
        ).count()
        
        if live_projects > 0:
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
        
        logger.info(f'Customer {customer_id} and their projects deleted successfully')
        
        # Log customer deletion
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for CUSTOMER DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for CUSTOMER DELETE: {jwt_payload}")
        logger.info(f"Logging customer deletion for user: {user_name} ({user_email})")
        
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
        
        return jsonify({
            'message': 'Customer and their projects deleted successfully'
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting customer {customer_id}: {str(e)}')
        return jsonify({
            'error': 'Error deleting customer',
            'code': 'DELETE_ERROR'
        }), 500
