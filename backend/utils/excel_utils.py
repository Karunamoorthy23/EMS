"""
Excel processing utility functions
"""
import pandas as pd
import datetime
import re
import math
from decimal import Decimal
from database.models import Employee
from database.excel_column_mapping import (
    EXCEL_TO_DB_MAPPING, 
    SPECIAL_HANDLING_FIELDS, 
    VALIDATION_RULES
)

def parse_date(date_value):
    """
    Parse date from various formats.
    Supported formats:
    - DD-MM-YYYY (e.g., 01-08-2025)
    - DD/MM/YYYY (e.g., 01/08/2025)
    - YYYY-MM-DD (e.g., 2025-08-01)
    - MM/DD/YYYY (e.g., 08/01/2025)
    - And others (via pandas auto-parsing)
    """
    if pd.isna(date_value) or date_value == '':
        return None
    
    try:
        if isinstance(date_value, str):
            date_str = date_value.strip()
            
            # Try common date formats in order of preference
            # Prioritize DD-MM-YYYY and DD/MM/YYYY as they're common in many regions
            formats = [
                '%d-%m-%Y',   # DD-MM-YYYY (e.g., 01-08-2025)
                '%d/%m/%Y',   # DD/MM/YYYY (e.g., 01/08/2025)
                '%Y-%m-%d',   # YYYY-MM-DD (e.g., 2025-08-01) - ISO format
                '%m/%d/%Y',   # MM/DD/YYYY (e.g., 08/01/2025) - US format
                '%Y/%m/%d',   # YYYY/MM/DD (e.g., 2025/08/01)
                '%d.%m.%Y',   # DD.MM.YYYY (e.g., 01.08.2025)
                '%Y.%m.%d',   # YYYY.MM.DD (e.g., 2025.08.01)
            ]
            
            for fmt in formats:
                try:
                    return datetime.datetime.strptime(date_str, fmt).date()
                except ValueError:
                    continue
            
            # If explicit formats fail, try pandas intelligent date parsing
            # This handles Excel date serial numbers and other formats
            try:
                return pd.to_datetime(date_str, dayfirst=True).date()
            except:
                try:
                    return pd.to_datetime(date_str).date()
                except:
                    pass
                    
            # If all parsing fails, return None
            return None
        elif hasattr(date_value, 'date'):
            # Already a date/datetime object
            return date_value.date()
        return None
    except Exception as e:
        # Log the error for debugging but don't fail
        print(f"Error parsing date '{date_value}': {str(e)}")
        return None

def parse_numeric(value):
    """Parse numeric value"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        if isinstance(value, str):
            # Remove any non-numeric characters except decimal point
            cleaned = ''.join(c for c in value if c.isdigit() or c == '.')
            return Decimal(cleaned) if cleaned else None
        return Decimal(str(value))
    except:
        return None

def parse_integer(value):
    """Parse integer value"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        if isinstance(value, str):
            # Remove any non-numeric characters
            cleaned = ''.join(c for c in value if c.isdigit())
            return int(cleaned) if cleaned else None
        return int(value)
    except:
        return None

def parse_age_simple(value):
    """Parse age value exactly as it comes in - no complex processing"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        # Handle spaces around decimal point (e.g., "26 . 5" -> "26.5")
        if isinstance(value, str):
            # Remove spaces around decimal point
            cleaned_value = value.replace(' . ', '.').replace(' .', '.').replace('. ', '.')
            float_value = float(cleaned_value)
        else:
            float_value = float(value)
        return float_value
    except:
        return None

def parse_experience_simple(value):
    """Parse experience value exactly as it comes in - no complex processing or conversion"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        # Handle spaces around decimal point (e.g., "26 . 5" -> "26.5")
        if isinstance(value, str):
            # Remove spaces around decimal point
            cleaned_value = value.replace(' . ', '.').replace(' .', '.').replace('. ', '.')
            float_value = float(cleaned_value)
        else:
            float_value = float(value)
        return float_value
    except:
        return None

