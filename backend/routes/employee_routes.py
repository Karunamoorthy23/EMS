"""
Employee management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import pandas as pd
import logging
import json
import math
import datetime

from database.models import db, Employee
from utils.excel_utils import process_excel_data, normalize_value, calculate_age, calculate_current_experience
from middlewares.permission_middleware import require_permission
from utils.audit_utils import log_employee_action, log_bulk_import_action
from sqlalchemy import or_, func, cast, Integer
from utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning, log_bulk_operation
from sqlalchemy import or_

logger = logging.getLogger(__name__)
employee_bp = Blueprint('employees', __name__)

# Simple in-memory cache for filter options (5 minute TTL)
_filter_cache = {}
_cache_ttl = 5 * 60  # 5 minutes in seconds

def clean_data_for_json(data):
    """Clean data to remove NaN values and other non-JSON serializable values"""
    if isinstance(data, dict):
        return {k: clean_data_for_json(v) for k, v in data.items()}
    elif isinstance(data, list):
        return [clean_data_for_json(item) for item in data]
    elif isinstance(data, float) and math.isnan(data):
        return None
    elif hasattr(data, '__class__') and data.__class__.__name__ == 'float' and str(data) == 'nan':
        return None
    else:
        return data

def analyze_employee_data(processed_data):
    """Analyze employee data and categorize into new, updates, and perfect matches"""
    new_employees = []
    potential_duplicates = []
    perfect_matches = []
    
    # Extract all employee_ids and emails for bulk query
    employee_ids = [emp.get('employee_id') for emp in processed_data if emp.get('employee_id')]
    emails = [emp.get('email') for emp in processed_data if emp.get('email')]
    
    # Bulk query existing employees with error handling
    existing_employees = {}
    try:
        if employee_ids:
            # Process in smaller chunks to avoid query size limits
            chunk_size = 100
            for i in range(0, len(employee_ids), chunk_size):
                chunk = employee_ids[i:i + chunk_size]
                existing_by_id = Employee.query.filter(Employee.employee_id.in_(chunk)).all()
                for emp in existing_by_id:
                    existing_employees[emp.employee_id] = emp
        
        if emails:
            # Process in smaller chunks to avoid query size limits
            chunk_size = 100
            for i in range(0, len(emails), chunk_size):
                chunk = emails[i:i + chunk_size]
                existing_by_email = Employee.query.filter(Employee.email.in_(chunk)).all()
                for emp in existing_by_email:
                    existing_employees[emp.email] = emp
    except Exception as e:
        logger.error(f'Error querying existing employees: {str(e)}')
        # Return empty analysis if query fails
        return {
            'new_employees': processed_data,
            'potential_duplicates': [],
            'perfect_matches': [],
            'total_processed': len(processed_data),
            'query_error': str(e)
        }
    
    # Process each employee
    for employee_data in processed_data:
        employee_id = employee_data.get('employee_id')
        email = employee_data.get('email')
        
        # Find existing employee
        existing_employee = None
        if employee_id and employee_id in existing_employees:
            existing_employee = existing_employees[employee_id]
        elif email and email in existing_employees:
            existing_employee = existing_employees[email]
        
        if existing_employee:
            # Employee exists - compare fields
            differences = compare_employee_data(existing_employee, employee_data)
            
            if differences:
                # Has differences - potential duplicate
                potential_duplicates.append({
                    'existing_employee': existing_employee.to_dict(),
                    'import_data': employee_data,
                    'differences': differences,
                    'match_percentage': calculate_match_percentage(existing_employee, employee_data),
                    'key': employee_id or email
                })
            else:
                # Perfect match
                perfect_matches.append({
                    'employee': existing_employee.to_dict(),
                    'key': employee_id or email
                })
        else:
            # New employee
            new_employees.append({
                'employee_data': employee_data,
                'key': employee_id or email
            })
    
    return {
        'new_employees': new_employees,
        'potential_duplicates': potential_duplicates,
        'perfect_matches': perfect_matches,
        'total_processed': len(processed_data),
        'new_count': len(new_employees),
        'duplicate_count': len(potential_duplicates),
        'perfect_match_count': len(perfect_matches)
    }

def compare_employee_data(existing_employee, import_data):
    """Compare existing employee data with import data and return differences"""
    differences = []
    
    # Fields to compare
    fields_to_compare = [
        'first_name', 'last_name', 'email', 'mobile_number', 'designation',
        'parent_department', 'department', 'city', 'employment_type', 'date_of_joining',
        'reporting_manager_id', 'project_manager_id', 'hourly_rate', 'currency',
        'ask_me_about', 'skills', 'date_of_exit', 'state', 'country',
        'age', 'current_experience', 'total_experience'
    ]
    
    for field in fields_to_compare:
        # Special handling for reporting_manager_id - get manager name for display
        if field == 'reporting_manager_id':
            # Get existing manager name from relationship
            existing_value = None
            existing_id = existing_employee.reporting_manager_id
            if existing_id:
                try:
                    # Try to access the relationship (might trigger lazy load)
                    if existing_employee.reporting_manager:
                        existing_value = f"{existing_employee.reporting_manager.first_name} {existing_employee.reporting_manager.last_name} {existing_employee.reporting_manager.employee_id}".strip()
                except:
                    # If relationship access fails, just show the ID
                    existing_value = f"ID: {existing_id}"
            
            # Get import manager name from reporting_manager_id
            import_value = None
            import_id = import_data.get('reporting_manager_id')
            if import_id:
                try:
                    # Look up the manager by ID to get name
                    manager = Employee.query.get(import_id)
                    if manager:
                        import_value = f"{manager.first_name} {manager.last_name} {manager.employee_id}".strip()
                    else:
                        import_value = f"ID: {import_id} (not found)"
                except Exception as e:
                    import_value = f"ID: {import_id}"
            
            # Compare the IDs for actual comparison, but use names for display
            # Normalize None to None for comparison
            existing_id_normalized = existing_id if existing_id is not None else None
            import_id_normalized = import_id if import_id is not None else None
            
            if existing_id_normalized != import_id_normalized:
                differences.append({
                    'field': field,
                    'field_display': get_field_display_name(field),
                    'existing_value': existing_value or 'N/A',
                    'import_value': import_value or 'N/A'
                })
            continue
        
        existing_value = getattr(existing_employee, field, None)
        import_value = import_data.get(field)
        
        # Auto-calculate age and current_experience if missing from import_data but dates are present
        if field == 'age' and import_value is None:
            # Try to calculate from date_of_birth in import_data
            dob = import_data.get('date_of_birth')
            if dob:
                calculated_age = calculate_age(dob)
                if calculated_age is not None:
                    import_value = calculated_age
        
        if field == 'current_experience' and import_value is None:
            # Try to calculate from date_of_joining in import_data
            doj = import_data.get('date_of_joining')
            if doj:
                calculated_exp = calculate_current_experience(doj)
                if calculated_exp is not None:
                    import_value = calculated_exp
        
        # Normalize values for comparison
        existing_value = normalize_value_for_comparison(existing_value)
        import_value = normalize_value_for_comparison(import_value)
        
        # For date fields, format for display
        if field in ['date_of_joining', 'date_of_birth', 'date_of_exit']:
            if existing_value:
                if isinstance(existing_value, datetime.date):
                    existing_value = existing_value.strftime('%Y-%m-%d')
                elif isinstance(existing_value, str):
                    # Already a string, keep as is
                    pass
                else:
                    existing_value = str(existing_value) if existing_value else 'N/A'
            else:
                existing_value = 'N/A'
            
            if import_value:
                if isinstance(import_value, datetime.date):
                    import_value = import_value.strftime('%Y-%m-%d')
                elif isinstance(import_value, str):
                    # Already a string, keep as is
                    pass
                else:
                    import_value = str(import_value) if import_value else 'N/A'
            else:
                import_value = 'N/A'
        
        if existing_value != import_value:
            # For display purposes, convert None to 'N/A' for string fields
            string_fields_for_display = [
                'city', 'state', 'country', 'parent_department', 'department', 'designation',
                'work_location_state', 'personal_email',
                'mobile_number', 'gender', 'marital_status', 'blood_group',
                'father_name', 'expertise', 'zoho_role', 'onboarding_status'
            ]
            
            display_existing = existing_value
            display_import = import_value
            
            if field in string_fields_for_display:
                # Convert None or "nan" string to 'N/A' for display
                if display_existing is None or (isinstance(display_existing, str) and display_existing.lower().strip() in ['nan', 'none', 'null']):
                    display_existing = 'N/A'
                if display_import is None or (isinstance(display_import, str) and display_import.lower().strip() in ['nan', 'none', 'null']):
                    display_import = 'N/A'
            
            # Handle numeric fields (age, experience) - format for display
            if field in ['age', 'current_experience', 'total_experience']:
                if display_existing is None:
                    display_existing = 'N/A'
                else:
                    try:
                        display_existing = float(display_existing)
                        # Format with 2 decimal places
                        display_existing = f"{display_existing:.2f}" if display_existing % 1 != 0 else f"{int(display_existing)}"
                    except:
                        display_existing = str(display_existing) if display_existing is not None else 'N/A'
                
                if display_import is None:
                    display_import = 'N/A'
                else:
                    try:
                        display_import = float(display_import)
                        # Format with 2 decimal places
                        display_import = f"{display_import:.2f}" if display_import % 1 != 0 else f"{int(display_import)}"
                    except:
                        display_import = str(display_import) if display_import is not None else 'N/A'
            
            differences.append({
                'field': field,
                'field_display': get_field_display_name(field),
                'existing_value': display_existing,
                'import_value': display_import
            })
    
    return differences

def normalize_value_for_comparison(value):
    """Normalize values for comparison"""
    if value is None:
        return None
    
    # Import pandas for NaN checking
    import pandas as pd
    
    # Check if it's pandas NaN
    try:
        if pd.isna(value):
            return None
    except:
        pass
    
    if isinstance(value, str):
        value = value.strip()
        # Treat empty strings as None
        if value == '':
            return None
        # Convert string "nan", "none", "null" to None for comparison
        if value.lower() in ['nan', 'none', 'null']:
            return None
        # Keep all other string values as-is (including "N/A", "XYZ", etc.)
        return value
    
    # Handle NaN values from pandas - treat as None (empty)
    if hasattr(value, '__class__') and value.__class__.__name__ == 'float':
        try:
            import math
            if math.isnan(value):
                return None
        except:
            pass
        if str(value) == 'nan':
            return None
    
    # Handle numeric values (age, experience) - convert to float for consistent comparison
    if isinstance(value, (int, float)) or (hasattr(value, '__class__') and 'Decimal' in str(value.__class__)):
        try:
            return float(value)
        except (ValueError, TypeError):
            return value
    return value

def get_field_display_name(field):
    """Get user-friendly display name for field"""
    field_names = {
        'first_name': 'First Name',
        'last_name': 'Last Name',
        'email': 'Email',
        'mobile_number': 'Phone',
        'designation': 'Role',
        'parent_department': 'Parent Department',
        'department': 'Department',
        'city': 'Location',
        'employment_type': 'Employment Type',
        'date_of_joining': 'Hire Date',
        'reporting_manager_id': 'Reporting Manager',
        'project_manager_id': 'Project Manager',
        'hourly_rate': 'Rate',
        'currency': 'Currency',
        'ask_me_about': 'Expertise',
        'skills': 'Skills',
        'date_of_exit': 'Exit Date',
        'state': 'State',
        'country': 'Country',
        'age': 'Age',
        'current_experience': 'Current Experience',
        'total_experience': 'Total Experience'
    }
    return field_names.get(field, field.replace('_', ' ').title())

def calculate_match_percentage(existing_employee, import_data):
    """Calculate match percentage between existing and import data"""
    total_fields = 0
    matching_fields = 0
    
    fields_to_compare = [
        'first_name', 'last_name', 'email', 'mobile_number', 'designation',
        'parent_department', 'department', 'city', 'employment_type', 'date_of_joining',
        'reporting_manager_name', 'project_manager_id', 'hourly_rate', 'currency',
        'ask_me_about', 'skills', 'date_of_exit', 'state', 'country',
        'age', 'current_experience', 'total_experience'
    ]
    
    for field in fields_to_compare:
        existing_value = getattr(existing_employee, field, None)
        import_value = import_data.get(field)
        
        # Normalize values for comparison
        existing_value = normalize_value_for_comparison(existing_value)
        import_value = normalize_value_for_comparison(import_value)
        
        total_fields += 1
        if existing_value == import_value:
            matching_fields += 1
    
    if total_fields == 0:
        return 100
    
    return round((matching_fields / total_fields) * 100)

@employee_bp.route('/bulk-import', methods=['POST'])
@jwt_required()
@require_permission('workforce-import')
def bulk_import_employees():
    """Bulk import employees from Excel file with detailed analysis"""
    try:
        log_route_entry('BULK_IMPORT', 'Employee', analyze_only=request.args.get('analyze', 'false').lower() == 'true')
        # Check if this is an analysis request
        analyze_only = request.args.get('analyze', 'false').lower() == 'true'
        
        # Check if file is present
        if 'file' not in request.files:
            log_route_error('BULK_IMPORT', 'Employee', error_message='No file provided', error_code='NO_FILE')
            return jsonify({
                'error': 'No file provided',
                'code': 'NO_FILE'
            }), 400
        
        file = request.files['file']
        if file.filename == '':
            return jsonify({
                'error': 'No file selected',
                'code': 'NO_FILE_SELECTED'
            }), 400
        
        # Check file extension
        if not file.filename.lower().endswith(('.xlsx', '.xls')):
            return jsonify({
                'error': 'Only Excel files (.xlsx, .xls) are supported',
                'code': 'INVALID_FILE_TYPE'
            }), 400
        
        logger.info(f'Bulk import started for file: {file.filename} (analyze_only: {analyze_only})')
        
        # Read Excel file
        try:
            # Try different engines based on file extension
            if file.filename.lower().endswith('.xls'):
                df = pd.read_excel(file, engine='xlrd')
            else:
                df = pd.read_excel(file, engine='openpyxl')
        except Exception as e:
            logger.error(f'Error reading Excel file: {str(e)}')
            return jsonify({
                'error': f'Error reading Excel file: {str(e)}',
                'code': 'FILE_READ_ERROR'
            }), 400
        
        if df.empty:
            return jsonify({
                'error': 'Excel file is empty',
                'code': 'EMPTY_FILE'
            }), 400
        
        # Process the data
        processed_data, validation_errors = process_excel_data(df)
        
        # Commit any new departments that were created during processing
        try:
            db.session.commit()
        except Exception as e:
            logger.error(f'Error committing department changes: {str(e)}')
            return jsonify({
                'error': 'Error processing department data',
                'code': 'DEPARTMENT_PROCESSING_ERROR',
                'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
            }), 500
        
        if validation_errors:
            return jsonify({
                'error': 'Validation errors found',
                'code': 'VALIDATION_ERRORS',
                'details': validation_errors,
                'valid_rows': len(processed_data),
                'total_rows': len(df)
            }), 400
        
        if not processed_data:
            return jsonify({
                'error': 'No valid data found in Excel file',
                'code': 'NO_VALID_DATA'
            }), 400
        
        # Analyze the data and categorize employees
        try:
            analysis_result = analyze_employee_data(processed_data)
        except Exception as e:
            logger.error(f'Error during analysis: {str(e)}')
            return jsonify({
                'error': 'Error analyzing data',
                'code': 'ANALYSIS_ERROR',
                'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
            }), 500
        
        if analyze_only:
            # Clean the analysis result to remove NaN values
            try:
                cleaned_result = clean_data_for_json(analysis_result)
                return jsonify(cleaned_result)
            except Exception as e:
                logger.error(f'Error cleaning analysis result: {str(e)}')
                return jsonify({
                    'error': 'Error processing analysis result',
                    'code': 'CLEANUP_ERROR',
                    'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
                }), 500
        
        # If not analyze-only, proceed with import based on user decisions
        import_decisions = {}
        if 'decisions' in request.form:
            import json
            import_decisions = json.loads(request.form['decisions'])
        
        # Import employees to database based on decisions
        imported_count = 0
        updated_count = 0
        skipped_count = 0
        import_errors = []
        
        # Batch process employees for better performance
        employees_to_create = []
        employees_to_update = []
        
        # Extract all employee_ids and emails for bulk query
        employee_ids = [emp.get('employee_id') for emp in processed_data if emp.get('employee_id')]
        emails = [emp.get('email') for emp in processed_data if emp.get('email')]
        
        # Bulk query existing employees
        existing_employees = {}
        if employee_ids:
            existing_by_id = Employee.query.filter(Employee.employee_id.in_(employee_ids)).all()
            for emp in existing_by_id:
                existing_employees[emp.employee_id] = emp
        
        if emails:
            existing_by_email = Employee.query.filter(Employee.email.in_(emails)).all()
            for emp in existing_by_email:
                existing_employees[emp.email] = emp
        
        # First pass: categorize employees
        for employee_data in processed_data:
            try:
                employee_id = employee_data.get('employee_id')
                email = employee_data.get('email')
                
                # Find existing employee
                existing_employee = None
                if employee_id and employee_id in existing_employees:
                    existing_employee = existing_employees[employee_id]
                elif email and email in existing_employees:
                    existing_employee = existing_employees[email]
                
                if existing_employee:
                    # Employee exists - check user decision
                    decision_key = f"{employee_id or email}"
                    decision = import_decisions.get(decision_key, 'skip')
                    
                    if decision == 'update':
                        # Update existing employee
                        for field, value in employee_data.items():
                            if hasattr(existing_employee, field) and field != 'id':
                                # Normalize the value before setting it (convert NaN to None, then to 'N/A' for string fields)
                                normalized_value = normalize_value(value, field)
                                setattr(existing_employee, field, normalized_value)
                        
                        # Explicitly ensure current_experience and age are updated if they exist in employee_data
                        # These are auto-calculated fields that should always be updated
                        if 'current_experience' in employee_data:
                            normalized_exp = normalize_value(employee_data['current_experience'], 'current_experience')
                            existing_employee.current_experience = normalized_exp
                            logger.info(f'Updating employee {employee_id}: current_experience = {normalized_exp} (from {employee_data.get("current_experience")})')
                        if 'age' in employee_data:
                            normalized_age = normalize_value(employee_data['age'], 'age')
                            existing_employee.age = normalized_age
                            logger.info(f'Updating employee {employee_id}: age = {normalized_age} (from {employee_data.get("age")})')
                        
                        employees_to_update.append(existing_employee)
                        updated_count += 1
                    elif decision == 'create_separate':
                        # Create as new employee (modify employee_id to make it unique)
                        employee_data['employee_id'] = f"{employee_id}_import_{len(employees_to_create) + 1}"
                        employees_to_create.append(employee_data)
                        imported_count += 1
                    else:  # skip
                        skipped_count += 1
                else:
                    # New employee - check user decision
                    decision_key = f"{employee_id or email}"
                    decision = import_decisions.get(decision_key, 'create')
                    
                    if decision == 'create':
                        employees_to_create.append(employee_data)
                        imported_count += 1
                    else:  # skip
                        skipped_count += 1
                
            except Exception as e:
                logger.error(f'Error processing employee: {str(e)}')
                import_errors.append(f"Error processing employee: {str(e)}")
                continue
        
        # Batch create new employees in smaller chunks to avoid memory issues
        if employees_to_create:
            batch_size = 50  # Process 50 employees at a time
            total_created = 0
            
            for i in range(0, len(employees_to_create), batch_size):
                batch = employees_to_create[i:i + batch_size]
                try:
                    for employee_data in batch:
                        employee = Employee(**employee_data)
                        db.session.add(employee)
                    
                    # Commit this batch
                    db.session.commit()
                    total_created += len(batch)
                    logger.info(f'Batch {i//batch_size + 1}: Created {len(batch)} employees (Total: {total_created})')
                    
                except Exception as e:
                    db.session.rollback()
                    logger.error(f'Error in batch {i//batch_size + 1}: {str(e)}')
                    import_errors.append(f"Error in batch {i//batch_size + 1}: {str(e)}")
                    
                    # Try individual creation for this batch
                    for j, employee_data in enumerate(batch):
                        try:
                            employee = Employee(**employee_data)
                            db.session.add(employee)
                            db.session.commit()
                            total_created += 1
                            logger.info(f'Individual creation: Employee {i+j+1} created successfully')
                        except Exception as individual_error:
                            db.session.rollback()
                            error_msg = f"Error creating employee {i+j+1}: {str(individual_error)}"
                            logger.error(error_msg)
                            import_errors.append(error_msg)
            
            imported_count = total_created
        
        # Handle updates (these are already applied to existing objects)
        if employees_to_update:
            try:
                db.session.commit()
                logger.info(f'Updated {len(employees_to_update)} employees')
            except Exception as e:
                db.session.rollback()
                logger.error(f'Error updating employees: {str(e)}')
                import_errors.append(f"Error updating employees: {str(e)}")
        
        logger.info(f'Bulk import completed: {imported_count} imported, {updated_count} updated, {skipped_count} skipped')
        
        # Log bulk import action
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for BULK_IMPORT: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for BULK_IMPORT: {jwt_payload}")
        logger.info(f"Logging bulk import for user: {user_name} ({user_email})")
        
        log_bulk_import_action(
            action_page="Employee",
            total_count=len(processed_data),
            imported_count=imported_count,
            updated_count=updated_count,
            skipped_count=skipped_count,
            user_name=user_name,
            user_email=user_email
        )
        
        log_bulk_operation('IMPORT', 'Employee', len(processed_data), imported_count, len(import_errors) if import_errors else 0, updated_count=updated_count, skipped_count=skipped_count)
        return jsonify({
            'message': 'Bulk import completed successfully',
            'imported_count': imported_count,
            'updated_count': updated_count,
            'skipped_count': skipped_count,
            'total_processed': len(processed_data),
            'errors': import_errors if import_errors else None
        })
        
    except Exception as e:
        log_route_error('BULK_IMPORT', 'Employee', error_message=str(e), error_code='BULK_IMPORT_ERROR', exception=e)
        return jsonify({
            'error': 'Internal server error during bulk import',
            'code': 'BULK_IMPORT_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('', methods=['POST'])
@jwt_required()
@require_permission('workforce-employees-add')
def create_employee():
    """Create a new employee"""
    try:
        log_route_entry('CREATE', 'Employee', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        if not data:
            log_route_error('CREATE', 'Employee', error_message='No data provided', error_code='NO_DATA')
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['first_name', 'last_name', 'email', 'employee_id']
        for field in required_fields:
            if not data.get(field):
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_FIELD'
                }), 400
        
        # Check if employee with same email or employee_id already exists
        existing_employee = Employee.query.filter(
            (Employee.email == data['email']) | 
            (Employee.employee_id == data['employee_id'])
        ).first()
        
        if existing_employee:
            return jsonify({
                'error': 'Employee with this email or employee ID already exists',
                'code': 'DUPLICATE_EMPLOYEE'
            }), 400
        
        # Parse date fields if they exist (hire date is now optional)
        if data.get('date_of_joining') and data.get('date_of_joining').strip():
            try:
                from datetime import datetime
                if isinstance(data['date_of_joining'], str):
                    data['date_of_joining'] = datetime.strptime(data['date_of_joining'], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({
                    'error': 'Invalid date format for date_of_joining. Use YYYY-MM-DD format',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        else:
            # Set to None if empty or not provided
            data['date_of_joining'] = None
        
        if data.get('date_of_exit'):
            try:
                from datetime import datetime
                if isinstance(data['date_of_exit'], str):
                    data['date_of_exit'] = datetime.strptime(data['date_of_exit'], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({
                    'error': 'Invalid date format for date_of_exit. Use YYYY-MM-DD format',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400

        # Handle reporting_manager: accept reporting_manager_name or reporting_manager_id
        # Remove reporting_manager_name string from data - only store reporting_manager_id
        if data.get('reporting_manager_name') and not data.get('reporting_manager_id'):
            # Try to find manager by name
            manager_name = data['reporting_manager_name'].strip()
            # Try multiple matching strategies
            manager = None
            
            # Strategy 1: Try exact match with full name
            name_parts = manager_name.split()
            if len(name_parts) >= 2:
                first_name = name_parts[0]
                last_name = ' '.join(name_parts[1:])
                manager = Employee.query.filter_by(
                    first_name=first_name,
                    last_name=last_name
                ).first()
            
            # Strategy 2: Try case-insensitive match
            if not manager:
                manager = Employee.query.filter(
                    db.func.lower(Employee.first_name + ' ' + Employee.last_name) == db.func.lower(manager_name)
                ).first()
            
            # Strategy 3: Try matching by employee_id
            if not manager:
                manager = Employee.query.filter_by(employee_id=manager_name).first()
            
            # Strategy 4: Try extracting employee_id from end of string
            if not manager and len(name_parts) > 0:
                potential_employee_id = name_parts[-1]
                manager = Employee.query.filter_by(employee_id=potential_employee_id).first()
            
            if manager:
                data['reporting_manager_id'] = manager.id
            else:
                return jsonify({
                    'error': f'Reporting manager "{manager_name}" not found',
                    'code': 'MANAGER_NOT_FOUND'
                }), 400
            
            # Remove reporting_manager_name string from data
            data.pop('reporting_manager_name', None)
        elif data.get('reporting_manager_id'):
            # If reporting_manager_id is provided directly, validate it exists
            try:
                data['reporting_manager_id'] = int(data['reporting_manager_id'])
                manager = Employee.query.get(data['reporting_manager_id'])
                if not manager:
                    return jsonify({
                        'error': f'Invalid reporting_manager_id: {data["reporting_manager_id"]}',
                        'code': 'INVALID_MANAGER_ID'
                    }), 400
            except (ValueError, TypeError):
                return jsonify({
                    'error': 'Invalid reporting_manager_id. Must be a valid integer',
                    'code': 'INVALID_MANAGER_ID'
                }), 400
            # Remove reporting_manager_name string if provided
            data.pop('reporting_manager_name', None)
        else:
            # Both are None, which is fine
            data['reporting_manager_id'] = None
            data.pop('reporting_manager_name', None)
        
        # Validate and parse integer fields
        if data.get('project_manager_id'):
            try:
                data['project_manager_id'] = int(data['project_manager_id'])
            except (ValueError, TypeError):
                return jsonify({
                    'error': 'Invalid project_manager_id. Must be a valid integer',
                    'code': 'INVALID_MANAGER_ID'
                }), 400

        # Validate billing rate
        if data.get('billing_rate_per_hour') is not None:
            try:
                billing_rate = float(data['billing_rate_per_hour'])
                if billing_rate < 0:
                    return jsonify({
                        'error': 'Billing rate cannot be negative',
                        'code': 'INVALID_BILLING_RATE'
                    }), 400
                data['billing_rate_per_hour'] = billing_rate
            except (ValueError, TypeError):
                return jsonify({
                    'error': 'Invalid billing_rate_per_hour. Must be a valid number',
                    'code': 'INVALID_BILLING_RATE'
                }), 400

        # Handle department: accept department name, resolve to department_id
        # Remove department string from data - only store department_id
        if data.get('department') and not data.get('department_id'):
            from database.models import Department
            # Try to find existing department by name
            existing_dept = Department.query.filter_by(department_name=data['department']).first()
            if existing_dept:
                data['department_id'] = existing_dept.department_id
            else:
                # Create new department if it doesn't exist
                new_dept = Department(department_name=data['department'])
                db.session.add(new_dept)
                db.session.flush()  # Get the ID without committing
                data['department_id'] = new_dept.department_id
            
            # Remove department string from data - only store department_id
            data.pop('department', None)
        elif data.get('department_id'):
            # If department_id is provided directly, validate it exists
            from database.models import Department
            if data['department_id']:
                dept = Department.query.get(data['department_id'])
                if not dept:
                    return jsonify({
                        'error': f'Invalid department_id: {data["department_id"]}',
                        'code': 'INVALID_DEPARTMENT_ID'
                    }), 400
            # Remove department string if provided
            data.pop('department', None)
        else:
            # Both are None, which is fine
            data['department_id'] = None
            data.pop('department', None)

        # Handle designation: accept designation name, resolve to designation_id
        # Remove designation string from data - only store designation_id
        if data.get('designation') and not data.get('designation_id'):
            from database.models import Designation
            from sqlalchemy import func
            # Try to find existing designation by name (case-insensitive)
            existing_desig = Designation.query.filter(
                func.lower(func.trim(Designation.designation_name)) == func.lower(func.trim(data['designation']))
            ).first()
            if existing_desig:
                data['designation_id'] = existing_desig.designation_id
            else:
                # Create new designation if it doesn't exist
                new_desig = Designation(designation_name=data['designation'].strip())
                db.session.add(new_desig)
                db.session.flush()  # Get the ID without committing
                data['designation_id'] = new_desig.designation_id
            
            # Remove designation string from data - only store designation_id
            data.pop('designation', None)
        elif data.get('designation_id'):
            # If designation_id is provided directly, validate it exists
            from database.models import Designation
            if data['designation_id']:
                desig = Designation.query.get(data['designation_id'])
                if not desig:
                    return jsonify({
                        'error': f'Invalid designation_id: {data["designation_id"]}',
                        'code': 'INVALID_DESIGNATION_ID'
                    }), 400
            # Remove designation string if provided
            data.pop('designation', None)
        else:
            # Both are None, which is fine
            data['designation_id'] = None
            data.pop('designation', None)

        # Set employee_status to 'Active' if not provided
        if not data.get('employee_status'):
            data['employee_status'] = 'Active'

        # Create new employee
        try:
            # Log the data being sent to help with debugging
            logger.info(f'Creating employee with data: {data}')
            
            employee = Employee(**data)
            db.session.add(employee)
            db.session.commit()
        except Exception as create_error:
            logger.error(f'Error creating Employee object: {str(create_error)}')
            logger.error(f'Data being passed to Employee: {data}')
            
            # Provide more specific error messages based on the error type
            error_message = str(create_error).lower()
            
            # Check for specific database constraint violations
            if 'department_consistency' in error_message:
                return jsonify({
                    'error': 'Department consistency error. Please ensure department and department_id are both provided or both empty.',
                    'code': 'DEPARTMENT_CONSISTENCY_ERROR',
                    'details': str(create_error)
                }), 400
            elif 'billing_rate' in error_message:
                return jsonify({
                    'error': 'Invalid billing rate. Please provide a valid positive number.',
                    'code': 'BILLING_RATE_ERROR',
                    'details': str(create_error)
                }), 400
            elif 'unique constraint' in error_message or 'duplicate key' in error_message:
                return jsonify({
                    'error': 'Employee with this email or employee ID already exists.',
                    'code': 'DUPLICATE_EMPLOYEE',
                    'details': str(create_error)
                }), 400
            elif 'not null' in error_message:
                return jsonify({
                    'error': 'Required field is missing or null.',
                    'code': 'NULL_CONSTRAINT_ERROR',
                    'details': str(create_error)
                }), 400
            elif 'check constraint' in error_message:
                return jsonify({
                    'error': 'Data validation failed. Please check your input values.',
                    'code': 'CHECK_CONSTRAINT_ERROR',
                    'details': str(create_error)
                }), 400
            else:
                # Return the actual error for debugging
                return jsonify({
                    'error': f'Database error: {str(create_error)}',
                    'code': 'DATABASE_ERROR',
                    'details': str(create_error)
                }), 400
        
        logger.info(f'Employee {employee.employee_id} created successfully')
        
        # Log employee creation
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for CREATE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for CREATE: {jwt_payload}")
        logger.info(f"Logging employee creation for user: {user_name} ({user_email})")
        
        log_employee_action('CREATE', employee, new_values=employee.to_dict(), user_name=user_name, user_email=user_email)
        
        log_route_success('CREATE', 'Employee', entity_id=employee.id, employee_id=employee.employee_id, email=employee.email)
        return jsonify({
            'message': 'Employee created successfully',
            'employee': employee.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'Employee', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({
            'error': 'Error creating employee',
            'code': 'CREATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('', methods=['GET'])
@jwt_required()
def get_employees():
    """Get employees with pagination, search, and filtering support - OPTIMIZED"""
    try:
        log_route_entry('GET', 'Employee', **{k: v for k, v in request.args.items()})
        # Use eager loading to prevent N+1 query problem
        from sqlalchemy.orm import joinedload, selectinload
        from sqlalchemy import func
        from database.models import Department, Designation
        
        # Get pagination parameters
        limit = request.args.get('limit', type=int)
        offset = request.args.get('offset', 0, type=int)
        
        # Check if we need total_count (only on first page request for efficiency)
        # Frontend can use hasMore = (returned_count == limit) for infinite scroll
        skip_count = request.args.get('skip_count', 'false').lower() == 'true'
        
        # Get search parameter
        search = request.args.get('search', '').strip()
        
        # Get filter parameters
        status_filter = request.args.get('status', None)
        parent_department_filter = request.args.get('parent_department', None)
        department_filter = request.args.get('department', None)
        location_filter = request.args.get('location', None)
        designation_filter = request.args.get('designation', None)
        experience_filter = request.args.get('experience', None)
        project_filter = request.args.get('project', None)
        
        # Get My Team filter parameter (direct-reports or project-teams)
        team_filter = request.args.get('team_filter', None)
        
        # Get sorting parameters
        sort_by = request.args.get('sort_by', None)
        sort_direction = request.args.get('sort_direction', 'asc').lower()
        
        # Validate sort direction
        if sort_direction not in ['asc', 'desc']:
            sort_direction = 'asc'
        
        # Map frontend sort keys to backend column names
        sort_column_map = {
            'employee_id': Employee.employee_id,
            'name': Employee.first_name,  # Will sort by first_name, can be enhanced for full name
            'designation': Employee.designation_id,  # Will need to join with Designation table
            'total_experience': Employee.total_experience,
            'parent_department': Employee.parent_department,
            'department': Employee.department_id,  # Will need to join with Department table
        }
        
        # Get current user's employee ID for team filtering
        current_user_employee_id = None
        if team_filter:
            jwt_payload = get_jwt()
            user_email = jwt_payload.get('email', '')
            if user_email:
                current_user = Employee.query.filter_by(email=user_email).first()
                if current_user:
                    current_user_employee_id = current_user.id
        
        # Check if we have any filters that require JOINs
        needs_department_join = bool(search or department_filter)
        needs_designation_join = bool(search or designation_filter)
        
        # ============================================================================
        # FAST PATH: No search/complex filters - use simple optimized query
        # ============================================================================
        if not search and not department_filter and not designation_filter:
            from sqlalchemy.orm import selectinload
            
            # Eager load based on whether we need full or list data
            if limit is not None:
                # For paginated list views - load relationships needed for to_dict_list (Phone, DOB, Employment Type, Current Experience, reporting_manager_name)
                query = Employee.query.options(
                    joinedload(Employee.department_rel),
                    joinedload(Employee.designation_rel),
                    selectinload(Employee.reporting_manager)
                )
            else:
                # For full data (no pagination) - load all relationships for to_dict()
                query = Employee.query.options(
                    joinedload(Employee.department_rel),
                    joinedload(Employee.designation_rel),
                    selectinload(Employee.reporting_manager),
                    joinedload(Employee.role)
                )
            
            # Apply simple filters directly on Employee table
            if status_filter:
                status_values = [s.strip() for s in status_filter.split(',') if s.strip()]
                if status_values:
                    query = query.filter(Employee.employee_status.in_(status_values))
            
            if parent_department_filter:
                parent_dept_values = [p.strip() for p in parent_department_filter.split(',') if p.strip()]
                if parent_dept_values:
                    query = query.filter(Employee.parent_department.in_(parent_dept_values))
            
            if location_filter:
                location_values = [l.strip() for l in location_filter.split(',') if l.strip()]
                if location_values:
                    query = query.filter(Employee.city.in_(location_values))
            
            # Experience filter
            if experience_filter:
                experience_ranges = [e.strip() for e in experience_filter.split(',') if e.strip()]
                if experience_ranges:
                    experience_conditions = []
                    for exp_range in experience_ranges:
                        if exp_range == '10+':
                            experience_conditions.append(Employee.total_experience >= 10)
                        elif '-' in exp_range:
                            parts = exp_range.split('-')
                            if len(parts) == 2:
                                try:
                                    min_exp = float(parts[0])
                                    max_exp = float(parts[1])
                                    experience_conditions.append(
                                        (Employee.total_experience >= min_exp) & 
                                        (Employee.total_experience < max_exp)
                                    )
                                except ValueError:
                                    pass
                    if experience_conditions:
                        query = query.filter(or_(*experience_conditions))
            
            # Apply project filter (filter employees by their active project allocations)
            if project_filter:
                # Accept project names (comma-separated) instead of IDs
                project_names = [p.strip() for p in project_filter.split(',') if p.strip()]
                if project_names:
                    # Look up project IDs from names
                    from database.models import Project
                    project_ids = db.session.query(Project.id).filter(
                        Project.name.in_(project_names)
                    ).subquery()
                    
                    # Find employee IDs from active allocations in selected projects
                    project_employee_ids = db.session.query(ProjectAllocation.employee_id).filter(
                        ProjectAllocation.project_id.in_(project_ids),
                        ProjectAllocation.status == 'Active'
                    ).distinct().subquery()
                    
                    # Filter employees who are allocated to the selected projects
                    query = query.filter(Employee.id.in_(project_employee_ids))
            
            # Apply My Team filter (direct-reports or project-teams)
            if team_filter and current_user_employee_id:
                if team_filter == 'direct-reports':
                    # Filter employees who report to current user
                    query = query.filter(Employee.reporting_manager_id == current_user_employee_id)
                elif team_filter == 'project-teams':
                    # Find projects where current user is project manager
                    managed_project_ids = db.session.query(Project.id).filter(
                        Project.project_manager_id == current_user_employee_id
                    ).subquery()
                    
                    # Find employee IDs from active allocations in those projects
                    team_employee_ids = db.session.query(ProjectAllocation.employee_id).filter(
                        ProjectAllocation.project_id.in_(managed_project_ids),
                        ProjectAllocation.status == 'Active'
                    ).distinct().subquery()
                    
                    # Filter employees who are in the project teams
                    query = query.filter(Employee.id.in_(team_employee_ids))
            
            # Apply sorting
            if sort_by and sort_by in sort_column_map:
                if sort_by == 'name':
                    # Sort by concatenated first_name and last_name
                    name_expr = func.concat(
                        func.coalesce(Employee.first_name, ''),
                        ' ',
                        func.coalesce(Employee.last_name, '')
                    )
                    if sort_direction == 'desc':
                        query = query.order_by(name_expr.desc())
                    else:
                        query = query.order_by(name_expr.asc())
                elif sort_by == 'department':
                    # Sort by department name (alphabetically), not department_id
                    query = query.outerjoin(
                        Department, Employee.department_id == Department.department_id
                    )
                    if sort_direction == 'desc':
                        query = query.order_by(Department.department_name.desc())
                    else:
                        query = query.order_by(Department.department_name.asc())
                elif sort_by == 'designation':
                    # Sort by designation name (alphabetically)
                    query = query.outerjoin(
                        Designation, Employee.designation_id == Designation.designation_id
                    )
                    if sort_direction == 'desc':
                        query = query.order_by(Designation.designation_name.desc())
                    else:
                        query = query.order_by(Designation.designation_name.asc())
                elif sort_by == 'employee_id':
                    # Natural sort for employee_id: sort by prefix first, then numeric part
                    # This handles mixed formats like SQSHFT0179, AQSHFT0199, INTO200 correctly
                    # Extract prefix (non-numeric part) and numeric part separately
                    prefix_part = func.regexp_replace(Employee.employee_id, '[0-9]', '', 'g')
                    numeric_part = cast(
                        func.coalesce(
                            func.nullif(
                                func.regexp_replace(Employee.employee_id, '[^0-9]', '', 'g'),
                                ''
                            ),
                            '0'
                        ),
                        Integer
                    )
                    if sort_direction == 'desc':
                        query = query.order_by(prefix_part.desc(), numeric_part.desc(), Employee.employee_id.desc())
                    else:
                        query = query.order_by(prefix_part.asc(), numeric_part.asc(), Employee.employee_id.asc())
                else:
                    # Use mapped column for other fields
                    sort_column = sort_column_map[sort_by]
                    if sort_direction == 'desc':
                        query = query.order_by(sort_column.desc())
                    else:
                        query = query.order_by(sort_column.asc())
                # Add ID as secondary sort for consistent pagination
                query = query.order_by(Employee.id)
            else:
                # Default order by ID for consistent pagination
                query = query.order_by(Employee.id)
            
            # Get total count only if not skipping (first page) and limit is specified
            total_count = None
            if limit is not None and not skip_count and offset == 0:
                # Simple count query - very fast
                total_count = query.count()
            
            # Apply pagination
            if limit is not None:
                employees = query.offset(offset).limit(limit).all()
                # Use lightweight serialization for paginated list views
                employees_data = [employee.to_dict_list() for employee in employees]
            else:
                employees = query.all()
                # Use full serialization when no pagination (for context/full data needs)
                employees_data = [employee.to_dict() for employee in employees]
            
            return jsonify({
                'employees': employees_data,
                'total': len(employees),
                'total_count': total_count if total_count is not None else len(employees),
                'offset': offset,
                'limit': limit,
                'has_more': len(employees) == limit if limit else False
            })
        
        # ============================================================================
        # FULL PATH: Search/complex filters - use JOINs but optimized
        # ============================================================================
        from sqlalchemy.orm import selectinload
        
        # Eager load based on whether we need full or list data
        if limit is not None:
            # For paginated list views - load relationships needed for to_dict_list (Phone, DOB, Employment Type, Current Experience, reporting_manager_name)
            query = Employee.query.options(
                joinedload(Employee.department_rel),
                joinedload(Employee.designation_rel),
                selectinload(Employee.reporting_manager)
            )
        else:
            # For full data (no pagination) - load all relationships for to_dict()
            query = Employee.query.options(
                joinedload(Employee.department_rel),
                joinedload(Employee.designation_rel),
                selectinload(Employee.reporting_manager),
                joinedload(Employee.role)
            )
        
        # Add JOINs only when needed
        if needs_department_join:
            query = query.outerjoin(
                Department, Employee.department_id == Department.department_id
            )
        if needs_designation_join:
            query = query.outerjoin(
                Designation, Employee.designation_id == Designation.designation_id
            )
        
        # Apply search filter (search across multiple fields)
        if search:
            search_term = f'%{search}%'
            search_conditions = [
                Employee.first_name.ilike(search_term),
                Employee.last_name.ilike(search_term),
                Employee.email.ilike(search_term),
                Employee.employee_id.ilike(search_term),
                Employee.city.ilike(search_term),
                Employee.parent_department.ilike(search_term),
            ]
            
            # Add search in related tables only if joined
            if needs_department_join:
                search_conditions.append(Department.department_name.ilike(search_term))
            if needs_designation_join:
                search_conditions.append(Designation.designation_name.ilike(search_term))
            
            # Full name search
            search_conditions.append(
                func.concat(
                    func.coalesce(Employee.first_name, ''), 
                    ' ', 
                    func.coalesce(Employee.last_name, '')
                ).ilike(search_term)
            )
            
            query = query.filter(or_(*search_conditions))
        
        # Apply status filter
        if status_filter:
            status_values = [s.strip() for s in status_filter.split(',') if s.strip()]
            if status_values:
                query = query.filter(Employee.employee_status.in_(status_values))
        
        # Apply parent department filter
        if parent_department_filter:
            parent_dept_values = [p.strip() for p in parent_department_filter.split(',') if p.strip()]
            if parent_dept_values:
                query = query.filter(Employee.parent_department.in_(parent_dept_values))
        
        # Apply department filter
        if department_filter:
            dept_values = [d.strip() for d in department_filter.split(',') if d.strip()]
            if dept_values:
                query = query.filter(Department.department_name.in_(dept_values))
        
        # Apply location filter
        if location_filter:
            location_values = [l.strip() for l in location_filter.split(',') if l.strip()]
            if location_values:
                query = query.filter(Employee.city.in_(location_values))
        
        # Apply designation filter
        if designation_filter:
            designation_values = [d.strip() for d in designation_filter.split(',') if d.strip()]
            if designation_values:
                query = query.filter(Designation.designation_name.in_(designation_values))
        
        # Apply experience filter
        if experience_filter:
            experience_ranges = [e.strip() for e in experience_filter.split(',') if e.strip()]
            if experience_ranges:
                experience_conditions = []
                for exp_range in experience_ranges:
                    if exp_range == '10+':
                        experience_conditions.append(Employee.total_experience >= 10)
                    elif '-' in exp_range:
                        parts = exp_range.split('-')
                        if len(parts) == 2:
                            try:
                                min_exp = float(parts[0])
                                max_exp = float(parts[1])
                                experience_conditions.append(
                                    (Employee.total_experience >= min_exp) & 
                                    (Employee.total_experience < max_exp)
                                )
                            except ValueError:
                                pass
                if experience_conditions:
                    query = query.filter(or_(*experience_conditions))
        
        # Apply project filter (filter employees by their active project allocations)
        if project_filter:
            # Accept project names (comma-separated) instead of IDs
            project_names = [p.strip() for p in project_filter.split(',') if p.strip()]
            if project_names:
                # Look up project IDs from names
                from database.models import Project
                project_ids = db.session.query(Project.id).filter(
                    Project.name.in_(project_names)
                ).subquery()
                
                # Find employee IDs from active allocations in selected projects
                project_employee_ids = db.session.query(ProjectAllocation.employee_id).filter(
                    ProjectAllocation.project_id.in_(project_ids),
                    ProjectAllocation.status == 'Active'
                ).distinct().subquery()
                
                # Filter employees who are allocated to the selected projects
                query = query.filter(Employee.id.in_(project_employee_ids))
        
        # Apply My Team filter (direct-reports or project-teams)
        if team_filter and current_user_employee_id:
            if team_filter == 'direct-reports':
                # Filter employees who report to current user
                query = query.filter(Employee.reporting_manager_id == current_user_employee_id)
            elif team_filter == 'project-teams':
                # Find projects where current user is project manager
                managed_project_ids = db.session.query(Project.id).filter(
                    Project.project_manager_id == current_user_employee_id
                ).subquery()
                
                # Find employee IDs from active allocations in those projects
                team_employee_ids = db.session.query(ProjectAllocation.employee_id).filter(
                    ProjectAllocation.project_id.in_(managed_project_ids),
                    ProjectAllocation.status == 'Active'
                ).distinct().subquery()
                
                # Filter employees who are in the project teams
                query = query.filter(Employee.id.in_(team_employee_ids))
        
        # Apply sorting
        if sort_by and sort_by in sort_column_map:
            sort_column = sort_column_map[sort_by]
            
            # Handle special cases that require joins or expressions
            if sort_by == 'name':
                # Sort by concatenated first_name and last_name
                name_expr = func.concat(
                    func.coalesce(Employee.first_name, ''),
                    ' ',
                    func.coalesce(Employee.last_name, '')
                )
                if sort_direction == 'desc':
                    query = query.order_by(name_expr.desc())
                else:
                    query = query.order_by(name_expr.asc())
                # Add ID as secondary sort for consistent pagination
                query = query.order_by(Employee.id)
            elif sort_by == 'employee_id':
                # Natural sort for employee_id: sort by prefix first, then numeric part
                # This handles mixed formats like SQSHFT0179, AQSHFT0199, INTO200 correctly
                # Extract prefix (non-numeric part) and numeric part separately
                prefix_part = func.regexp_replace(Employee.employee_id, '[0-9]', '', 'g')
                numeric_part = cast(
                    func.coalesce(
                        func.nullif(
                            func.regexp_replace(Employee.employee_id, '[^0-9]', '', 'g'),
                            ''
                        ),
                        '0'
                    ),
                    Integer
                )
                if sort_direction == 'desc':
                    query = query.order_by(prefix_part.desc(), numeric_part.desc(), Employee.employee_id.desc())
                else:
                    query = query.order_by(prefix_part.asc(), numeric_part.asc(), Employee.employee_id.asc())
            elif sort_by == 'designation':
                # Ensure Designation join exists
                if not needs_designation_join:
                    query = query.outerjoin(
                        Designation, Employee.designation_id == Designation.designation_id
                    )
                if sort_direction == 'desc':
                    query = query.order_by(Designation.designation_name.desc())
                else:
                    query = query.order_by(Designation.designation_name.asc())
                # Add ID as secondary sort for consistent pagination
                query = query.order_by(Employee.id)
            elif sort_by == 'department':
                # Ensure Department join exists
                if not needs_department_join:
                    query = query.outerjoin(
                        Department, Employee.department_id == Department.department_id
                    )
                if sort_direction == 'desc':
                    query = query.order_by(Department.department_name.desc())
                else:
                    query = query.order_by(Department.department_name.asc())
                # Add ID as secondary sort for consistent pagination
                query = query.order_by(Employee.id)
            else:
                # Standard column sorting
                if sort_direction == 'desc':
                    query = query.order_by(sort_column.desc())
                else:
                    query = query.order_by(sort_column.asc())
                # Add ID as secondary sort for consistent pagination
                query = query.order_by(Employee.id)
        else:
            # Default order by ID for consistent pagination
            query = query.order_by(Employee.id)
        
        # Get total count only on first page (offset=0) for efficiency
        total_count = None
        if limit is not None and not skip_count and offset == 0:
            # Optimized count query
            count_query = db.session.query(func.count(distinct(Employee.id)))
            
            # Apply same filters to count query (reuse filter conditions)
            if needs_department_join:
                count_query = count_query.select_from(Employee).outerjoin(
                    Department, Employee.department_id == Department.department_id
                )
            if needs_designation_join:
                if not needs_department_join:
                    count_query = count_query.select_from(Employee)
                count_query = count_query.outerjoin(
                    Designation, Employee.designation_id == Designation.designation_id
                )
            
            # Re-apply filters to count query
            if search:
                search_term = f'%{search}%'
                search_conditions = [
                    Employee.first_name.ilike(search_term),
                    Employee.last_name.ilike(search_term),
                    Employee.email.ilike(search_term),
                    Employee.employee_id.ilike(search_term),
                    Employee.city.ilike(search_term),
                    Employee.parent_department.ilike(search_term),
                ]
                if needs_department_join:
                    search_conditions.append(Department.department_name.ilike(search_term))
                if needs_designation_join:
                    search_conditions.append(Designation.designation_name.ilike(search_term))
                search_conditions.append(
                    func.concat(func.coalesce(Employee.first_name, ''), ' ', func.coalesce(Employee.last_name, '')).ilike(search_term)
                )
                count_query = count_query.filter(or_(*search_conditions))
            
            if status_filter:
                status_values = [s.strip() for s in status_filter.split(',') if s.strip()]
                if status_values:
                    count_query = count_query.filter(Employee.employee_status.in_(status_values))
            
            total_count = count_query.scalar()
        
        # Apply pagination with DISTINCT
        # Note: order_by is already applied above, so we don't need to add it again
        if limit is not None:
            employees = query.distinct(Employee.id).offset(offset).limit(limit).all()
            # Use lightweight serialization for paginated list views
            employees_data = [employee.to_dict_list() for employee in employees]
        else:
            employees = query.distinct(Employee.id).all()
            # Use full serialization when no pagination (for context/full data needs)
            employees_data = [employee.to_dict() for employee in employees]
        
        log_route_success('GET', 'Employee', total_count=total_count, returned_count=len(employees), offset=offset, limit=limit)
        return jsonify({
            'employees': employees_data,
            'total': len(employees),
            'total_count': total_count if total_count is not None else len(employees),
            'offset': offset,
            'limit': limit,
            'has_more': len(employees) == limit if limit else False
        })
    except Exception as e:
        log_route_error('GET', 'Employee', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching employees',
            'code': 'FETCH_ERROR',
            'details': str(e)
        }), 500

@employee_bp.route('/count', methods=['GET'])
@jwt_required()
def get_employees_count():
    """Get total employee count (all statuses) - lightweight, for workforce page fixed total"""
    try:
        count = Employee.query.count()
        return jsonify({'count': count}), 200
    except Exception as e:
        logger.error(f'Error fetching employee count: {str(e)}')
        return jsonify({'error': 'Error fetching count', 'count': 0}), 500

@employee_bp.route('/me', methods=['GET'])
@jwt_required()
def get_current_user_employee():
    """Get current user's employee ID by JWT email - lightweight, no /employees fetch needed"""
    try:
        jwt_payload = get_jwt()
        user_email = jwt_payload.get('email') or get_jwt_identity()
        if not user_email:
            return jsonify({'id': None, 'employee_id': None}), 200
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({'id': None, 'employee_id': None}), 200
        return jsonify({'id': employee.id, 'employee_id': employee.employee_id}), 200
    except Exception as e:
        logger.error(f'Error fetching current user employee: {str(e)}')
        return jsonify({'id': None, 'employee_id': None}), 200


