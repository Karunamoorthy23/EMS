"""
Zoho webhook utilities for signature validation and data normalization

This module handles:
1. Webhook signature validation (HMAC-SHA256)
2. Normalizing Zoho payload to Employee model format
3. Finding existing employees for matching
4. Determining update type (CREATE vs UPDATE)

Note: Only normalized_data is stored in pending_updates table.
Raw payload and webhook metadata are not stored.
"""
import hmac
import hashlib
import logging
import os
import re
from datetime import datetime, date
from typing import Dict, Optional, Any
from decimal import Decimal, InvalidOperation

logger = logging.getLogger(__name__)


def parse_experience_string(experience_str: str) -> Optional[Decimal]:
    """
    Parse experience string from Zoho format to decimal years.
    
    Conversion rules:
    - Years: Keep as-is (1 year = 1.0, 2 years = 2.0)
    - Months: Each month = 0.01 (1 month = 0.01, 5 months = 0.05, 11 months = 0.11)
    - Combined: Add them (1 year 1 month = 1.01, 2 years 9 months = 2.9)
    
    Handles formats like:
    - "5 month(s)" -> 0.05
    - "2 year(s) 9 month(s)" -> 2.9
    - "11 month(s)" -> 0.11
    - "1 month(s)" -> 0.01
    - "1 year(s)" -> 1.0
    - "1 year(s) 1 month(s)" -> 1.01
    
    Args:
        experience_str: Experience string from Zoho
        
    Returns:
        Decimal value in years, or None if parsing fails
    """
    if not experience_str or not isinstance(experience_str, str):
        return None
    
    experience_str = experience_str.strip()
    
    # If it's already a number, try to parse it directly
    try:
        cleaned = experience_str.replace(',', '').strip()
        # Check if it's a pure number (with optional decimal point and optional negative sign)
        if re.match(r'^-?\d+(\.\d+)?$', cleaned):
            return Decimal(cleaned)
    except (ValueError, InvalidOperation):
        pass
    
    # Try to parse "X year(s) Y month(s)" format
    try:
        total_years = Decimal('0')
        
        # Extract years: "2 year(s)" or "2 years" (case insensitive)
        year_match = re.search(r'(\d+(?:\.\d+)?)\s*year(?:s)?', experience_str, re.IGNORECASE)
        if year_match:
            total_years += Decimal(year_match.group(1))
        
        # Extract months: "9 month(s)" or "9 months" (case insensitive)
        month_match = re.search(r'(\d+(?:\.\d+)?)\s*month(?:s)?', experience_str, re.IGNORECASE)
        if month_match:
            months = Decimal(month_match.group(1))
            # Convert months: each month = 0.01
            total_years += months * Decimal('0.01')
        
        # If we found at least one value, return it
        if year_match or month_match:
            # Round to 2 decimal places to match database precision
            return round(total_years, 2)
        
    except (ValueError, InvalidOperation, TypeError) as e:
        logger.warning(f'Error parsing experience string "{experience_str}": {str(e)}')
        return None
    
    # If no pattern matched, return None
    logger.warning(f'Could not parse experience format: "{experience_str}"')
    return None


def get_zoho_webhook_secret() -> str:
    """
    Get Zoho webhook secret from environment or Secret Manager
    Falls back to environment variable for development
    """
    secret = os.getenv('ZOHO_WEBHOOK_SECRET')
    if not secret:
        # TODO: Implement Google Secret Manager integration for production
        # from google.cloud import secretmanager
        # client = secretmanager.SecretManagerServiceClient()
        # name = f"projects/{project_id}/secrets/zoho-webhook-secret/versions/latest"
        # response = client.access_secret_version(request={"name": name})
        # secret = response.payload.data.decode('UTF-8')
        logger.warning('ZOHO_WEBHOOK_SECRET not found in environment variables')
        raise ValueError('ZOHO_WEBHOOK_SECRET not configured')
    return secret


def validate_zoho_webhook_signature(raw_body: str, signature_header: str, secret: str) -> bool:
    """
    Validate Zoho webhook signature using HMAC-SHA256
    
    Args:
        raw_body: Raw request body as string
        signature_header: Signature from X-Zoho-Signature header
        secret: Webhook secret key
        
    Returns:
        True if signature is valid, False otherwise
    """
    try:
        if not signature_header or not secret:
            logger.error('Missing signature or secret for validation')
            return False
        
        # Generate expected signature
        expected_signature = hmac.new(
            secret.encode('utf-8'),
            raw_body.encode('utf-8'),
            hashlib.sha256
        ).hexdigest()
        
        # Use constant-time comparison to prevent timing attacks
        is_valid = hmac.compare_digest(expected_signature, signature_header)
        
        if not is_valid:
            logger.warning('Zoho webhook signature validation failed')
        
        return is_valid
    except Exception as e:
        logger.error(f'Error validating Zoho webhook signature: {str(e)}')
        return False