def lookup_employee_by_name_or_id(value):
    """Look up employee by name or ID"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        # First try to find by employee_id
        employee = Employee.query.filter_by(employee_id=str(value)).first()
        if employee:
            return employee.id
        
        # If not found, try to find by name (first_name + last_name)
        if isinstance(value, str):
            name_parts = value.strip().split()
            if len(name_parts) >= 2:
                first_name = name_parts[0]
                last_name = ' '.join(name_parts[1:])
                employee = Employee.query.filter_by(
                    first_name=first_name,
                    last_name=last_name
                ).first()
                if employee:
                    return employee.id
        
        return None
    except:
        return None

def resolve_manager_name(value):
    """Resolve manager name to manager ID"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        # Try to find by name (first_name + last_name)
        if isinstance(value, str):
            name_parts = value.strip().split()
            if len(name_parts) >= 2:
                first_name = name_parts[0]
                last_name = ' '.join(name_parts[1:])
                employee = Employee.query.filter_by(
                    first_name=first_name,
                    last_name=last_name
                ).first()
                if employee:
                    return employee.id
        
        return None
    except:
        return None

def validate_employee_data(row_data, row_index):
    """Validate employee data according to validation rules"""
    errors = []
    
    for field, rules in VALIDATION_RULES.items():
        value = row_data.get(field)
        
        # Check required fields
        if rules.get('required') and (pd.isna(value) or value == ''):
            errors.append(f"Row {row_index + 2}: {field} is required")
            continue
        
        if pd.isna(value) or value == '':
            continue
        
        # Type validation
        if rules.get('type') == 'integer':
            try:
                int(value)
            except:
                errors.append(f"Row {row_index + 2}: {field} must be an integer")
        
        elif rules.get('type') == 'numeric':
            try:
                float(value)
            except:
                errors.append(f"Row {row_index + 2}: {field} must be a number")
        
        # Format validation
        if rules.get('format') == 'email':
            if '@' not in str(value):
                errors.append(f"Row {row_index + 2}: {field} must be a valid email address")
        
        # Length validation
        if rules.get('min_length') and len(str(value)) < rules['min_length']:
            errors.append(f"Row {row_index + 2}: {field} must be at least {rules['min_length']} characters")
        
        # Range validation
        if rules.get('min') is not None:
            try:
                num_value = float(value)
                if num_value < rules['min']:
                    errors.append(f"Row {row_index + 2}: {field} must be at least {rules['min']}")
            except:
                pass
        
        if rules.get('max') is not None:
            try:
                num_value = float(value)
                if num_value > rules['max']:
                    errors.append(f"Row {row_index + 2}: {field} must be at most {rules['max']}")
            except:
                pass
    
    return errors

def resolve_department_name_to_id(department_name):
    """Resolve department name to department_id"""
    try:
        from database.models import Department
        
        # Handle various forms of empty/null values including 'nan' string
        if (pd.isna(department_name) or 
            department_name == '' or 
            department_name is None or
            str(department_name).lower() in ['nan', 'none', 'null', '']):
            
            # Create or find the "NaN" department for employees with no department
            nan_dept = Department.query.filter_by(department_name='NaN').first()
            if nan_dept:
                return nan_dept.department_id
            else:
                # Create the "NaN" department if it doesn't exist
                nan_dept = Department(department_name='NaN')
                from database.models import db
                db.session.add(nan_dept)
                db.session.flush()  # Get the ID without committing
                return nan_dept.department_id
        
        # Clean and normalize the department name
        dept_name = str(department_name).strip()
        
        # Skip if the cleaned name is empty
        if not dept_name:
            # Use NaN department for empty names too
            nan_dept = Department.query.filter_by(department_name='NaN').first()
            if nan_dept:
                return nan_dept.department_id
            else:
                nan_dept = Department(department_name='NaN')
                from database.models import db
                db.session.add(nan_dept)
                db.session.flush()
                return nan_dept.department_id
            
        # Try to find existing department by name
        existing_dept = Department.query.filter_by(department_name=dept_name).first()
        if existing_dept:
            return existing_dept.department_id
        else:
            # Create new department if it doesn't exist
            new_dept = Department(department_name=dept_name)
            from database.models import db
            db.session.add(new_dept)
            db.session.flush()  # Get the ID without committing
            return new_dept.department_id
    except Exception as e:
        print(f"Error resolving department '{department_name}': {str(e)}")
        return None

def resolve_designation_name_to_id(designation_name):
    """Resolve designation name to designation_id"""
    try:
        from database.models import Designation
        from sqlalchemy import func
        
        # Handle various forms of empty/null values including 'nan' string
        if (pd.isna(designation_name) or 
            designation_name == '' or 
            designation_name is None or
            str(designation_name).lower() in ['nan', 'none', 'null', '']):
            return None
        
        # Clean and normalize the designation name
        desig_name = str(designation_name).strip()
        
        # Skip if the cleaned name is empty
        if not desig_name:
            return None
            
        # Try to find existing designation by name (case-insensitive)
        existing_desig = Designation.query.filter(
            func.lower(func.trim(Designation.designation_name)) == func.lower(func.trim(desig_name))
        ).first()
        if existing_desig:
            return existing_desig.designation_id
        else:
            # Create new designation if it doesn't exist
            new_desig = Designation(designation_name=desig_name)
            from database.models import db
            db.session.add(new_desig)
            db.session.flush()  # Get the ID without committing
            return new_desig.designation_id
    except Exception as e:
        print(f"Error resolving designation '{designation_name}': {str(e)}")
        return None

