"""
Audit logging utility functions
"""
import logging
import json
from datetime import datetime, date
from decimal import Decimal
from flask import request, has_request_context
from backend_v2.database.models import db, AuditLog, User
from flask_jwt_extended import get_jwt_identity, get_jwt

logger = logging.getLogger(__name__)

def serialize_for_json(obj):
    """
    Convert objects to JSON-serializable format
    Handles date, datetime, Decimal, and other non-serializable objects
    """
    if isinstance(obj, (date, datetime)):
        return obj.isoformat()
    elif isinstance(obj, Decimal):
        return float(obj)
    elif hasattr(obj, '__dict__'):
        return {key: serialize_for_json(value) for key, value in obj.__dict__.items()}
    elif isinstance(obj, dict):
        return {key: serialize_for_json(value) for key, value in obj.items()}
    elif isinstance(obj, (list, tuple)):
        return [serialize_for_json(item) for item in obj]
    else:
        return obj

def get_client_ip():
    """Get the client IP address from request headers"""
    if not has_request_context():
        return None
    if request.headers.get('X-Forwarded-For'):
        return request.headers.get('X-Forwarded-For').split(',')[0].strip()
    elif request.headers.get('X-Real-IP'):
        return request.headers.get('X-Real-IP')
    else:
        return request.remote_addr

def get_user_agent():
    """Get the user agent string from request headers"""
    if not has_request_context():
        return None
    return request.headers.get('User-Agent', '')

def get_current_user_info():
    """Get current user information from JWT token"""
    try:
        # Get JWT claims to extract name and email
        claims = get_jwt()
        if not claims:
            return None, None
        
        # Extract email and name from JWT claims
        # The identity might be Google user ID, so we get email from claims
        user_email = claims.get('email')
        user_name = claims.get('name')
        
        # Fallback to identity if email not in claims
        if not user_email:
            user_email = get_jwt_identity()
        
        # If we have email but no name, try to get name from database
        if user_email and not user_name:
            user = User.query.filter_by(email=user_email).first()
            if user:
                user_name = user.name
        
        # Fallback: use email as name if name still not found
        if user_email and not user_name:
            user_name = user_email
        
        return user_name, user_email
    except Exception as e:
        logger.error(f"Error getting current user info: {str(e)}")
        return None, None

def log_audit_action(
    action_page,
    action_performed,
    entity_id=None,
    entity_name=None,
    old_values=None,
    new_values=None,
    user_name=None,
    user_email=None
):
    """
    Log an audit action to the database
    
    Args:
        action_page (str): Main page where action was performed (e.g., 'Employee', 'Project', 'Skill')
        action_performed (str): Type of operation ('CREATE', 'DELETE', 'EDIT')
        entity_id (int, optional): ID of the affected entity
        entity_name (str, optional): Name/title of the affected entity
        old_values (dict, optional): Previous values for EDIT operations
        new_values (dict, optional): New values for CREATE/EDIT operations
        user_name (str, optional): Name of the user performing the action
        user_email (str, optional): Email of the user performing the action
    """
    try:
        logger.info(f"Starting audit log for {action_performed} {action_page}")
        logger.info(f"Provided user_name: {user_name}, user_email: {user_email}")
        
        # Get current user information if not provided
        if not user_email:
            logger.info("No user_email provided, getting from JWT")
            user_name, user_email = get_current_user_info()
            logger.info(f"Retrieved user_name: {user_name}, user_email: {user_email}")
        
        if not user_email:
            logger.warning("Cannot log audit action: No user email found")
            return False
        
        # Serialize values for JSON storage
        serialized_old_values = serialize_for_json(old_values) if old_values else None
        serialized_new_values = serialize_for_json(new_values) if new_values else None
        
        # Create audit log entry
        logger.info(f"Creating audit log entry for {user_email}")
        audit_log = AuditLog(
            user_name=user_name or user_email,
            user_email=user_email,
            action_page=action_page,
            action_performed=action_performed,
            entity_id=entity_id,
            entity_name=entity_name,
            old_values=serialized_old_values,
            new_values=serialized_new_values,
            timestamp=datetime.utcnow(),
            ip_address=get_client_ip() if has_request_context() else None,
            user_agent=get_user_agent() if has_request_context() else None
        )
        
        # Add to database session
        logger.info("Adding audit log to database session")
        db.session.add(audit_log)
        logger.info("Committing audit log to database")
        db.session.commit()
        
        logger.info(f"Audit log created successfully: {action_performed} {action_page} by {user_email}")
        return True
        
    except Exception as e:
        logger.error(f"Error creating audit log: {str(e)}")
        db.session.rollback()
        return False