def normalize_zoho_employee_data(zoho_payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Normalize Zoho webhook payload to match Employee model fields.
    
    This normalized data will be stored in pending_updates.normalized_data (JSONB).
    Only this normalized data is stored - raw payload is discarded after normalization.
    
    Field Mapping (Zoho → Employee Model):
    - zoho_id → zoho_link_id
    - email_address → email
    - employee_id → employee_id
    - fathers_name → father_name
    - first_name → first_name
    - last_name → last_name
    - date_of_joining → date_of_joining (parsed as date)
    - department → department
    - employee_status → employee_status
    - employee_type → employment_type
    - current_experience → current_experience
    - designation → designation
    - total_experience → total_experience
    - work_location → work_location_state
    - reporting_manager → reporting_manager_name
    - zoho_role → zoho_role
    - blood_group → blood_group
    - gender → gender
    - marital_status → marital_status
    - aadhaar → aadhaar
    - passport → passport
    - pan → pan
    - mobile_number → mobile_number
    - personal_email → personal_email
    - expertise → expertise
    - onboarding_status → onboarding_status
    - date_of_exit → date_of_exit (parsed as date)
    - dob → date_of_birth (parsed as date)
    
    Args:
        zoho_payload: Raw Zoho webhook payload dictionary
        
    Returns:
        Normalized dictionary matching Employee model fields.
        This will be stored directly in pending_updates.normalized_data.
        
    Note:
        Date fields are parsed and stored as date objects (not strings).
        Only fields present in zoho_payload are included in normalized output.
    """
    # Field mapping from Zoho to Employee model
    field_mapping = {
        'zoho_id': 'zoho_link_id',
        'email_address': 'email',
        'employee_id': 'employee_id',
        'fathers_name': 'father_name',
        'first_name': 'first_name',
        'last_name': 'last_name',
        'date_of_joining': 'date_of_joining',
        'department': 'department',
        'employee_status': 'employee_status',
        'employee_type': 'employment_type',
        'current_experience': 'current_experience',
        'designation': 'designation',
        'total_experience': 'total_experience',
        'work_location': 'work_location_state',  # Assuming state is in work_location
        'reporting_manager': 'reporting_manager_name',
        'zoho_role': 'zoho_role',
        'blood_group': 'blood_group',
        'gender': 'gender',
        'marital_status': 'marital_status',
        'aadhaar': 'aadhaar',
        'passport': 'passport',
        'pan': 'pan',
        'mobile_number': 'mobile_number',
        'personal_email': 'personal_email',
        'expertise': 'expertise',
        'onboarding_status': 'onboarding_status',
        'date_of_exit': 'date_of_exit',
        'dob': 'date_of_birth'
    }
    
    normalized = {}
    
    # Map fields
    for zoho_field, employee_field in field_mapping.items():
        # Handle 'total_experience' (Zoho may send it with space or underscore)
        if zoho_field == 'total_experience':
            value = zoho_payload.get('total_experience') or zoho_payload.get('total experience')
        # Handle 'current_experience' (Zoho may send it with space or underscore)
        elif zoho_field == 'current_experience':
            value = zoho_payload.get('current_experience') or zoho_payload.get('current experience')
        # Handle work_location - extract state if it's a dict, or use as-is if string
        elif zoho_field == 'work_location':
            work_location = zoho_payload.get('work_location') or zoho_payload.get('work_location (state)')
            if isinstance(work_location, dict):
                value = work_location.get('state')
            elif isinstance(work_location, str):
                value = work_location
            else:
                value = None
        # Handle reporting_manager - set to "N/A" if empty
        elif zoho_field == 'reporting_manager':
            value = zoho_payload.get('reporting_manager')
            # If empty or None, set to "N/A"
            if not value or (isinstance(value, str) and value.strip() == ''):
                value = 'N/A'
        else:
            value = zoho_payload.get(zoho_field)
        
        # Only include non-empty values (exclude None, empty strings, empty lists, empty dicts)
        # Exception: reporting_manager_name is always included (will be "N/A" if empty)
        if zoho_field == 'reporting_manager':
            normalized[employee_field] = value
        elif value is not None and value != '':
            normalized[employee_field] = value
    
    # Parse experience fields - convert "X year(s) Y month(s)" to decimal years
    experience_fields = ['current_experience', 'total_experience']
    for field in experience_fields:
        if field in normalized and normalized[field]:
            try:
                if isinstance(normalized[field], str):
                    parsed_value = parse_experience_string(normalized[field])
                    if parsed_value is not None:
                        # Store as string representation for JSONB (will be converted to Decimal on approval)
                        normalized[field] = str(parsed_value)
                    else:
                        # If parsing fails, remove the field
                        normalized.pop(field, None)
                elif isinstance(normalized[field], (int, float, Decimal)):
                    # Already numeric, keep as string for JSONB
                    normalized[field] = str(normalized[field])
            except Exception as e:
                logger.warning(f'Error parsing experience field {field}: {str(e)}')
                normalized.pop(field, None)
    
    # Parse date fields - convert to ISO format strings (YYYY-MM-DD) for JSONB storage
    # JSONB stores dates as strings, so we normalize to ISO format for consistency
    date_fields = ['date_of_joining', 'date_of_exit', 'date_of_birth']
    for field in date_fields:
        if field in normalized and normalized[field]:
            try:
                date_obj = None
                
                # If already a date object, convert to ISO string
                if isinstance(normalized[field], date):
                    date_obj = normalized[field]
                # If already a datetime object, extract date
                elif isinstance(normalized[field], datetime):
                    date_obj = normalized[field].date()
                # Otherwise, parse from string
                else:
                    # Convert to string for parsing
                    date_str = str(normalized[field]).strip()
                    
                    # Skip empty strings
                    if not date_str:
                        normalized[field] = None
                        continue
                    
                    # Handle ISO datetime format (YYYY-MM-DDTHH:MM:SSZ)
                    if 'T' in date_str:
                        date_obj = datetime.fromisoformat(date_str.replace('Z', '+00:00')).date()
                    # Handle YYYY-MM-DD format (exactly 10 characters)
                    elif len(date_str) == 10 and date_str.count('-') == 2:
                        date_obj = datetime.strptime(date_str, '%Y-%m-%d').date()
                    # Try other common formats
                    else:
                        # Try parsing with common date formats
                        date_formats = ['%Y-%m-%d', '%d-%m-%Y', '%m/%d/%Y', '%d/%m/%Y']
                        parsed = False
                        for fmt in date_formats:
                            try:
                                date_obj = datetime.strptime(date_str, fmt).date()
                                parsed = True
                                break
                            except ValueError:
                                continue
                        
                        if not parsed:
                            logger.warning(f'Could not parse date format for {field}: {date_str}')
                            normalized[field] = None
                            continue
                
                # Convert date object to ISO format string (YYYY-MM-DD) for JSONB storage
                if date_obj:
                    normalized[field] = date_obj.isoformat()
                        
            except (ValueError, AttributeError, TypeError) as e:
                logger.warning(f'Error parsing date field {field}: {str(e)}')
                normalized[field] = None
    
    # Validate required fields are present (warning only - validation happens in route)
    required_fields = ['zoho_link_id', 'employee_id', 'first_name', 'last_name', 'email']
    missing_fields = [field for field in required_fields if field not in normalized or not normalized[field]]
    
    if missing_fields:
        logger.warning(f'Missing required fields in normalized data: {missing_fields}')
    
    # Return normalized data ready to be stored in pending_updates.normalized_data
    return normalized


def find_existing_employee(zoho_link_id: Optional[str] = None, 
                          employee_id: Optional[str] = None, 
                          email: Optional[str] = None):
    """
    Find existing employee by zoho_link_id, employee_id, or email
    
    Args:
        zoho_link_id: Zoho employee ID
        employee_id: Employee ID
        email: Email address
        
    Returns:
        Employee object if found, None otherwise
    """
    from backend_v2.database.models import Employee
    
    try:
        # Priority: zoho_link_id > employee_id > email
        if zoho_link_id:
            employee = Employee.query.filter_by(zoho_link_id=zoho_link_id).first()
            if employee:
                return employee
        
        if employee_id:
            employee = Employee.query.filter_by(employee_id=employee_id).first()
            if employee:
                return employee
        
        if email:
            employee = Employee.query.filter_by(email=email).first()
            if employee:
                return employee
        
        return None
    except Exception as e:
        logger.error(f'Error finding existing employee: {str(e)}')
        return None


def determine_update_type(normalized_data: Dict[str, Any]) -> str:
    """
    Determine if this is a CREATE or UPDATE operation.
    
    Checks if employee already exists in database by:
    1. zoho_link_id (highest priority)
    2. employee_id
    3. email
    
    Args:
        normalized_data: Normalized employee data (from normalize_zoho_employee_data)
        
    Returns:
        'CREATE' if new employee (not found in database)
        'UPDATE' if existing employee (found in database)
        
    Note:
        This value is stored in pending_updates.update_type column.
    """
    existing_employee = find_existing_employee(
        zoho_link_id=normalized_data.get('zoho_link_id'),
        employee_id=normalized_data.get('employee_id'),
        email=normalized_data.get('email')
    )
    
    return 'UPDATE' if existing_employee else 'CREATE'