@employee_bp.route('/<int:employee_id>', methods=['GET'])
@jwt_required()
def get_employee(employee_id):
    """Get a specific employee by ID"""
    try:
        log_route_entry('GET', 'Employee', entity_id=employee_id)
        # Use eager loading to prevent N+1 query problem
        from sqlalchemy.orm import joinedload, selectinload
        employee = Employee.query.options(
            joinedload(Employee.department_rel),
            joinedload(Employee.designation_rel),
            # Use selectinload for self-referential relationship
            selectinload(Employee.reporting_manager),
            joinedload(Employee.role)
        ).get_or_404(employee_id)
        log_route_success('GET', 'Employee', entity_id=employee_id)
        return jsonify({
            'employee': employee.to_dict()
        })
    except Exception as e:
        log_route_error('GET', 'Employee', error_message=str(e), error_code='EMPLOYEE_NOT_FOUND', entity_id=employee_id, exception=e)
        return jsonify({
            'error': 'Employee not found',
            'code': 'EMPLOYEE_NOT_FOUND',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 404

@employee_bp.route('/roles', methods=['GET'])
@jwt_required()
def get_employee_roles():
    """Get unique employee roles/designations"""
    try:
        # Check cache first (5 minute TTL)
        import time
        cache_key = 'employee_roles'
        if cache_key in _filter_cache:
            cached_data, cached_time = _filter_cache[cache_key]
            if time.time() - cached_time < _cache_ttl:
                logger.info('Returning cached employee roles')
                return jsonify(cached_data)
        
        log_route_entry('GET', 'EmployeeRole')
        # Get unique designations from designations table
        from database.models import Designation
        designations = Designation.query.all()
        
        # Extract designation names and sort them
        role_list = sorted([desig.designation_name for desig in designations if desig.designation_name])
        
        log_route_success('GET', 'EmployeeRole', total_count=len(role_list))
        return jsonify({
            'roles': role_list,
            'total': len(role_list)
        })
        
        # Cache the result
        _filter_cache[cache_key] = (result, time.time())
        
        logger.info(f'Fetched {len(role_list)} employee roles successfully')
        
        return jsonify(result)
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'Error fetching employee roles: {str(e)}')
        logger.error(f'Traceback: {error_trace}')
        log_route_error('GET', 'EmployeeRole', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching employee roles',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('/minimal', methods=['GET'])
@jwt_required()
def get_employees_minimal():
    """Get employees with minimal fields - for manager dropdowns and form cascading (CreateEmployee, etc.)"""
    try:
        from sqlalchemy.orm import joinedload
        from database.models import Designation, Department
        
        # Query employees with designation and department joins for cascading
        employees = Employee.query.options(
            joinedload(Employee.designation_rel),
            joinedload(Employee.department_rel)
        ).filter(Employee.employee_status != 'Inactive').all()
        
        # Return fields needed for manager dropdown + cascading (parent_department, department)
        employees_data = []
        for employee in employees:
            designation_name = employee.designation_rel.designation_name if employee.designation_rel else None
            department_name = employee.department_rel.department_name if employee.department_rel else None
            employees_data.append({
                'id': employee.id,
                'employee_id': employee.employee_id,
                'email': employee.email,
                'first_name': employee.first_name,
                'last_name': employee.last_name,
                'designation': designation_name,
                'parent_department': employee.parent_department,
                'department': department_name
            })
        
        return jsonify({
            'employees': employees_data,
            'total': len(employees_data)
        })
    except Exception as e:
        logger.error(f'Error fetching minimal employees: {str(e)}')
        import traceback
        logger.error(f'Traceback: {traceback.format_exc()}')
        return jsonify({
            'error': 'Error fetching employees',
            'code': 'FETCH_ERROR',
            'details': str(e)
        }), 500

@employee_bp.route('/brief', methods=['GET'])
@jwt_required()
def get_employees_brief():
    """Get employees with brief fields (id, employee_id, first_name, last_name, designation, department, city) - OPTIMIZED for Skills Matrix"""
    try:
        from sqlalchemy.orm import joinedload
        from database.models import Designation, Department
        
        # Query employees with designation and department joins
        employees = Employee.query.options(
            joinedload(Employee.designation_rel),
            joinedload(Employee.department_rel)
        ).filter(Employee.employee_status != 'Inactive').all()
        
        # Return only required fields for Skills Matrix
        employees_data = []
        for employee in employees:
            designation_name = employee.designation_rel.designation_name if employee.designation_rel else None
            department_name = employee.department_rel.department_name if employee.department_rel else None
            # Use city as location (location column was removed, using city instead)
            location_value = employee.city or employee.work_location_state
            employees_data.append({
                'id': employee.id,
                'employee_id': employee.employee_id,
                'first_name': employee.first_name,
                'last_name': employee.last_name,
                'designation': designation_name,
                'department': department_name,
                'city': employee.city,
                'location': location_value,
                'employee_status': employee.employee_status
            })
        
        return jsonify({
            'employees': employees_data,
            'total': len(employees_data)
        })
    except Exception as e:
        logger.error(f'Error fetching brief employees: {str(e)}')
        import traceback
        logger.error(f'Traceback: {traceback.format_exc()}')
        return jsonify({
            'error': 'Error fetching employees',
            'code': 'FETCH_ERROR',
            'details': str(e)
        }), 500

@employee_bp.route('/filter-cascading', methods=['GET'])
@jwt_required()
def get_filter_cascading():
    """Get parent_department -> department -> role cascading mapping for filter dropdowns"""
    try:
        from database.models import Department, Designation
        import time
        
        cache_key = 'filter_cascading'
        if cache_key in _filter_cache:
            cached_data, cached_time = _filter_cache[cache_key]
            if time.time() - cached_time < _cache_ttl:
                return jsonify(cached_data)
        
        # Build parent_department -> [departments] from employees (parent_department + department_id -> Department.name)
        parent_dept_departments = {}
        parent_dept_roles = {}
        dept_roles = {}
        
        # Query 1: Get all employees for department_roles mapping (no parent_department filter)
        all_query = db.session.query(
            Department.department_name,
            Designation.designation_name
        ).select_from(Employee
        ).outerjoin(Department, Employee.department_id == Department.department_id
        ).outerjoin(Designation, Employee.designation_id == Designation.designation_id
        ).distinct().all()
        
        # Build department -> roles mapping from all employees
        for dept_name, role_name in all_query:
            if dept_name:
                if dept_name not in dept_roles:
                    dept_roles[dept_name] = set()
                if role_name:
                    dept_roles[dept_name].add(role_name)
        
        # Query 2: Get employees with parent_department for parent_department mappings
        parent_query = db.session.query(
            Employee.parent_department,
            Department.department_name,
            Designation.designation_name
        ).outerjoin(Department, Employee.department_id == Department.department_id
        ).outerjoin(Designation, Employee.designation_id == Designation.designation_id
        ).filter(
            Employee.parent_department.isnot(None),
            Employee.parent_department != ''
        ).distinct().all()
        
        for parent_dept, dept_name, role_name in parent_query:
            if not parent_dept:
                continue
            # parent_department -> departments
            if parent_dept not in parent_dept_departments:
                parent_dept_departments[parent_dept] = set()
            if dept_name:
                parent_dept_departments[parent_dept].add(dept_name)
            # parent_department -> roles
            if parent_dept not in parent_dept_roles:
                parent_dept_roles[parent_dept] = set()
            if role_name:
                parent_dept_roles[parent_dept].add(role_name)
        
        # Convert sets to sorted lists
        result = {
            'parent_department_departments': {k: sorted(list(v), key=str.lower) for k, v in parent_dept_departments.items()},
            'parent_department_roles': {k: sorted(list(v), key=str.lower) for k, v in parent_dept_roles.items()},
            'department_roles': {k: sorted(list(v), key=str.lower) for k, v in dept_roles.items()}
        }
        _filter_cache[cache_key] = (result, time.time())
        return jsonify(result)
    except Exception as e:
        logger.error(f'Error fetching filter cascading: {str(e)}')
        return jsonify({
            'error': 'Error fetching filter cascading',
            'parent_department_departments': {},
            'parent_department_roles': {},
            'department_roles': {}
        }), 500

@employee_bp.route('/filter-options', methods=['GET'])
@jwt_required()
def get_employee_filter_options():
    """Get minimal employee data (only filter-related fields) for fast filter option loading"""
    try:
        # Check cache first (5 minute TTL)
        import time
        cache_key = 'employees_minimal'
        if cache_key in _filter_cache:
            cached_data, cached_time = _filter_cache[cache_key]
            if time.time() - cached_time < _cache_ttl:
                logger.info('Returning cached minimal employee filter options')
                return jsonify(cached_data)
        
        # OPTIMIZATION: Use separate DISTINCT queries at database level instead of fetching all rows
        # This is much faster for large datasets as the database handles deduplication
        
        # Get unique parent departments (database-level DISTINCT)
        parent_dept_results = db.session.query(
            Employee.parent_department
        ).filter(
            Employee.parent_department.isnot(None),
            Employee.parent_department != ''
        ).distinct().all()
        parent_departments = sorted([dept[0] for dept in parent_dept_results if dept[0]], key=str.lower)
        
        # Get unique locations (database-level DISTINCT)
        location_results = db.session.query(
            Employee.city
        ).filter(
            Employee.city.isnot(None),
            Employee.city != ''
        ).distinct().all()
        locations = sorted([loc[0] for loc in location_results if loc[0]], key=str.lower)
        
        # Get unique statuses (database-level DISTINCT)
        status_results = db.session.query(
            Employee.employee_status
        ).filter(
            Employee.employee_status.isnot(None),
            Employee.employee_status != ''
        ).distinct().all()
        statuses = sorted([status[0] for status in status_results if status[0]], key=str.lower)
        
        result = {
            'parent_departments': parent_departments,
            'locations': locations,
            'statuses': statuses
        }
        
        # Cache the result
        _filter_cache[cache_key] = (result, time.time())
        
        logger.info(f'Fetched minimal employee filter options: {len(parent_departments)} parent departments, {len(locations)} locations, {len(statuses)} statuses')
        
        return jsonify(result)
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'Error fetching minimal employees: {str(e)}')
        logger.error(f'Traceback: {error_trace}')
        return jsonify({
            'error': 'Error fetching employee filter options',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('/locations', methods=['GET'])
@jwt_required()
def get_work_locations():
    """Get unique work locations from city field with work_location_state fallback"""
    try:
        log_route_entry('GET', 'WorkLocation')
        # Get unique work locations from employees table, prioritizing city field
        # First try to get from city field
        city_locations = db.session.query(Employee.city).filter(
            Employee.city.isnot(None),
            Employee.city != ''
        ).distinct().all()
        
        # If no city locations found, fallback to work_location_state
        if not city_locations:
            fallback_locations = db.session.query(Employee.work_location_state).filter(
                Employee.work_location_state.isnot(None),
                Employee.work_location_state != ''
            ).distinct().all()
            location_list = sorted([location[0] for location in fallback_locations if location[0]], key=str.lower)
        else:
            location_list = sorted([location[0] for location in city_locations if location[0]], key=str.lower)
        
        log_route_success('GET', 'WorkLocation', total_count=len(location_list))
        return jsonify({
            'locations': location_list,
            'total': len(location_list)
        })
    except Exception as e:
        log_route_error('GET', 'WorkLocation', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching work locations',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('/<int:employee_id>', methods=['PUT'])
@jwt_required()
@require_permission('workforce-employees-edit')
def update_employee(employee_id):
    """Update an employee"""
    try:
        log_route_entry('UPDATE', 'Employee', entity_id=employee_id, **request.get_json() if request.get_json() else {})
        employee = Employee.query.get_or_404(employee_id)
        data = request.get_json()
        
        if not data:
            log_route_error('UPDATE', 'Employee', error_message='No data provided', error_code='NO_DATA', entity_id=employee_id)
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Handle department: accept department name, resolve to department_id
        if 'department' in data and data.get('department'):
            from database.models import Department
            # Try to find existing department by name
            existing_dept = Department.query.filter_by(department_name=data['department']).first()
            if existing_dept:
                data['department_id'] = existing_dept.department_id
            else:
                # Create new department if it doesn't exist
                new_dept = Department(department_name=data['department'])
                db.session.add(new_dept)
                db.session.flush()
                data['department_id'] = new_dept.department_id
            
            # Remove department string from data
            data.pop('department', None)
        elif 'department_id' in data:
            # Validate department_id exists
            from database.models import Department
            if data['department_id']:
                dept = Department.query.get(data['department_id'])
                if not dept:
                    return jsonify({
                        'error': f'Invalid department_id: {data["department_id"]}',
                        'code': 'INVALID_DEPARTMENT_ID'
                    }), 400
            # Remove department string if provided
            data.pop('department', None)
        
        # Handle designation: accept designation name, resolve to designation_id
        if 'designation' in data and data.get('designation'):
            from database.models import Designation
            from sqlalchemy import func
            # Try to find existing designation by name (case-insensitive)
            existing_desig = Designation.query.filter(
                func.lower(func.trim(Designation.designation_name)) == func.lower(func.trim(data['designation']))
            ).first()
            if existing_desig:
                data['designation_id'] = existing_desig.designation_id
            else:
                # Create new designation if it doesn't exist
                new_desig = Designation(designation_name=data['designation'].strip())
                db.session.add(new_desig)
                db.session.flush()
                data['designation_id'] = new_desig.designation_id
            
            # Remove designation string from data
            data.pop('designation', None)
        elif 'designation_id' in data:
            # Validate designation_id exists
            from database.models import Designation
            if data['designation_id']:
                desig = Designation.query.get(data['designation_id'])
                if not desig:
                    return jsonify({
                        'error': f'Invalid designation_id: {data["designation_id"]}',
                        'code': 'INVALID_DESIGNATION_ID'
                    }), 400
            # Remove designation string if provided
            data.pop('designation', None)
        
        # Handle reporting_manager: accept reporting_manager_name or reporting_manager_id
        if 'reporting_manager_name' in data and data.get('reporting_manager_name') and not data.get('reporting_manager_id'):
            # Try to find manager by name
            manager_name = data['reporting_manager_name'].strip()
            manager = None
            
            # Strategy 1: Try exact match with full name
            name_parts = manager_name.split()
            if len(name_parts) >= 2:
                first_name = name_parts[0]
                last_name = ' '.join(name_parts[1:])
                manager = Employee.query.filter_by(
                    first_name=first_name,
                    last_name=last_name
                ).first()
            
            # Strategy 2: Try case-insensitive match
            if not manager:
                manager = Employee.query.filter(
                    db.func.lower(Employee.first_name + ' ' + Employee.last_name) == db.func.lower(manager_name)
                ).first()
            
            # Strategy 3: Try matching by employee_id
            if not manager:
                manager = Employee.query.filter_by(employee_id=manager_name).first()
            
            if manager:
                data['reporting_manager_id'] = manager.id
            else:
                return jsonify({
                    'error': f'Reporting manager "{manager_name}" not found',
                    'code': 'MANAGER_NOT_FOUND'
                }), 400
            
            # Remove reporting_manager_name string from data
            data.pop('reporting_manager_name', None)
        elif 'reporting_manager_id' in data:
            # Validate reporting_manager_id exists
            if data['reporting_manager_id']:
                try:
                    data['reporting_manager_id'] = int(data['reporting_manager_id'])
                    manager = Employee.query.get(data['reporting_manager_id'])
                    if not manager:
                        return jsonify({
                            'error': f'Invalid reporting_manager_id: {data["reporting_manager_id"]}',
                            'code': 'INVALID_MANAGER_ID'
                        }), 400
                except (ValueError, TypeError):
                    return jsonify({
                        'error': 'Invalid reporting_manager_id. Must be a valid integer',
                        'code': 'INVALID_MANAGER_ID'
                    }), 400
            # Remove reporting_manager_name string if provided
            data.pop('reporting_manager_name', None)
        
        # Store old values for audit log
        old_values = {}
        for field in data.keys():
            if hasattr(employee, field) and field != 'id':
                old_values[field] = getattr(employee, field)
        
        # Update employee fields
        logger.info(f'Updating employee {employee_id} with data: {data}')
        for field, value in data.items():
            if hasattr(employee, field) and field != 'id':
                old_value = getattr(employee, field)
                # Handle empty strings by converting to None for nullable fields
                if value == '' and field in ['date_of_birth', 'date_of_joining', 'reporting_manager_id', 'department_id']:
                    value = None
                setattr(employee, field, value)
                logger.info(f'Updated {field}: {old_value} -> {value}')
        
        db.session.commit()
        logger.info(f'Employee {employee_id} updated successfully')
        logger.warning(f'Employee {employee_id} updated successfully')
        logger.error(f'Employee {employee_id} updated successfully')

        print(f'Employee {employee_id} updated successfully')
        
        # Log employee update
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity: {current_user_identity}")
        print(f"Current user identity: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload: {jwt_payload}")
        logger.info(f"Logging employee edit for user: {user_name} ({user_email})")
        
        log_employee_action('EDIT', employee, old_values=old_values, new_values=data, user_name=user_name, user_email=user_email)
        
        log_route_success('UPDATE', 'Employee', entity_id=employee_id)
        return jsonify({
            'message': 'Employee updated successfully',
            'employee': employee.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('UPDATE', 'Employee', error_message=str(e), error_code='UPDATE_ERROR', entity_id=employee_id, exception=e)
        return jsonify({
            'error': 'Error updating employee',
            'code': 'UPDATE_ERROR',
            'details': str(e),
            'traceback': traceback.format_exc() if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('/<int:employee_id>', methods=['DELETE'])
@jwt_required()
@require_permission('workforce-employees-delete')
def delete_employee(employee_id):
    """Delete an employee"""
    try:
        log_route_entry('DELETE', 'Employee', entity_id=employee_id)
        employee = Employee.query.get_or_404(employee_id)
        
        # Store employee info for logging
        employee_name = f"{employee.first_name} {employee.last_name}"
        employee_data = employee.to_dict()
        
        # Import related models
        from database.models import (
            ProjectAllocation, EmployeeSkill, Project, 
            KRAAssignment, EmployeeHierarchy, Certificate, EmployeeCertificate,
            Goal
        )
        
        # Delete related records first to avoid foreign key constraint violations
        # Use savepoints to handle errors gracefully without losing previous work
        
        def safe_delete_operation(operation_func, operation_name):
            """Execute a delete operation with savepoint for error handling"""
            savepoint = db.session.begin_nested()  # Create a savepoint
            try:
                operation_func()
                savepoint.commit()  # Commit the savepoint
            except Exception as e:
                savepoint.rollback()  # Rollback only this operation
                error_str = str(e)
                # Check if it's a "table doesn't exist" error
                if '42P01' in error_str or 'does not exist' in error_str.lower():
                    logger.warning(f'Table not found during {operation_name}, skipping...')
                else:
                    logger.warning(f'Error during {operation_name}: {str(e)}')
        
        # Delete project allocations
        safe_delete_operation(
            lambda: [db.session.delete(a) for a in ProjectAllocation.query.filter_by(employee_id=employee_id).all()],
            'project allocations deletion'
        )
        
        # Delete employee skills
        safe_delete_operation(
            lambda: [db.session.delete(s) for s in EmployeeSkill.query.filter_by(emp_id=employee_id).all()],
            'employee skills deletion'
        )
        
        # Delete KRA assignments
        safe_delete_operation(
            lambda: [db.session.delete(a) for a in KRAAssignment.query.filter_by(employee_id=employee_id).all()],
            'KRA assignments deletion'
        )
        
        # Note: OverallKRAAllocation table has been eliminated - no longer needed
        
        # Delete goals
        safe_delete_operation(
            lambda: [db.session.delete(g) for g in Goal.query.filter_by(employee_id=employee_id).all()],
            'goals deletion'
        )
        
        # Delete employee hierarchy records (both as manager and as employee)
        # This preserves hierarchy integrity by removing the relationships
        safe_delete_operation(
            lambda: [db.session.delete(h) for h in EmployeeHierarchy.query.filter(
                or_(EmployeeHierarchy.manager_id == employee_id, EmployeeHierarchy.employee_id == employee_id)
            ).all()],
            'employee hierarchy deletion'
        )
        
        # Delete employee certificates
        safe_delete_operation(
            lambda: [db.session.delete(c) for c in EmployeeCertificate.query.filter_by(emp_id=employee_id).all()],
            'employee certificates deletion'
        )
        
        # Delete certificates
        safe_delete_operation(
            lambda: [db.session.delete(c) for c in Certificate.query.filter_by(emp_id=employee_id).all()],
            'certificates deletion'
        )
        
        # Update projects where this employee is the project manager
        safe_delete_operation(
            lambda: [setattr(p, 'project_manager_id', None) for p in Project.query.filter_by(project_manager_id=employee_id).all()],
            'projects update'
        )
        
        # Update other employees who have this employee as their project manager
        safe_delete_operation(
            lambda: [setattr(e, 'project_manager_id', None) for e in Employee.query.filter_by(project_manager_id=employee_id).all()],
            'employee project managers update'
        )
        
        # Update employees who have this employee as their reporting manager
        # Set their reporting_manager_id to None before deleting the manager
        try:
            subordinates = Employee.query.filter(
                Employee.reporting_manager_id == employee_id
            ).all()
            for subordinate in subordinates:
                subordinate.reporting_manager_id = None
            if subordinates:
                logger.info(f'Updated {len(subordinates)} subordinates to remove reporting manager relationship')
        except Exception as e:
            logger.warning(f'Error updating subordinates reporting manager: {str(e)}')
        
        # Commit all changes before deleting the employee to avoid relationship loading issues
        try:
            db.session.commit()
        except Exception as e:
            logger.warning(f'Error committing before employee deletion: {str(e)}')
            db.session.rollback()
        
        # Re-fetch the employee to get a fresh instance without loaded relationships
        # This prevents SQLAlchemy from trying to lazy-load the employee_hierarchy relationship
        employee = Employee.query.get(employee_id)
        if not employee:
            return jsonify({
                'error': 'Employee not found',
                'code': 'NOT_FOUND'
            }), 404
        
        # Delete the employee using raw SQL to avoid relationship loading issues
        # This bypasses SQLAlchemy's relationship checking
        try:
            from sqlalchemy import text
            db.session.execute(text('DELETE FROM employees WHERE id = :id'), {'id': employee_id})
            db.session.commit()
        except Exception as e:
            # Fallback to ORM delete if raw SQL fails
            logger.warning(f'Raw SQL delete failed, trying ORM delete: {str(e)}')
            db.session.rollback()
            # Expire all to clear any cached relationships
            db.session.expire_all()
            employee = Employee.query.get(employee_id)
            if employee:
                db.session.delete(employee)
                db.session.commit()
            else:
                return jsonify({
                    'error': 'Employee not found',
                    'code': 'NOT_FOUND'
                }), 404
        
        logger.info(f'Employee {employee_id} ({employee_name}) deleted successfully')
        
        # Log employee deletion
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for DELETE: {jwt_payload}")
        logger.info(f"Logging employee deletion for user: {user_name} ({user_email})")
        
        log_employee_action('DELETE', None, old_values=employee_data, user_name=user_name, user_email=user_email)
        
        log_route_success('DELETE', 'Employee', entity_id=employee_id, employee_name=employee_name)
        return jsonify({
            'message': 'Employee deleted successfully',
            'deleted_employee_id': employee_id
        })
        
    except Exception as e:
        db.session.rollback()
        import traceback
        error_trace = traceback.format_exc()
        error_message = str(e)
        log_route_error('DELETE', 'Employee', error_message=error_message, error_code='DELETE_ERROR', entity_id=employee_id, exception=e)
        # Always return error details for debugging
        return jsonify({
            'error': 'Error deleting employee',
            'code': 'DELETE_ERROR',
            'details': error_message,
            'traceback': error_trace
        }), 500
