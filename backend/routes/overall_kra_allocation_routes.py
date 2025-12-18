"""
Overall KRA Allocation routes
Handles aggregation and storage of KRA allocation data by year
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
import logging
from middlewares.permission_middleware import require_permission
from database.models import db, OverallKRAAllocation, Employee, KRAAssignment, Goal, KRA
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


def build_allocation_data(employee_id, year, quarters=None):
    """
    Build allocation data structure from existing tables
    Args:
        employee_id: Employee ID
        year: Year to filter goals
        quarters: List of quarters to filter (e.g., ['Q1', 'Q2']), None means all quarters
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
        
        # Filter goals by year and quarter based on start_date
        goals_list = []
        for goal in goals_query.all():
            if goal.start_date:
                goal_year = goal.start_date.year
                goal_quarter = get_quarter_from_date(goal.start_date)
                
                # Check year filter
                if goal_year != year:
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
                goals_list.append({
                    'goal_id': goal.id,
                    'goal_description': goal.description,
                    'goal_rating': goal.rating,
                    'rated_by_id': rated_by_id,  # Only store employee ID, not name
                    'weightage': goal.weightage or 0,
                    'start_date': goal.start_date.isoformat() if goal.start_date else None,
                    'end_date': goal.target_date.isoformat() if goal.target_date else None,  # target_date is the end date
                    'status': goal.status or 'N/A',
                    'quarter': goal_quarter  # Quarter derived from start_date
                })
        
        # Only include KRAs that have goals matching the filters
        if goals_list:
            # Calculate KRA rating from goals using the boosted weighted formula
            kra_rating = calculate_kra_rating(goals_list)
            
            kra_allocations.append({
                'kra_id': kra.id,
                'kra_name': kra.kra_title,
                'kra_year': kra.year,  # Include KRA's year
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
        
        # Filter goals by year and quarter based on start_date
        goals_list = []
        for goal in goals_query.all():
            if goal.start_date:
                goal_year = goal.start_date.year
                goal_quarter = get_quarter_from_date(goal.start_date)
                
                # Check year filter
                if goal_year != year:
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
                goals_list.append({
                    'goal_id': goal.id,
                    'goal_description': goal.description,
                    'goal_rating': goal.rating,
                    'rated_by_id': rated_by_id,  # Only store employee ID, not name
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
                'kra_year': kra.year,  # Include KRA's year
                'kra_rating': kra_rating,
                'goals': goals_list
            })
    
    return {
        'kra_allocations': kra_allocations
    }


def sync_employee_allocation(employee_id, years, updated_by=None):
    """
    Helper function to automatically sync/update OverallKRAAllocation records
    for a specific employee and year(s). This is called automatically when
    KRAs or goals are assigned/updated/deleted.
    
    Args:
        employee_id: Employee ID to sync
        years: List of years (or single year as int/str) to sync. If None, 
               will determine from employee's goals and KRA assignments
        updated_by: User who triggered the update (optional)
    
    Returns:
        dict with 'synced_years' list and any errors
    """
    try:
        if years is None:
            # Auto-detect years from employee's goals and KRA assignments
            # Get all years from goals
            goals = db.session.query(Goal).filter_by(employee_id=employee_id).all()
            years_from_goals = set()
            for goal in goals:
                if goal.start_date:
                    years_from_goals.add(goal.start_date.year)
            
            # Get all years from KRAs
            assignments = db.session.query(KRAAssignment).filter_by(employee_id=employee_id).all()
            years_from_kras = set()
            for assignment in assignments:
                if assignment.kra and assignment.kra.year:
                    years_from_kras.add(assignment.kra.year)
            
            # Combine both sets
            years = list(years_from_goals.union(years_from_kras))
        
        # Ensure years is a list
        if not isinstance(years, list):
            years = [years]
        
        # Convert to integers
        years = [int(y) for y in years if y is not None]
        
        if not years:
            return {'synced_years': [], 'errors': []}
        
        synced_years = []
        errors = []
        
        for year in years:
            try:
                # Build allocation data from existing tables
                allocation_data = build_allocation_data(employee_id, year)
                
                # Check if allocation already exists
                existing = db.session.query(OverallKRAAllocation).filter_by(
                    employee_id=employee_id,
                    year=year
                ).first()
                
                if existing:
                    # Update existing - always update even if empty to reflect current state
                    existing.allocation_data = allocation_data
                    existing.updated_at = datetime.utcnow()
                    if updated_by:
                        existing.updated_by = updated_by
                    flag_modified(existing, 'allocation_data')
                    logger.debug(f"Updated allocation for employee {employee_id}, year {year} - KRAs: {len(allocation_data.get('kra_allocations', []))}")
                else:
                    # Create new only if there are KRA allocations
                    if allocation_data.get('kra_allocations'):
                        new_allocation = OverallKRAAllocation(
                            employee_id=employee_id,
                            year=year,
                            allocation_data=allocation_data,
                            created_by=updated_by or 'system',
                            updated_by=updated_by or 'system'
                        )
                        db.session.add(new_allocation)
                        logger.debug(f"Created new allocation for employee {employee_id}, year {year} - KRAs: {len(allocation_data.get('kra_allocations', []))}")
                    else:
                        logger.debug(f"No KRA allocations found for employee {employee_id}, year {year} - skipping creation")
                
                synced_years.append(year)
                
            except Exception as year_error:
                logger.error(f"Error syncing allocation for employee {employee_id}, year {year}: {year_error}")
                errors.append(f"Year {year}: {str(year_error)}")
                continue
        
        # Commit all changes
        if synced_years:
            db.session.commit()
        
        return {
            'synced_years': synced_years,
            'errors': errors
        }
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error in sync_employee_allocation for employee {employee_id}: {e}")
        return {
            'synced_years': [],
            'errors': [str(e)]
        }


@overall_kra_bp.route('/overall-kra-allocations', methods=['GET'])
@jwt_required()
@require_permission('kra-view')
def get_overall_allocations():
    """
    Get all overall KRA allocations (frontend will handle filtering)
    """
    try:
        # Fetch all allocations (no backend filtering)
        query = db.session.query(OverallKRAAllocation)
        allocations = query.order_by(OverallKRAAllocation.year.desc(), OverallKRAAllocation.employee_id).all()
        
        # Enrich allocations with start_date for goals if missing (for backward compatibility)
        allocations_data = []
        updated_allocations = []
        for alloc in allocations:
            alloc_dict = alloc.to_dict()
            
            # Enrich goals with missing fields (for backward compatibility with older data)
            kra_allocations = alloc_dict.get('allocation_data', {}).get('kra_allocations', [])
            needs_update = False
            for kra_alloc in kra_allocations:
                # Add KRA year if missing (for backward compatibility)
                if 'kra_year' not in kra_alloc or kra_alloc.get('kra_year') is None:
                    kra_id = kra_alloc.get('kra_id')
                    if kra_id:
                        kra_obj = db.session.query(KRA).get(kra_id)
                        if kra_obj and kra_obj.year:
                            kra_alloc['kra_year'] = kra_obj.year
                            needs_update = True  # Mark that we need to update the database
                
                goals = kra_alloc.get('goals', [])
                for goal in goals:
                    goal_obj = db.session.query(Goal).get(goal.get('goal_id'))
                    if goal_obj:
                        # Add start_date if missing
                        if 'start_date' not in goal or goal.get('start_date') is None:
                            if goal_obj.start_date:
                                goal['start_date'] = goal_obj.start_date.isoformat()
                        
                        # Add end_date (target_date) if missing
                        if 'end_date' not in goal or goal.get('end_date') is None:
                            if goal_obj.target_date:
                                goal['end_date'] = goal_obj.target_date.isoformat()
                        
                        # Add status if missing
                        if 'status' not in goal or goal.get('status') is None:
                            goal['status'] = goal_obj.status or 'N/A'
                        
                        # Add quarter if missing (derive from start_date)
                        if 'quarter' not in goal or goal.get('quarter') is None:
                            if goal_obj.start_date:
                                goal['quarter'] = get_quarter_from_date(goal_obj.start_date)
                        
                        # Remove rated_by field if it exists (migration cleanup)
                        if 'rated_by' in goal:
                            del goal['rated_by']
                            needs_update = True
                        
                        # Enrich rated_by_id if missing (for backward compatibility with old data)
                        if 'rated_by_id' not in goal or goal.get('rated_by_id') is None:
                            # Try to get from goal object if available
                            if goal_obj.rating_given_by:
                                rated_by_id = resolve_employee_name_to_id(goal_obj.rating_given_by)
                                if rated_by_id:
                                    goal['rated_by_id'] = rated_by_id
                                    needs_update = True
            
            # Update the database record if we enriched it with KRA years
            if needs_update:
                alloc.allocation_data = alloc_dict['allocation_data']
                flag_modified(alloc, 'allocation_data')
                updated_allocations.append(alloc)
            
            allocations_data.append(alloc_dict)
        
        # Commit any updates we made to enrich allocations with KRA years
        if updated_allocations:
            try:
                db.session.commit()
                logger.debug(f"Updated {len(updated_allocations)} allocations with KRA years")
            except Exception as commit_error:
                logger.warning(f"Error committing enriched allocation data: {commit_error}")
                db.session.rollback()
        
        return jsonify(allocations_data), 200
        
    except Exception as e:
        logger.error(f"Error fetching overall KRA allocations: {e}")
        return jsonify({'error': 'Failed to fetch overall KRA allocations'}), 500


@overall_kra_bp.route('/overall-kra-allocations/generate', methods=['POST'])
@jwt_required()
@require_permission('kra-edit')
def generate_allocations():
    """Generate/Update overall KRA allocations for employees"""
    try:
        data = request.get_json()
        year = data.get('year')
        employee_ids = data.get('employee_ids', [])  # Empty list means all employees
        
        if not year:
            return jsonify({'error': 'Year is required'}), 400
        
        # Get employees to process
        if employee_ids:
            employees = db.session.query(Employee).filter(Employee.id.in_(employee_ids)).all()
        else:
            employees = db.session.query(Employee).all()
        
        created_count = 0
        updated_count = 0
        
        for employee in employees:
            # Build allocation data from existing tables
            allocation_data = build_allocation_data(employee.id, year)
            
            # Skip if no KRA allocations found
            if not allocation_data.get('kra_allocations'):
                continue
            
            # Check if allocation already exists
            existing = db.session.query(OverallKRAAllocation).filter_by(
                employee_id=employee.id,
                year=year
            ).first()
            
            if existing:
                # Update existing
                existing.allocation_data = allocation_data
                existing.updated_at = datetime.utcnow()
                existing.updated_by = get_jwt_identity()
                flag_modified(existing, 'allocation_data')
                updated_count += 1
            else:
                # Create new
                new_allocation = OverallKRAAllocation(
                    employee_id=employee.id,
                    year=year,
                    allocation_data=allocation_data,
                    created_by=get_jwt_identity(),
                    updated_by=get_jwt_identity()
                )
                db.session.add(new_allocation)
                created_count += 1
        
        db.session.commit()
        
        return jsonify({
            'message': f'Successfully generated allocations for {year}',
            'created': created_count,
            'updated': updated_count,
            'total_processed': len(employees)
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error generating overall KRA allocations: {e}")
        return jsonify({'error': 'Failed to generate overall KRA allocations'}), 500


@overall_kra_bp.route('/overall-kra-allocations/<int:allocation_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-edit')
def update_allocation(allocation_id):
    """Update a specific overall KRA allocation"""
    try:
        allocation = db.session.query(OverallKRAAllocation).get(allocation_id)
        if not allocation:
            return jsonify({'error': 'Allocation not found'}), 404
        
        data = request.get_json()
        
        if 'allocation_data' in data:
            allocation_data = data['allocation_data']
            
            # Clean up allocation_data: remove rated_by and ensure rated_by_id is populated
            if isinstance(allocation_data, dict) and 'kra_allocations' in allocation_data:
                for kra_alloc in allocation_data.get('kra_allocations', []):
                    if 'goals' in kra_alloc:
                        for goal in kra_alloc['goals']:
                            # Remove rated_by field if it exists
                            if 'rated_by' in goal:
                                del goal['rated_by']
                            
                            # If rated_by_id is missing but we have a goal_id, try to get it from the Goal table
                            if not goal.get('rated_by_id') and goal.get('goal_id'):
                                goal_obj = db.session.query(Goal).get(goal.get('goal_id'))
                                if goal_obj and goal_obj.rating_given_by:
                                    rated_by_id = resolve_employee_name_to_id(goal_obj.rating_given_by)
                                    if rated_by_id:
                                        goal['rated_by_id'] = rated_by_id
            
            allocation.allocation_data = allocation_data
            flag_modified(allocation, 'allocation_data')
        
        if 'year' in data:
            allocation.year = data['year']
        
        allocation.updated_at = datetime.utcnow()
        allocation.updated_by = get_jwt_identity()
        
        db.session.commit()
        
        return jsonify(allocation.to_dict()), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating overall KRA allocation: {e}")
        return jsonify({'error': 'Failed to update overall KRA allocation'}), 500


@overall_kra_bp.route('/overall-kra-allocations/<int:allocation_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-delete')
def delete_allocation(allocation_id):
    """Delete a specific overall KRA allocation"""
    try:
        allocation = db.session.query(OverallKRAAllocation).get(allocation_id)
        if not allocation:
            return jsonify({'error': 'Allocation not found'}), 404
        
        db.session.delete(allocation)
        db.session.commit()
        
        return jsonify({'message': 'Allocation deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting overall KRA allocation: {e}")
        return jsonify({'error': 'Failed to delete overall KRA allocation'}), 500