def log_employee_action(action_performed, employee, old_values=None, new_values=None, user_name=None, user_email=None):
    """Log employee-related actions"""
    entity_name = f"{employee.first_name} {employee.last_name}" if employee else None
    return log_audit_action(
        action_page="Employee",
        action_performed=action_performed,
        entity_id=employee.id if employee else None,
        entity_name=entity_name,
        old_values=old_values,
        new_values=new_values,
        user_name=user_name,
        user_email=user_email
    )

def log_employee_tree_action(action_performed, employee, old_values=None, new_values=None, user_name=None, user_email=None):
    """Log employee tree hierarchy-related actions"""
    entity_name = f"{employee.first_name} {employee.last_name}" if employee else None
    return log_audit_action(
        action_page="Employee Tree",
        action_performed=action_performed,
        entity_id=employee.id if employee else None,
        entity_name=entity_name,
        old_values=old_values,
        new_values=new_values,
        user_name=user_name,
        user_email=user_email
    )

def log_project_action(action_performed, project, old_values=None, new_values=None):
    """Log project-related actions"""
    return log_audit_action(
        action_page="Project",
        action_performed=action_performed,
        entity_id=project.id if project else None,
        entity_name=project.name if project else None,
        old_values=old_values,
        new_values=new_values
    )

def log_skill_action(action_performed, skill, old_values=None, new_values=None):
    """Log skill-related actions"""
    return log_audit_action(
        action_page="Skill",
        action_performed=action_performed,
        entity_id=skill.skill_id if skill else None,
        entity_name=skill.skill_name if skill else None,
        old_values=old_values,
        new_values=new_values
    )

def log_employee_skill_action(action_performed, employee_skill, old_values=None, new_values=None):
    """Log employee skill-related actions"""
    return log_audit_action(
        action_page="Employee Skill",
        action_performed=action_performed,
        entity_id=employee_skill.employee_skill_id if employee_skill else None,
        entity_name=f"Employee Skill: {employee_skill.skill.skill_name}" if employee_skill and employee_skill.skill else None,
        old_values=old_values,
        new_values=new_values
    )

def log_project_allocation_action(action_performed, allocation, old_values=None, new_values=None):
    """Log project allocation-related actions"""
    return log_audit_action(
        action_page="Project Allocation",
        action_performed=action_performed,
        entity_id=allocation.id if allocation else None,
        entity_name=f"Allocation: {allocation.employee.first_name} {allocation.employee.last_name} -> {allocation.project.name}" if allocation and allocation.employee and allocation.project else None,
        old_values=old_values,
        new_values=new_values
    )

def log_certificate_action(action_performed, certificate, old_values=None, new_values=None):
    """Log certificate-related actions"""
    return log_audit_action(
        action_page="Certificate",
        action_performed=action_performed,
        entity_id=certificate.certificate_id if certificate else None,
        entity_name=certificate.certificate_name if certificate else None,
        old_values=old_values,
        new_values=new_values
    )

def log_kra_action(action_performed, kra, old_values=None, new_values=None):
    """Log KRA-related actions"""
    return log_audit_action(
        action_page="KRA",
        action_performed=action_performed,
        entity_id=kra.id if kra else None,
        entity_name=kra.kra_title if kra else None,
        old_values=old_values,
        new_values=new_values
    )

def log_bulk_import_action(action_page, total_count, imported_count, updated_count, skipped_count, user_name=None, user_email=None):
    """Log bulk import actions"""
    return log_audit_action(
        action_page=action_page,
        action_performed="BULK_IMPORT",
        entity_name=f"Bulk Import: {imported_count} imported, {updated_count} updated, {skipped_count} skipped",
        new_values={
            "total_processed": total_count,
            "imported_count": imported_count,
            "updated_count": updated_count,
            "skipped_count": skipped_count
        },
        user_name=user_name,
        user_email=user_email
    )
