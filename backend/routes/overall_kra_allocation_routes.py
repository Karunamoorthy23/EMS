"""
Overall KRA Allocation routes
Handles aggregation and storage of KRA allocation data by year
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
import logging
from middlewares.permission_middleware import require_permission
from database.models import db, Employee, KRAAssignment, Goal, KRA
# Note: OverallKRAAllocation import removed - table is no longer used
# Data is now queried directly from KRAAssignment, KRA, and Goal tables
from datetime import datetime
from sqlalchemy.orm.attributes import flag_modified
from sqlalchemy import func

logger = logging.getLogger(__name__)
overall_kra_bp = Blueprint('overall_kra_allocations', __name__)


def calculate_kra_rating(goals):
    """
    Calculate KRA rating using Boosted Weighted Rating Formula: Σ(Rᵢ × Wᵢ) / 100
    Where Rᵢ = Rating of each goal (out of 5), Wᵢ = Weight of each goal (in %)
    """
    if not goals or len(goals) == 0:
        return None
    
    # Filter only completed goals with ratings
    rated_goals = [g for g in goals if g.get('goal_rating') and g.get('goal_rating') is not None]
    
    if len(rated_goals) == 0:
        return None
    
    weighted_sum = 0
    for goal in rated_goals:
        rating = float(goal.get('goal_rating', 0))
        weight = float(goal.get('weightage', 0))
        weighted_sum += weight * rating
    
    # Divide by 100 because weights are percentage-based
    overall_rating = weighted_sum / 100
    
    # Ensure within 0-5 range
    return max(0, min(5, round(overall_rating, 2)))


def get_quarter_from_date(date):
    """Get quarter from date (Q1, Q2, Q3, Q4)"""
    if not date:
        return None
    month = date.month
    if month <= 3:
        return 'Q1'
    elif month <= 6:
        return 'Q2'
    elif month <= 9:
        return 'Q3'
    else:
        return 'Q4'


def resolve_employee_name_to_id(employee_name):
    """
    Resolve employee name (e.g., "Karunamoorthy S") to employee ID
    Uses multiple matching strategies for robustness
    Returns employee ID if found, None otherwise
    """
    if not employee_name or employee_name.strip() == '' or employee_name == 'N/A':
        return None
    
    employee_name = employee_name.strip()
    employee = None
    
    # Strategy 1: Try exact match with full name (first_name + last_name)
    name_parts = employee_name.split()
    if len(name_parts) >= 2:
        first_name = name_parts[0]
        last_name = ' '.join(name_parts[1:])
        employee = Employee.query.filter_by(
            first_name=first_name,
            last_name=last_name
        ).first()
    
    # Strategy 2: Try case-insensitive match with full name
    if not employee:
        employee = Employee.query.filter(
            func.lower(func.trim(Employee.first_name) + ' ' + func.trim(Employee.last_name)) == func.lower(func.trim(employee_name))
        ).first()
    
    # Strategy 3: Try matching by employee_id
    if not employee:
        employee = Employee.query.filter_by(employee_id=employee_name).first()
    
    # Strategy 4: Try extracting employee_id from end of string (e.g., "Name (ID123)")
    if not employee:
        import re
        match = re.search(r'\(ID\s*(\d+)\)', employee_name)
        if match:
            emp_id_str = match.group(1)
            employee = Employee.query.filter_by(employee_id=emp_id_str).first()
    
    # Strategy 5: Try matching first name only (case-insensitive)
    if not employee:
        employee = Employee.query.filter(
            func.lower(func.trim(Employee.first_name)) == func.lower(func.trim(employee_name))
        ).first()
    
    # Strategy 6: Try partial match (name starts with employee name)
    if not employee:
        employee = Employee.query.filter(
            func.lower(func.trim(Employee.first_name) + ' ' + func.trim(Employee.last_name)).like(func.lower(func.trim(employee_name)) + '%')
        ).first()
    
    return employee.id if employee else None


def batch_resolve_employee_names_to_ids(employee_names):
    """
    Batch resolve multiple employee names to IDs (optimized)
    Returns a dictionary mapping name -> employee_id
    """
    if not employee_names:
        return {}
    
    # Get all unique, valid names
    unique_names = set()
    for name in employee_names:
        if name and name.strip() and name.strip() != 'N/A':
            unique_names.add(name.strip())
    
    if not unique_names:
        return {}
    
    # Fetch all employees and build lookup dictionaries
    all_employees = db.session.query(Employee).all()
    
    # Build multiple lookup strategies
    name_to_id = {}
    
    for emp in all_employees:
        full_name = f"{emp.first_name} {emp.last_name}".strip()
        first_name = emp.first_name.strip() if emp.first_name else ''
        employee_id_str = str(emp.employee_id) if emp.employee_id else ''
        
        # Exact full name match
        if full_name in unique_names:
            name_to_id[full_name] = emp.id
        
        # Case-insensitive full name match
        for name in unique_names:
            if name.lower() == full_name.lower():
                name_to_id[name] = emp.id
        
        # Employee ID match
        if employee_id_str in unique_names:
            name_to_id[employee_id_str] = emp.id
        
        # First name match (case-insensitive)
        for name in unique_names:
            if name.lower() == first_name.lower():
                name_to_id[name] = emp.id
        
        # Partial match
        for name in unique_names:
            if full_name.lower().startswith(name.lower()):
                name_to_id[name] = emp.id
    
    return name_to_id


def get_employee_kra_allocations(employee_id, year=None, quarters=None):
    """
    Get KRA allocations for an employee directly from source tables (no caching)
    This function queries KRAAssignment, KRA, and Goal tables directly
    
    Args:
        employee_id: Employee ID
        year: Optional year to filter goals (if None, includes all years)
        quarters: Optional list of quarters to filter (e.g., ['Q1', 'Q2']), None means all quarters
    
    Returns:
        Dictionary with enriched kra_allocations containing full KRA and goal details
    """
    # Get all KRA assignments for this employee
    assignments = db.session.query(KRAAssignment).filter_by(employee_id=employee_id).all()
    
    # Also get all KRAs that have goals for this employee (even if not assigned)
    # This handles the case where a goal was created but KRA wasn't assigned
    goals_without_assignments = db.session.query(Goal).filter_by(employee_id=employee_id).all()
    kra_ids_from_goals = set(goal.kra_id for goal in goals_without_assignments if goal.kra_id)
    assigned_kra_ids = set(assignment.kra_id for assignment in assignments)
    
    # Find KRAs that have goals but no assignment
    missing_kra_ids = kra_ids_from_goals - assigned_kra_ids
    
    kra_allocations = []
    processed_kra_ids = set()
    
    # Process assigned KRAs
    for assignment in assignments:
        kra = assignment.kra
        if not kra:
            continue
        
        processed_kra_ids.add(assignment.kra_id)
        
        # Get all goals for this employee and KRA
        goals_query = db.session.query(Goal).filter_by(
            employee_id=employee_id,
            kra_id=assignment.kra_id
        )
        
        # Filter goals by year and quarter, and build full goal details
        goals_list = []
        for goal in goals_query.all():
            if goal.start_date:
                goal_year = goal.start_date.year
                goal_quarter = get_quarter_from_date(goal.start_date)
                
                # Check year filter
                if year is not None and goal_year != year:
                    continue
                
                # Check quarter filter if provided
                if quarters and len(quarters) > 0:
                    if goal_quarter not in quarters:
                        continue
            
            # Resolve rated_by name to employee ID
            rated_by_id = None
            if goal.rating_given_by:
                rated_by_id = resolve_employee_name_to_id(goal.rating_given_by)
            
            # Build goal data with all required fields
            goal_quarter = get_quarter_from_date(goal.start_date) if goal.start_date else None
            goals_list.append({
                'goal_id': goal.id,
                'goal_description': goal.description,
                'goal_rating': goal.rating,
                'self_rating': goal.self_rating,
                'rated_by_id': rated_by_id,
                'rating_given_by': goal.rating_given_by,
                'weightage': goal.weightage or 0,
                'start_date': goal.start_date.isoformat() if goal.start_date else None,
                'end_date': goal.target_date.isoformat() if goal.target_date else None,
                'status': goal.status or 'N/A',
                'quarter': goal_quarter
            })
        
        # Include KRAs even if they have no goals, but only if KRA year matches filter year
        # If KRA has goals, include it if goals match the filters
        # If KRA has no goals, include it if KRA year matches the filter year (or no year filter)
        should_include = False
        
        if goals_list:
            # KRA has goals matching the filters - include it
            should_include = True
        elif year is None or (kra.year is not None and kra.year == year):
            # KRA has no goals but:
            # - No year filter (include all), OR
            # - KRA year matches filter year
            # This handles the case where a KRA is assigned but no goals have been created yet
            should_include = True
        
        if should_include:
            # Calculate KRA rating from goals
            kra_rating = calculate_kra_rating(goals_list) if goals_list else None
            
            kra_allocations.append({
                'kra_id': kra.id,
                'kra_name': kra.kra_title,
                'kra_year': kra.year,
                'kra_rating': kra_rating,
                'goals': goals_list
            })
    
    # Process KRAs that have goals but no assignment
    for kra_id in missing_kra_ids:
        kra = db.session.query(KRA).get(kra_id)
        if not kra:
            continue
        
        # Get all goals for this employee and KRA
        goals_query = db.session.query(Goal).filter_by(
            employee_id=employee_id,
            kra_id=kra_id
        )
        
        # Filter goals by year and quarter, and build full goal details
        goals_list = []
        for goal in goals_query.all():
            if goal.start_date:
                goal_year = goal.start_date.year
                goal_quarter = get_quarter_from_date(goal.start_date)
                
                # Check year filter
                if year is not None and goal_year != year:
                    continue
                
                # Check quarter filter if provided
                if quarters and len(quarters) > 0:
                    if goal_quarter not in quarters:
                        continue
            
            # Resolve rated_by name to employee ID
            rated_by_id = None
            if goal.rating_given_by:
                rated_by_id = resolve_employee_name_to_id(goal.rating_given_by)
            
            # Build goal data with all required fields
            goal_quarter = get_quarter_from_date(goal.start_date) if goal.start_date else None
            goals_list.append({
                'goal_id': goal.id,
                'goal_description': goal.description,
                'goal_rating': goal.rating,
                'self_rating': goal.self_rating,
                'rated_by_id': rated_by_id,
                'rating_given_by': goal.rating_given_by,
                'weightage': goal.weightage or 0,
                'start_date': goal.start_date.isoformat() if goal.start_date else None,
                'end_date': goal.target_date.isoformat() if goal.target_date else None,
                'status': goal.status or 'N/A',
                'quarter': goal_quarter
            })
        
        # Include KRAs that have goals matching the filters (even without assignment)
        if goals_list:
            kra_rating = calculate_kra_rating(goals_list)
            
            kra_allocations.append({
                'kra_id': kra.id,
                'kra_name': kra.kra_title,
                'kra_year': kra.year,
                'kra_rating': kra_rating,
                'goals': goals_list
            })
    
    return {
        'kra_allocations': kra_allocations
    }


# Legacy function - kept for backward compatibility but now just calls the new function
def build_allocation_data(employee_id, year, quarters=None):
    """
    Legacy function - now just calls get_employee_kra_allocations
    Kept for backward compatibility with existing code
    """
    return get_employee_kra_allocations(employee_id, year, quarters)


def enrich_allocation_data(allocation_data, year=None, quarters=None):
    """
    Enrich allocation data with full details from source tables (KRA and Goal)
    This function fetches details based on stored IDs
    Args:
        allocation_data: Dictionary with kra_allocations containing only kra_id and goal_ids
        year: Optional year filter for goals
        quarters: Optional list of quarters to filter goals
    Returns:
        Enriched allocation data with full KRA and goal details
    """
    if not allocation_data or 'kra_allocations' not in allocation_data:
        return allocation_data
    
    enriched_kra_allocations = []
    
    for kra_alloc in allocation_data.get('kra_allocations', []):
        kra_id = kra_alloc.get('kra_id')
        goal_ids = kra_alloc.get('goal_ids', [])
        
        if not kra_id:
            continue
        
        # Fetch KRA details
        kra = db.session.query(KRA).get(kra_id)
        if not kra:
            continue
        
        # Fetch goal details
        goals_list = []
        if goal_ids:
            goals_query = db.session.query(Goal).filter(Goal.id.in_(goal_ids))
            goals = goals_query.all()
            
            for goal in goals:
                # Apply year and quarter filters if provided
                if goal.start_date:
                    goal_year = goal.start_date.year
                    goal_quarter = get_quarter_from_date(goal.start_date)
                    
                    # Check year filter
                    if year is not None and goal_year != year:
                        continue
                    
                    # Check quarter filter if provided
                    if quarters and len(quarters) > 0:
                        if goal_quarter not in quarters:
                            continue
                
                # Resolve rated_by name to employee ID
                rated_by_id = None
                if goal.rating_given_by:
                    rated_by_id = resolve_employee_name_to_id(goal.rating_given_by)
                
                # Build goal data with all required fields
                goal_quarter = get_quarter_from_date(goal.start_date) if goal.start_date else None
                goals_list.append({
                    'goal_id': goal.id,
                    'goal_description': goal.description,
                    'goal_rating': goal.rating,
                    'rated_by_id': rated_by_id,
                    'weightage': goal.weightage or 0,
                    'start_date': goal.start_date.isoformat() if goal.start_date else None,
                    'end_date': goal.target_date.isoformat() if goal.target_date else None,
                    'status': goal.status or 'N/A',
                    'quarter': goal_quarter
                })
        
        # Calculate KRA rating from goals
        kra_rating = None
        if goals_list:
            kra_rating = calculate_kra_rating(goals_list)
        
        enriched_kra_allocations.append({
            'kra_id': kra.id,
            'kra_name': kra.kra_title,
            'kra_year': kra.year,
            'kra_rating': kra_rating,
            'goals': goals_list
        })
    
    return {
        'kra_allocations': enriched_kra_allocations
    }


def sync_employee_allocation(employee_id, years, updated_by=None):
    """
    DEPRECATED: This function is no longer needed.
    Allocations are now queried directly from source tables (KRAAssignment, KRA, Goal).
    This function is kept for backward compatibility but does nothing.
    
    Args:
        employee_id: Employee ID (ignored)
        years: Years (ignored)
        updated_by: User (ignored)
    
    Returns:
        dict with empty synced_years list
    """
    logger.debug(f"sync_employee_allocation called but is deprecated - allocations are now queried directly from source tables")
    return {
        'synced_years': [],
        'errors': []
    }


@overall_kra_bp.route('/overall-kra-allocations', methods=['GET'])
@jwt_required()
@require_permission('kra-view')
def get_overall_allocations():
    """
    Get all overall KRA allocations directly from source tables (optimized bulk queries)
    Returns one entry per employee with all their KRAs (frontend will filter by year/quarter)
    """
    try:
        # OPTIMIZATION: Fetch all data in bulk queries
        
        # Get all employees with KRA assignments or goals
        assigned_employee_ids = set(row[0] for row in db.session.query(KRAAssignment.employee_id).distinct().all() if row[0])
        goal_employee_ids = set(row[0] for row in db.session.query(Goal.employee_id).filter(Goal.employee_id.isnot(None)).distinct().all() if row[0])
        
        # Combine employee IDs
        all_employee_ids = list(assigned_employee_ids.union(goal_employee_ids))
        
        if not all_employee_ids:
            return jsonify([]), 200
        
        # OPTIMIZATION: Fetch all employees in one query
        employees = db.session.query(Employee).filter(Employee.id.in_(all_employee_ids)).all()
        employees_dict = {emp.id: emp for emp in employees}
        
        # OPTIMIZATION: Fetch all KRA assignments in one query
        all_assignments = db.session.query(KRAAssignment).filter(
            KRAAssignment.employee_id.in_(all_employee_ids)
        ).all()
        
        # OPTIMIZATION: Fetch all KRAs in one query (including KRAs from goals without assignments)
        assigned_kra_ids = [a.kra_id for a in all_assignments if a.kra_id]
        goal_kra_ids = [g.kra_id for g in db.session.query(Goal.kra_id).filter(
            Goal.employee_id.in_(all_employee_ids),
            Goal.kra_id.isnot(None)
        ).distinct().all() if g[0]]
        all_kra_ids = list(set(assigned_kra_ids + goal_kra_ids))
        
        all_kras = db.session.query(KRA).filter(KRA.id.in_(all_kra_ids)).all() if all_kra_ids else []
        kras_dict = {kra.id: kra for kra in all_kras}
        
        # OPTIMIZATION: Fetch all goals in one query
        all_goals = db.session.query(Goal).filter(
            Goal.employee_id.in_(all_employee_ids)
        ).all()
        
        # OPTIMIZATION: Batch resolve all rated_by names to IDs
        rated_by_names = set()
        for goal in all_goals:
            if goal.rating_given_by and goal.rating_given_by.strip():
                rated_by_names.add(goal.rating_given_by.strip())
        
        rated_by_mapping = {}
        if rated_by_names:
            # Parse names into first_name and last_name parts
            first_names = set()
            name_pairs = []
            for name in rated_by_names:
                parts = name.split(' ', 1)
                if len(parts) == 2:
                    first_name, last_name = parts[0].strip(), parts[1].strip()
                    name_pairs.append((first_name, last_name, name))
                    first_names.add(first_name)
                else:
                    first_names.add(parts[0].strip())
            
            # Fetch employees matching the first names (more efficient than fetching all)
            if first_names:
                matching_employees = db.session.query(Employee).filter(
                    Employee.first_name.in_(first_names)
                ).all()
                
                # Build mapping from fetched employees
                for emp in matching_employees:
                    full_name = f"{emp.first_name} {emp.last_name}".strip()
                    if full_name in rated_by_names:
                        rated_by_mapping[full_name] = emp.id
                    # Also match by first_name only as fallback
                    if emp.first_name in rated_by_names and emp.first_name not in rated_by_mapping:
                        rated_by_mapping[emp.first_name] = emp.id
        
        # Group goals by employee_id and kra_id for fast lookup
        goals_by_employee_kra = {}
        for goal in all_goals:
            if goal.employee_id and goal.kra_id:
                key = (goal.employee_id, goal.kra_id)
                if key not in goals_by_employee_kra:
                    goals_by_employee_kra[key] = []
                goals_by_employee_kra[key].append(goal)
        
        # Group assignments by employee_id
        assignments_by_employee = {}
        for assignment in all_assignments:
            if assignment.employee_id not in assignments_by_employee:
                assignments_by_employee[assignment.employee_id] = []
            assignments_by_employee[assignment.employee_id].append(assignment)
        
        # Find KRAs that have goals but no assignment
        goals_without_assignments = {}
        for goal in all_goals:
            if goal.employee_id and goal.kra_id:
                emp_assignments = assignments_by_employee.get(goal.employee_id, [])
                if not any(a.kra_id == goal.kra_id for a in emp_assignments):
                    if goal.employee_id not in goals_without_assignments:
                        goals_without_assignments[goal.employee_id] = set()
                    goals_without_assignments[goal.employee_id].add(goal.kra_id)
        
        # Build allocations - ONE entry per employee with ALL their KRAs (across all years)
        allocations_data = []
        processed_employee_ids = set()  # Track processed employees to prevent duplicates
        
        for employee_id in all_employee_ids:
            # Skip if already processed or invalid
            if not employee_id or employee_id in processed_employee_ids:
                continue
            
            employee = employees_dict.get(employee_id)
            if not employee:
                continue
            
            processed_employee_ids.add(employee_id)
            
            kra_allocations = []
            
            # Process assigned KRAs
            assignments = assignments_by_employee.get(employee_id, [])
            for assignment in assignments:
                kra = kras_dict.get(assignment.kra_id)
                if not kra:
                    continue
                
                # Get all goals for this employee and KRA (no year filter - include all)
                goals = goals_by_employee_kra.get((employee_id, assignment.kra_id), [])
                
                # Build goal details for all goals (frontend will filter by year/quarter)
                goals_list = []
                for goal in goals:
                    goal_quarter = get_quarter_from_date(goal.start_date) if goal.start_date else None
                    
                    # Use cached rated_by_id mapping
                    rated_by_id = rated_by_mapping.get(goal.rating_given_by) if goal.rating_given_by else None
                    
                    goals_list.append({
                        'goal_id': goal.id,
                        'goal_description': goal.description,
                        'goal_rating': goal.rating,
                        'self_rating': goal.self_rating,
                        'rated_by_id': rated_by_id,
                        'rating_given_by': goal.rating_given_by,
                        'weightage': goal.weightage or 0,
                        'start_date': goal.start_date.isoformat() if goal.start_date else None,
                        'end_date': goal.target_date.isoformat() if goal.target_date else None,
                        'status': goal.status or 'N/A',
                        'quarter': goal_quarter
                    })
                
                # Include KRA if it has goals OR if KRA year exists (even without goals)
                if goals_list or kra.year is not None:
                    kra_rating = calculate_kra_rating(goals_list) if goals_list else None
                    kra_allocations.append({
                        'kra_id': kra.id,
                        'kra_name': kra.kra_title,
                        'kra_year': kra.year,
                        'kra_rating': kra_rating,
                        'goals': goals_list
                    })
            
            # Process KRAs that have goals but no assignment
            missing_kra_ids = goals_without_assignments.get(employee_id, set())
            for kra_id in missing_kra_ids:
                kra = kras_dict.get(kra_id)
                if not kra:
                    continue
                
                goals = goals_by_employee_kra.get((employee_id, kra_id), [])
                goals_list = []
                for goal in goals:
                    goal_quarter = get_quarter_from_date(goal.start_date) if goal.start_date else None
                    
                    # Use cached rated_by_id mapping
                    rated_by_id = rated_by_mapping.get(goal.rating_given_by) if goal.rating_given_by else None
                    
                    goals_list.append({
                        'goal_id': goal.id,
                        'goal_description': goal.description,
                        'goal_rating': goal.rating,
                        'self_rating': goal.self_rating,
                        'rated_by_id': rated_by_id,
                        'rating_given_by': goal.rating_given_by,
                        'weightage': goal.weightage or 0,
                        'start_date': goal.start_date.isoformat() if goal.start_date else None,
                        'end_date': goal.target_date.isoformat() if goal.target_date else None,
                        'status': goal.status or 'N/A',
                        'quarter': goal_quarter
                    })
                
                if goals_list or kra.year is not None:
                    kra_rating = calculate_kra_rating(goals_list) if goals_list else None
                    kra_allocations.append({
                        'kra_id': kra.id,
                        'kra_name': kra.kra_title,
                        'kra_year': kra.year,
                        'kra_rating': kra_rating,
                        'goals': goals_list
                    })
            
            # Only include if there are KRA allocations and employee_id is valid
            if kra_allocations and employee_id:
                # Use employee_id as unique key (one entry per employee)
                # Ensure id is always a valid number (not null)
                allocations_data.append({
                    'id': int(employee_id),  # Ensure it's an integer, not null
                    'employee_id': int(employee_id),
                    'employee': employee.to_dict() if employee else None,
                    'year': None,  # No longer grouping by year - frontend handles year filtering via kra_year
                    'allocation_data': {
                        'kra_allocations': kra_allocations
                    },
                    'created_at': None,
                    'updated_at': None,
                    'created_by': None,
                    'updated_by': None
                })
        
        # Sort by employee_id
        allocations_data.sort(key=lambda x: x['employee_id'])
        
        return jsonify(allocations_data), 200
        
    except Exception as e:
        logger.error(f"Error fetching overall KRA allocations: {e}")
        return jsonify({'error': 'Failed to fetch overall KRA allocations'}), 500


@overall_kra_bp.route('/overall-kra-allocations/generate', methods=['POST'])
@jwt_required()
@require_permission('kra-edit')
def generate_allocations():
    """
    DEPRECATED: This endpoint is no longer needed.
    Allocations are now queried directly from source tables (KRAAssignment, KRA, Goal).
    This endpoint is kept for backward compatibility but does nothing.
    """
    logger.warning("generate_allocations endpoint called but is deprecated - allocations are now queried directly from source tables")
    return jsonify({
        'message': 'This endpoint is deprecated. Allocations are now queried directly from source tables.',
        'note': 'No action needed - data is always up-to-date from source tables'
    }), 200


@overall_kra_bp.route('/overall-kra-allocations/<int:allocation_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-edit')
def update_allocation(allocation_id):
    """
    DEPRECATED: This endpoint is no longer needed.
    Allocations are now queried directly from source tables (KRAAssignment, KRA, Goal).
    To update KRA allocations, update the source tables (KRAAssignment, Goal) directly.
    This endpoint is kept for backward compatibility but returns an error.
    """
    logger.warning("update_allocation endpoint called but is deprecated - allocations are now queried directly from source tables")
    return jsonify({
        'error': 'This endpoint is deprecated. Allocations are now queried directly from source tables.',
        'note': 'To update allocations, update KRAAssignment or Goal tables directly'
    }), 410  # 410 Gone - resource no longer available


@overall_kra_bp.route('/overall-kra-allocations/<int:allocation_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-delete')
def delete_allocation(allocation_id):
    """
    DEPRECATED: This endpoint is no longer needed.
    Allocations are now queried directly from source tables (KRAAssignment, KRA, Goal).
    To delete KRA allocations, delete from the source tables (KRAAssignment, Goal) directly.
    This endpoint is kept for backward compatibility but returns an error.
    """
    logger.warning("delete_allocation endpoint called but is deprecated - allocations are now queried directly from source tables")
    return jsonify({
        'error': 'This endpoint is deprecated. Allocations are now queried directly from source tables.',
        'note': 'To delete allocations, delete from KRAAssignment or Goal tables directly'
    }), 410  # 410 Gone - resource no longer available

