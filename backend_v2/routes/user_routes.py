"""
User Domain routes (Combined from employee, user, tree, and admin routes)
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt, create_access_token
import logging
from datetime import datetime, date, timedelta
from typing import Dict, List, Any, Optional
from sqlalchemy import or_, func, cast, Integer, and_, text
from sqlalchemy.orm import joinedload, selectinload, load_only
from collections import defaultdict

# New structure imports
from backend_v2.models import (
    db, Employee, Department, Designation, Project, ProjectAllocation,
    EmployeeSkill, KRAAssignment, EmployeeHierarchy, Certificate, 
    EmployeeCertificate, Goal, Role, Permission, RolePermission, User
)
from backend_v2.services.admin_service import (
    admin_required, validate_request_body, validate_name, 
    validate_permission_ids, format_permission_response, 
    format_role_response, is_admin, ADMIN_EMAIL, ADMIN_PASSWORD
)
from backend_v2.services.auth_service import (
    get_user_permissions_from_role, get_user_role_from_employee, 
    get_employee_id_by_email, invalidate_user_cache
)
from backend_v2.utils.logger import log_route_entry, log_route_success, log_route_error, log_route_warning
from backend_v2.utils.query_utils import get_pagination_params, OffsetPaginator, KeysetPaginator
from backend_v2.services.audit_service import (
    log_employee_action, log_bulk_import_action, log_employee_tree_action
)
from backend_v2.services.excel_service import process_excel_data, normalize_value
from backend_v2.utils.crypto_utils import encrypt_permissions

logger = logging.getLogger(__name__)
user_bp = Blueprint('user_consolidated', __name__)

@user_bp.route('/profile', methods=['GET'])
@jwt_required()
def get_user_profile():
    try:
        log_route_entry('GET', 'UserProfile')
        current_user = get_jwt_identity()
        claims = get_jwt()
        return jsonify({
            'email': current_user,
            'name': claims.get('name'),
            'picture': claims.get('picture'),
            'login_method': claims.get('login_method'),
            'domain': claims.get('domain'),
            'email_verified': claims.get('email_verified')
        })
    except Exception as e:
        log_route_error('GET', 'UserProfile', exception=e)
        return jsonify({'error': 'Error retrieving profile'}), 500

@user_bp.route('/user_info', methods=['GET'])
@jwt_required()
def get_user_info():
    try:
        log_route_entry('GET', 'UserInfo')
        current_user = get_jwt_identity()
        claims = get_jwt()
        user_email = claims.get('email', current_user)
        user_role = get_user_role_from_employee(user_email)
        user_permissions = get_user_permissions_from_role(user_email)
        employee_id = get_employee_id_by_email(user_email)
        encrypted_permissions = encrypt_permissions(user_permissions, user_email)
        return jsonify({
            'email': user_email, 'name': claims.get('name'), 'role': user_role,
            'encrypted_permissions': encrypted_permissions, 'employee_id': employee_id
        })
    except Exception as e:
        log_route_error('GET', 'UserInfo', exception=e)
        return jsonify({'error': 'Error retrieving user info'}), 500

@user_bp.route('/employees', methods=['GET'])
@jwt_required()
def get_employees():
    try:
        offset, limit, skip_count = get_pagination_params()
        query = Employee.query.options(
            joinedload(Employee.department_rel),
            joinedload(Employee.designation_rel)
        ).filter(Employee.employee_status != 'Inactive')
        paginator = OffsetPaginator(page_size=limit or 20)
        result = paginator.paginate(query, offset=offset, limit=limit, skip_count=skip_count)
        return jsonify({
            'employees': [e.to_dict() for e in result['items']],
            'total': result['total_count'],
            'has_more': result['has_more']
        })
    except Exception as e:
        log_route_error('GET', 'Employees', exception=e)
        return jsonify({'error': 'Error fetching employees'}), 500