def normalize_value(value, field_name=None):
    """Normalize values: convert pandas NaN to None, and None/empty to 'N/A' for string fields"""
    # First check if it's pandas NaN
    if pd.isna(value):
        value = None
    
    # Handle string representation of NaN
    if isinstance(value, str):
        value_lower = value.lower().strip()
        if value_lower in ['nan', 'none', 'null', '']:
            value = None
    
    # Handle float NaN
    if isinstance(value, float):
        try:
            if math.isnan(value):
                value = None
        except:
            pass
    
    # For string/text fields, convert None/empty to 'N/A'
    # Define which fields should store 'N/A' vs None
    string_fields_that_use_n_a = [
        'city', 'state', 'country', 'department', 'designation',
        'work_location_state', 'reporting_manager_name', 'personal_email',
        'mobile_number', 'gender', 'marital_status', 'blood_group',
        'father_name', 'expertise', 'zoho_role', 'onboarding_status',
        'passport', 'aadhaar', 'pan', 'photo'
    ]
    
    # If the field is a string field and value is None/empty, convert to 'N/A'
    if field_name in string_fields_that_use_n_a:
        if value is None or value == '':
            return 'N/A'
    
    return value

def process_excel_data(df):
    """Process Excel data according to column mapping"""
    processed_data = []
    all_errors = []
    
    # Get the columns that exist in the Excel file
    excel_columns = df.columns.tolist()
    
    for row_index, row in df.iterrows():
        row_data = {}
        row_errors = []
        
        # Map Excel columns to database fields
        for excel_col, db_field in EXCEL_TO_DB_MAPPING.items():
            if excel_col in excel_columns:
                value = row[excel_col]
                
                # Apply special handling if needed
                if db_field in SPECIAL_HANDLING_FIELDS:
                    handler = SPECIAL_HANDLING_FIELDS[db_field]
                    if handler == 'parse_date':
                        value = parse_date(value)
                    elif handler == 'parse_numeric':
                        value = parse_numeric(value)
                    elif handler == 'parse_integer':
                        value = parse_integer(value)
                    elif handler == 'parse_age_simple':
                        value = parse_age_simple(value)
                    elif handler == 'parse_experience_simple':
                        value = parse_experience_simple(value)
                    elif handler == 'lookup_employee_by_name_or_id':
                        value = lookup_employee_by_name_or_id(value)
                    elif handler == 'resolve_manager_name':
                        value = resolve_manager_name(value)
                
                # Normalize the value (convert NaN to None, and None to 'N/A' for string fields)
                value = normalize_value(value, db_field)
                
                row_data[db_field] = value
        
        # Set default values for optional fields if missing
        if not row_data.get('employee_status'):
            row_data['employee_status'] = 'Active'
        
        # Handle department resolution - if department is provided, resolve to department_id
        if row_data.get('department') and not row_data.get('department_id'):
            # Resolve department name to department_id
            department_id = resolve_department_name_to_id(row_data['department'])
            if department_id:
                row_data['department_id'] = department_id
            # Remove department string from data - only store department_id
            row_data.pop('department', None)
        
        # Handle designation resolution - if designation is provided, resolve to designation_id
        if row_data.get('designation') and not row_data.get('designation_id'):
            # Resolve designation name to designation_id
            designation_id = resolve_designation_name_to_id(row_data['designation'])
            if designation_id:
                row_data['designation_id'] = designation_id
            # Remove designation string from data - only store designation_id
            row_data.pop('designation', None)
        elif row_data.get('department_id'):
            # If department_id is provided directly, remove department string if present
            row_data.pop('department', None)
        else:
            # No department provided, ensure department_id is None
            row_data['department_id'] = None
            row_data.pop('department', None)
        
        # Validate the row data
        validation_errors = validate_employee_data(row_data, row_index)
        row_errors.extend(validation_errors)
        
        if not row_errors:
            processed_data.append(row_data)
        else:
            all_errors.extend(row_errors)
    
    return processed_data, all_errors


