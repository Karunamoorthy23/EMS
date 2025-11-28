from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from database.models import db, Project, Employee, ProjectAllocation, Customer
from sqlalchemy import and_, or_, func
from datetime import datetime, timedelta
import logging
import os
import json
import re
from gemini_integration import analyze_project_with_gemini

gantt_bp = Blueprint('gantt', __name__)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------
# GET GANTT PROJECTS
# ---------------------------------------------------------------------
@gantt_bp.route('/projects', methods=['GET'])
@jwt_required()
def get_gantt_projects():
    """Get projects data formatted for Gantt chart"""
    try:
        current_user = get_jwt_identity()
        logger.info(f"User {current_user} requesting Gantt projects data")

        status_filter = request.args.get('status', 'all')
        practice_filter = request.args.get('practice', 'all')
        project_manager_filter = request.args.get('project_manager', 'all')
        customer_filter = request.args.get('customer', 'all')
        start_date_filter = request.args.get('start_date')
        end_date_filter = request.args.get('end_date')

        query = db.session.query(Project).filter(Project.status != 'Archived')

        if status_filter != 'all':
            query = query.filter(Project.status == status_filter)
        if practice_filter != 'all':
            query = query.filter(Project.practice == practice_filter)
        if project_manager_filter != 'all':
            query = query.filter(Project.project_manager_id == int(project_manager_filter))
        if customer_filter != 'all':
            query = query.filter(Project.customer_id == int(customer_filter))
        if start_date_filter:
            query = query.filter(Project.start_date >= start_date_filter)
        if end_date_filter:
            query = query.filter(Project.end_date <= end_date_filter)

        projects = query.all()
        gantt_data = []

        for project in projects:
            project_manager_name = "Unassigned"
            if project.project_manager_id:
                manager = db.session.query(Employee).filter(Employee.id == project.project_manager_id).first()
                if manager:
                    project_manager_name = f"{manager.first_name} {manager.last_name}"

            customer_name = None
            if project.customer_id:
                customer = db.session.query(Customer).filter(Customer.id == project.customer_id).first()
                if customer:
                    customer_name = customer.name

            progress = 0
            if project.start_date and project.end_date:
                today = datetime.now().date()
                total_days = (project.end_date - project.start_date).days
                if total_days > 0:
                    elapsed_days = (today - project.start_date).days
                    progress = min(max((elapsed_days / total_days) * 100, 0), 100)
            if project.progress_percentage is not None:
                progress = project.progress_percentage

            gantt_data.append({
                'id': f"project_{project.id}",
                'text': project.name,
                'start_date': project.start_date.isoformat() if project.start_date else None,
                'end_date': project.end_date.isoformat() if project.end_date else None,
                'progress': progress / 100,
                'type': 'project',
                'open': False,
                'parent': 0,
                'project_manager': project_manager_name,
                'practice': project.practice,
                'status': project.status,
                'customer': customer_name,
                'description': project.description,
                'priority': project.priority,
                'budget': float(project.budget) if project.budget else None,
                'spent_budget': float(project.spent_budget) if project.spent_budget else 0
            })

        logger.info(f"Returning {len(gantt_data)} projects for Gantt chart")
        return jsonify({'success': True, 'data': gantt_data})

    except Exception as e:
        logger.exception("Error fetching Gantt projects")
        return jsonify({'success': False, 'error': 'Failed to fetch Gantt projects data'}), 500

# ---------------------------------------------------------------------
# GET GANTT ALLOCATIONS
# ---------------------------------------------------------------------
@gantt_bp.route('/allocations', methods=['GET'])
@jwt_required()
def get_gantt_allocations():
    """Get employee allocations formatted for Gantt chart"""
    try:
        current_user = get_jwt_identity()
        logger.info(f"User {current_user} requesting Gantt allocations data")

        project_id = request.args.get('project_id')
        employee_id = request.args.get('employee_id')
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')

        query = db.session.query(
            ProjectAllocation,
            Project.name.label('project_name'),
            Employee.first_name,
            Employee.last_name,
            Employee.id.label('employee_id')
        ).join(Project, ProjectAllocation.project_id == Project.id)\
         .join(Employee, ProjectAllocation.employee_id == Employee.id)\
         .filter(ProjectAllocation.status == 'Active')

        if project_id:
            query = query.filter(ProjectAllocation.project_id == int(project_id))
        if employee_id:
            query = query.filter(ProjectAllocation.employee_id == int(employee_id))
        if start_date:
            query = query.filter(ProjectAllocation.end_date >= start_date)
        if end_date:
            query = query.filter(ProjectAllocation.start_date <= end_date)

        allocations = query.all()
        gantt_tasks = []

        for allocation, project_name, first_name, last_name, emp_id in allocations:
            gantt_tasks.append({
                'id': f"allocation_{allocation.id}",
                'text': f"{first_name} {last_name} - {project_name}",
                'start_date': allocation.start_date.isoformat() if allocation.start_date else None,
                'end_date': allocation.end_date.isoformat() if allocation.end_date else None,
                'progress': 0,
                'type': 'task',
                'parent': f"project_{allocation.project_id}",
                'employee_id': emp_id,
                'employee_name': f"{first_name} {last_name}",
                'project_name': project_name,
                'allocation_percentage': allocation.allocation_percentage,
                'role': allocation.role or 'Not specified'
            })

        logger.info(f"Returning {len(gantt_tasks)} allocations for Gantt chart")
        return jsonify({'success': True, 'data': gantt_tasks})

    except Exception as e:
        logger.exception("Error fetching Gantt allocations")
        return jsonify({'success': False, 'error': 'Failed to fetch Gantt allocations data'}), 500

# ---------------------------------------------------------------------
# AI-GENERATED GANTT
# ---------------------------------------------------------------------
@gantt_bp.route('/ai-generate/<int:project_id>', methods=['POST'])
@jwt_required()
def generate_ai_gantt(project_id):
    """Generate Gantt chart data using Gemini AI analysis of project files"""
    try:
        current_user = get_jwt_identity()
        logger.info(f"User {current_user} requesting AI Gantt generation for project {project_id}")

        project = Project.query.get_or_404(project_id)

        # Check if project is archived - prevent AI generation on archived projects
        if project.status == 'Archived':
            logger.warning(f"Attempted AI generation on archived project {project_id}")
            return jsonify({
                'success': False,
                'error': 'Cannot generate AI plan for archived projects.'
            }), 400

        # Check if project_file_contents exists
        if not project.project_file_contents:
            logger.warning(f"Project {project_id} has no project_file_contents")
            # Check if project has a file but no parsed contents
            if project.project_files:
                return jsonify({
                    'success': False, 
                    'error': 'Project file uploaded but contents not parsed yet. The file needs to be processed to extract contents for AI analysis. Please contact an administrator or re-upload the file.'
                }), 400
            else:
                return jsonify({
                    'success': False, 
                    'error': 'No project file found. Please upload a project file first (e.g., DOCX, PDF) in the project edit modal.'
                }), 400

        # Normalize project_file_contents - handle both string (JSON) and parsed formats
        project_contents = project.project_file_contents
        
        # Log the type and a sample for debugging
        logger.info(f"Project {project_id} - project_file_contents type: {type(project_contents)}")
        
        # Handle different data types from database
        if project_contents is None:
            logger.error(f"Project {project_id} - project_file_contents is None")
            return jsonify({
                'success': False, 
                'error': 'Project file contents is null. Please re-upload the project file.'
            }), 400
        
        # Try to handle as string (JSON string)
        if isinstance(project_contents, str):
            logger.info(f"Project {project_id} - project_file_contents is string, length: {len(project_contents)}")
            if not project_contents.strip():
                logger.error(f"Project {project_id} - project_file_contents is empty string")
                return jsonify({
                    'success': False, 
                    'error': 'Project file contents is empty. Please re-upload the project file.'
                }), 400
            
            logger.info(f"First 200 chars: {project_contents[:200]}")
            try:
                project_contents = json.loads(project_contents)
                logger.info(f"Successfully parsed JSON string, result type: {type(project_contents)}")
            except (json.JSONDecodeError, TypeError) as e:
                logger.error(f"Failed to parse project_file_contents as JSON: {e}")
                logger.error(f"Full content (first 500 chars): {project_contents[:500]}")
                return jsonify({
                    'success': False, 
                    'error': f'Invalid project file contents format (not valid JSON): {str(e)}. Please re-upload the project file.'
                }), 400
        
        # Handle already parsed formats
        if isinstance(project_contents, list):
            logger.info(f"Project {project_id} - project_file_contents is a list with {len(project_contents)} items")
            if not project_contents:
                logger.warning(f"Project {project_id} - project_file_contents is an empty list")
                return jsonify({
                    'success': False, 
                    'error': 'Project file contents is empty. Please re-upload the project file.'
                }), 400
        elif isinstance(project_contents, dict):
            logger.info(f"Project {project_id} - project_file_contents is a dict with keys: {list(project_contents.keys())}")
            # If it's a single dict, wrap it in a list
            project_contents = [project_contents]
            logger.info("Wrapped dict in list")
        else:
            logger.error(f"Project {project_id} - project_file_contents is unexpected type: {type(project_contents)}")
            return jsonify({
                'success': False, 
                'error': f'Invalid project file contents format: expected list or dict, got {type(project_contents).__name__}. Please re-upload the project file.'
            }), 400

        # Validate list structure - ensure items are dicts
        if project_contents and isinstance(project_contents[0], dict):
            logger.info(f"Project {project_id} - Sample item keys: {list(project_contents[0].keys())}")
        elif project_contents:
            logger.warning(f"Project {project_id} - First item is not a dict: {type(project_contents[0])}")

        data = request.get_json(silent=True) or {}
        user_feedback = data.get('user_feedback')
        logger.info(f"Received user_feedback for AI generate: {user_feedback}")
        overrides = {'user_feedback': user_feedback} if user_feedback else None
        analysis_result = analyze_project_with_gemini(project_contents, overrides)

        # --- Validate and sanitize Gemini output ---
        if not analysis_result:
            return jsonify({'success': False, 'error': 'Empty response from AI'}), 500

        if isinstance(analysis_result, str):
            raw_output = analysis_result.strip()
            if raw_output.startswith("```"):
                raw_output = re.sub(r"^```(json)?", "", raw_output)
                raw_output = re.sub(r"```$", "", raw_output)
            raw_output = raw_output.replace("\r", "").strip()

            try:
                analysis_result = json.loads(raw_output)
            except json.JSONDecodeError as e:
                logger.error(f"Gemini invalid JSON: {e}\nRaw output:\n{raw_output[:500]}")
                return jsonify({'success': False, 'error': f"Gemini returned invalid JSON: {e}"}), 500

        if not isinstance(analysis_result, dict):
            logger.error(f"Gemini returned unexpected type: {type(analysis_result)} -> {analysis_result}")
            return jsonify({'success': False, 'error': 'Unexpected AI output format'}), 500

        # Normalize: if error or missing/empty milestones, synthesize a plan from file contents
        def _synthesize_from_contents(contents):
            """Create a fallback plan if AI analysis fails"""
            # Normalize contents - handle both string and list/dict formats
            normalized_contents = contents
            if isinstance(contents, str):
                try:
                    normalized_contents = json.loads(contents)
                except (json.JSONDecodeError, TypeError):
                    logger.warning("Could not parse project_file_contents as JSON, using empty fallback")
                    normalized_contents = []
            
            if not normalized_contents:
                logger.warning("No project file contents available for synthesis")
                return {
                    'milestones': [{
                        'id': 'ms1',
                        'title': 'Initial Planning',
                        'description': 'Synthesized plan from project file contents',
                        'priority': 'High',
                        'tasks': [{
                            'id': 't1',
                            'title': 'Project Setup',
                            'description': 'Set up project environment and dependencies',
                            'priority': 'High',
                            'depends_on': [],
                            'duration_days': 2,
                            'start_offset_days': 0,
                            'estimate_level': 'inferred',
                            'subtasks': [
                                {
                                    'id': 'st1',
                                    'title': 'Initialize project structure',
                                    'description': 'Set up basic project files',
                                    'duration_days': 1,
                                    'start_offset_days': 0
                                },
                                {
                                    'id': 'st2',
                                    'title': 'Configure dependencies',
                                    'description': 'Install and configure required packages',
                                    'duration_days': 1,
                                    'start_offset_days': 1
                                }
                            ]
                        }]
                    }],
                    'notes': 'Synthesized because AI response was missing or invalid.'
                }

            # Ensure it's a list
            if not isinstance(normalized_contents, list):
                if isinstance(normalized_contents, dict):
                    normalized_contents = [normalized_contents]
                else:
                    normalized_contents = []

            # Extract filenames from contents - handle both dict and string items
            filenames = []
            for item in normalized_contents:
                if isinstance(item, dict):
                    filename = item.get('filename')
                    if filename:
                        filenames.append(filename)
                elif isinstance(item, str):
                    filenames.append(item)
            
            selected = [f for f in filenames if not any(x in f.lower() for x in ['node_modules', 'dist/', 'build/', '.git/', '__pycache__', 'venv/', 'env/'])]
            selected = selected[:8] if selected else ['README.md']
            tasks = []
            start = 0
            for i, name in enumerate(selected, start=1):
                tasks.append({
                    'id': f't{i}',
                    'title': f"Implement: {name.split('/')[-1]}",
                    'description': f"Work related to {name}",
                    'priority': 'Medium',
                    'depends_on': [f't{i-1}'] if i > 1 else [],
                    'duration_days': 2 if i <= 3 else 3,
                    'start_offset_days': start,
                    'estimate_level': 'inferred',
                    'subtasks': [
                        {
                            'id': f'st{i}1',
                            'title': f'Analyze {name.split("/")[-1]}',
                            'description': f'Review and understand {name}',
                            'duration_days': 1,
                            'start_offset_days': 0
                        },
                        {
                            'id': f'st{i}2',
                            'title': f'Implement {name.split("/")[-1]}',
                            'description': f'Complete implementation for {name}',
                            'duration_days': 1,
                            'start_offset_days': 1
                        }
                    ]
                })
                start += 2 if i <= 3 else 3
            return {
                'milestones': [{
                    'id': 'ms1',
                    'title': 'Initial Planning',
                    'description': 'Synthesized plan from project file contents',
                    'priority': 'High',
                    'tasks': tasks
                }],
                'notes': 'Synthesized because AI response was missing or invalid.'
            }

        # Validate analysis result
        if 'error' in analysis_result:
            logger.error(f"Gemini analysis failed: {analysis_result['error']}")
            analysis_result = _synthesize_from_contents(project_contents)

        if 'milestones' not in analysis_result or not isinstance(analysis_result['milestones'], list) or len(analysis_result['milestones']) == 0:
            logger.error(f"Gemini response missing/empty 'milestones': {analysis_result}")
            analysis_result = _synthesize_from_contents(project_contents)
        
        # Log milestone count for debugging
        milestone_count = len(analysis_result.get('milestones', []))
        total_tasks = sum(len(m.get('tasks', [])) for m in analysis_result.get('milestones', []))
        logger.info(f"AI analysis generated {milestone_count} milestones with {total_tasks} total tasks")

        # Enforce strict date alignment with project boundaries
        analysis_result = enforce_date_boundaries(analysis_result, project.start_date, project.end_date)

        # Inject absolute dates into analysis_result so it persists with concrete dates
        analysis_result = inject_absolute_dates(analysis_result, project.start_date, project.end_date)

        # Save the AI plan and update status to inprogress
        project.ai_plan = analysis_result
        project.ai_plan_status = 'inprogress'
        try:
            db.session.commit()
        except Exception as e:
            if 'StaleDataError' in str(type(e)) or 'stale' in str(e).lower():
                logger.warning(f"StaleDataError during commit for project {project_id}, refreshing and retrying")
                db.session.refresh(project)
                db.session.commit()
            else:
                raise

        gantt_data = convert_gemini_to_gantt(analysis_result, project)
        logger.info(f"Successfully generated AI Gantt chart for project {project_id}")

        return jsonify({'success': True, 'data': gantt_data, 'analysis': analysis_result})

    except Exception as e:
        logger.exception(f"Error generating AI Gantt chart for project {project_id}")
        return jsonify({'success': False, 'error': f"Failed to generate AI Gantt chart: {str(e)}"}), 500

# ---------------------------------------------------------------------
# SAVE AI PLAN
# ---------------------------------------------------------------------
@gantt_bp.route('/save-ai-plan/<int:project_id>', methods=['POST'])
@jwt_required()
def save_ai_plan(project_id):
    """Save AI-generated plan to project database"""
    try:
        current_user = get_jwt_identity()
        logger.info(f"User {current_user} saving AI plan for project {project_id}")

        project = Project.query.get_or_404(project_id)
        data = request.get_json()

        if not data or 'ai_plan' not in data:
            return jsonify({'success': False, 'error': 'AI plan data is required'}), 400

        ai_plan = data['ai_plan']
        if not isinstance(ai_plan, dict):
            return jsonify({'success': False, 'error': 'AI plan must be a valid object'}), 400

        # Save AI plan to project
        project.ai_plan = ai_plan
        project.ai_plan_status = 'completed'
        db.session.commit()

        logger.info(f"AI plan saved successfully for project {project_id}")
        return jsonify({'success': True, 'message': 'AI plan saved successfully'})

    except Exception as e:
        db.session.rollback()
        logger.exception(f"Error saving AI plan for project {project_id}")
        return jsonify({'success': False, 'error': f"Failed to save AI plan: {str(e)}"}), 500

# ---------------------------------------------------------------------
# TIMELINE VIEW
# ---------------------------------------------------------------------
@gantt_bp.route('/timeline', methods=['GET'])
@jwt_required()
def get_gantt_timeline():
    try:
        current_user = get_jwt_identity()
        logger.info(f"User {current_user} requesting Gantt timeline data")

        projects_response = get_gantt_projects()
        if projects_response.status_code != 200:
            return projects_response
        projects_data = projects_response.get_json()['data']

        allocations_response = get_gantt_allocations()
        if allocations_response.status_code != 200:
            return allocations_response
        allocations_data = allocations_response.get_json()['data']

        timeline_data = projects_data + allocations_data
        timeline_data.sort(key=lambda x: x.get('start_date') or '9999-12-31')

        logger.info(f"Returning combined timeline with {len(timeline_data)} items")
        return jsonify({'success': True, 'data': timeline_data})

    except Exception as e:
        logger.exception("Error fetching Gantt timeline")
        return jsonify({'success': False, 'error': 'Failed to fetch Gantt timeline data'}), 500

# ---------------------------------------------------------------------
# PROJECT PROGRESS UPDATE
# ---------------------------------------------------------------------
@gantt_bp.route('/projects/<int:project_id>/progress', methods=['PUT'])
@jwt_required()
def update_project_progress(project_id):
    try:
        current_user = get_jwt_identity()
        logger.info(f"User {current_user} updating progress for project {project_id}")

        project = Project.query.get_or_404(project_id)
        data = request.get_json()

        if not data or 'progress' not in data:
            return jsonify({'success': False, 'error': 'Progress value is required'}), 400

        progress = data['progress']
        if not isinstance(progress, (int, float)) or progress < 0 or progress > 100:
            return jsonify({'success': False, 'error': 'Progress must be between 0 and 100'}), 400

        project.progress_percentage = progress
        db.session.commit()

        logger.info(f"Project {project_id} progress updated to {progress}%")
        return jsonify({'success': True, 'message': 'Progress updated', 'progress': progress})

    except Exception as e:
        db.session.rollback()
        logger.exception(f"Error updating project progress {project_id}")
        return jsonify({'success': False, 'error': 'Failed to update project progress'}), 500

# ---------------------------------------------------------------------
# FILTERS
# ---------------------------------------------------------------------
@gantt_bp.route('/filters', methods=['GET'])
@jwt_required()
def get_gantt_filters():
    try:
        current_user = get_jwt_identity()
        logger.info(f"User {current_user} requesting Gantt filter options")

        statuses = db.session.query(Project.status).distinct().filter(Project.status.isnot(None)).all()
        practices = db.session.query(Project.practice).distinct().filter(Project.practice.isnot(None)).all()
        managers = db.session.query(Employee.id, Employee.first_name, Employee.last_name)\
            .join(Project, Employee.id == Project.project_manager_id).distinct().all()
        customers = db.session.query(Customer).all()

        return jsonify({
            'success': True,
            'filters': {
                'status': [{'value': s[0], 'label': s[0]} for s in statuses],
                'practice': [{'value': p[0], 'label': p[0]} for p in practices],
                'project_manager': [{'value': str(m.id), 'label': f"{m.first_name} {m.last_name}"} for m in managers],
                'customer': [{'value': str(c.id), 'label': c.name} for c in customers]
            }
        })

    except Exception as e:
        logger.exception("Error fetching Gantt filters")
        return jsonify({'success': False, 'error': 'Failed to fetch Gantt filter options'}), 500

# ---------------------------------------------------------------------
# HELPER: Enforce Date Boundaries
# ---------------------------------------------------------------------
def enforce_date_boundaries(analysis_result, project_start_date, project_end_date):
    """Enforce strict date alignment between project, milestones, and tasks"""
    if not project_start_date or not project_end_date:
        logger.warning("Project start or end date missing, skipping date boundary enforcement")
        return analysis_result

    project_duration_days = (project_end_date - project_start_date).days
    if project_duration_days <= 0:
        logger.warning("Invalid project duration, skipping date boundary enforcement")
        return analysis_result

    milestones = analysis_result.get('milestones', [])
    if not milestones:
        return analysis_result

    # Calculate total duration needed by all tasks and subtasks
    total_required_days = 0
    for milestone in milestones:
        tasks = milestone.get('tasks', [])
        for task in tasks:
            task_offset = task.get('start_offset_days', 0)
            task_duration = task.get('duration_days', 1)
            task_end_offset = task_offset + task_duration

            # Check subtasks
            subtasks = task.get('subtasks', [])
            for sub in subtasks:
                sub_offset = sub.get('start_offset_days', 0)
                sub_duration = sub.get('duration_days', 1)
                sub_end_offset = task_offset + sub_offset + sub_duration
                task_end_offset = max(task_end_offset, sub_end_offset)

            total_required_days = max(total_required_days, task_end_offset)

    # If total required days exceeds project duration, scale down proportionally
    if total_required_days > project_duration_days:
        scale_factor = project_duration_days / total_required_days
        logger.info(f"Scaling down timeline by factor {scale_factor:.2f} to fit project duration")

        for milestone in milestones:
            tasks = milestone.get('tasks', [])
            for task in tasks:
                # Scale task offset and duration
                original_offset = task.get('start_offset_days', 0)
                original_duration = task.get('duration_days', 1)
                task['start_offset_days'] = int(original_offset * scale_factor)
                task['duration_days'] = max(1, int(original_duration * scale_factor))

                # Scale subtasks
                subtasks = task.get('subtasks', [])
                for sub in subtasks:
                    sub_original_offset = sub.get('start_offset_days', 0)
                    sub_original_duration = sub.get('duration_days', 1)
                    sub['start_offset_days'] = int(sub_original_offset * scale_factor)
                    sub['duration_days'] = max(1, int(sub_original_duration * scale_factor))

        # Recalculate total required days after scaling
        total_required_days = int(total_required_days * scale_factor)

    # Ensure first milestone starts exactly on project start date (offset 0)
    if milestones:
        first_milestone = milestones[0]
        first_task = first_milestone.get('tasks', [{}])[0] if first_milestone.get('tasks') else {}
        if 'start_offset_days' in first_task:
            offset_adjustment = first_task['start_offset_days']
            if offset_adjustment > 0:
                # Shift all offsets to start from 0
                for milestone in milestones:
                    tasks = milestone.get('tasks', [])
                    for task in tasks:
                        if 'start_offset_days' in task:
                            task['start_offset_days'] = max(0, task['start_offset_days'] - offset_adjustment)

    # Distribute extra days proportionally based on task complexity (duration as proxy)
    if total_required_days < project_duration_days:
        extra_days = project_duration_days - total_required_days
        logger.info(f"Distributing {extra_days} extra days proportionally across tasks and subtasks")

        # Collect all tasks and subtasks with their current durations
        all_items = []
        total_weight = 0

        for milestone in milestones:
            tasks = milestone.get('tasks', [])
            for task in tasks:
                task_duration = task.get('duration_days', 1)
                all_items.append(task)
                total_weight += task_duration

                subtasks = task.get('subtasks', [])
                for sub in subtasks:
                    sub_duration = sub.get('duration_days', 1)
                    all_items.append(sub)
                    total_weight += sub_duration

        # Distribute extra days proportionally
        if total_weight > 0 and all_items:
            for item in all_items:
                item_duration = item.get('duration_days', 1)
                # Calculate proportional share of extra days
                proportional_extra = int((item_duration / total_weight) * extra_days)
                item['duration_days'] = item_duration + proportional_extra

            # Handle any remaining days due to rounding (add to last item)
            new_total_required = 0
            for milestone in milestones:
                tasks = milestone.get('tasks', [])
                for task in tasks:
                    task_end_offset = task.get('start_offset_days', 0) + task.get('duration_days', 1)
                    subtasks = task.get('subtasks', [])
                    for sub in subtasks:
                        sub_end_offset = task.get('start_offset_days', 0) + sub.get('start_offset_days', 0) + sub.get('duration_days', 1)
                        task_end_offset = max(task_end_offset, sub_end_offset)
                    new_total_required = max(new_total_required, task_end_offset)

            if new_total_required < project_duration_days:
                remaining_days = project_duration_days - new_total_required
                if all_items:
                    all_items[-1]['duration_days'] += remaining_days

    logger.info(f"Enforced date boundaries: project spans {project_duration_days} days, timeline fits within bounds")
    return analysis_result

# ---------------------------------------------------------------------
# HELPER: Convert Gemini Output to Gantt
# ---------------------------------------------------------------------
def convert_gemini_to_gantt(gemini_output, project):
    """Convert Gemini AI analysis output to Gantt chart format"""
    gantt_data = [{
        'id': f"project_{project.id}",
        'text': project.name,
        'start_date': project.start_date.isoformat() if project.start_date else None,
        'end_date': project.end_date.isoformat() if project.end_date else None,
        'progress': (project.progress_percentage or 0) / 100,
        'type': 'project',
        'open': True,
        'parent': 0,
        'description': project.description,
        'ai_generated': False
    }]

    # Use project start date or today as fallback
    base_date = project.start_date
    if not base_date:
        base_date = datetime.now().date()
        logger.warning(f"Project {project.id} has no start_date, using today as base")

    if 'milestones' in gemini_output and isinstance(gemini_output['milestones'], list):
        item_counter = 1
        global_task_counter = 1
        
        for milestone_idx, milestone in enumerate(gemini_output['milestones']):
            if not isinstance(milestone, dict):
                continue
                
            milestone_id = milestone.get('id', f"ms{milestone_idx+1}")
            milestone_gantt_id = f"milestone_{milestone_id}"
            
            # Prepare milestone; compute dates after tasks parsed
            ms_record = {
                'id': milestone_gantt_id,
                'text': milestone.get('title', f'Milestone {milestone_idx+1}'),
                'type': 'milestone',
                'parent': f"project_{project.id}",
                'progress': 0,
                'ai_generated': True,
                'milestone': True,
                'priority': milestone.get('priority', 'High')
            }

            gantt_data.append(ms_record)

            ms_start_dates = []
            ms_end_dates = []
            
            # Track cumulative offset for tasks within milestone
            cumulative_task_offset = 0

            tasks = milestone.get('tasks', [])
            if not isinstance(tasks, list):
                tasks = []
            
            for task_idx, task in enumerate(tasks):
                if not isinstance(task, dict):
                    continue
                    
                task_id = task.get('id', f"t{global_task_counter}")
                task_gantt_id = f"ai_task_{global_task_counter}"
                global_task_counter += 1
                
                # Calculate task dates
                start_date = end_date = None
                
                # Get task offset (cumulative from project start)
                task_offset_days = task.get('start_offset_days')
                if task_offset_days is None:
                    task_offset_days = cumulative_task_offset
                else:
                    task_offset_days = max(0, int(task_offset_days))
                
                # Calculate absolute start date
                start_date = base_date + timedelta(days=int(task_offset_days))
                
                # Calculate end date
                duration_days = task.get('duration_days', 3)
                if duration_days:
                    duration_days = max(1, int(duration_days))
                    end_date = start_date + timedelta(days=duration_days - 1)  # End date is inclusive
                else:
                    end_date = start_date
                
                # Update cumulative offset for next task
                cumulative_task_offset = task_offset_days + duration_days

                gantt_task = {
                    'id': task_gantt_id,
                    'text': task.get('title', f'Task {task_idx+1}'),
                    'type': 'task',
                    'parent': milestone_gantt_id,
                    'progress': 0,
                    'ai_generated': True,
                    'depends_on': task.get('depends_on', []),
                    'duration_days': duration_days,
                    'start_offset_days': task_offset_days,
                    'estimate_level': task.get('estimate_level', 'inferred'),
                    'priority': task.get('priority', 'Medium'),
                    'start_date': start_date.isoformat(),
                    'end_date': end_date.isoformat()
                }
                
                ms_start_dates.append(start_date)
                ms_end_dates.append(end_date)
                gantt_data.append(gantt_task)

                # Process subtasks
                subtasks = task.get('subtasks', [])
                if not isinstance(subtasks, list):
                    subtasks = []
                
                for sub_idx, sub in enumerate(subtasks):
                    if not isinstance(sub, dict):
                        continue
                        
                    sub_id = f"ai_subtask_{item_counter}"
                    item_counter += 1
                    
                    # Subtask offset is relative to parent task start
                    sub_offset_days = sub.get('start_offset_days', 0)
                    sub_offset_days = max(0, int(sub_offset_days))
                    
                    # Calculate subtask dates relative to task start
                    sub_start = start_date + timedelta(days=sub_offset_days)
                    sub_duration = sub.get('duration_days', 1)
                    sub_duration = max(1, int(sub_duration))
                    sub_end = sub_start + timedelta(days=sub_duration - 1)

                    sub_rec = {
                        'id': sub_id,
                        'text': sub.get('title', f'Subtask {sub_idx+1}'),
                        'type': 'task',
                        'parent': task_gantt_id,
                        'progress': 0,
                        'ai_generated': True,
                        'depends_on': sub.get('depends_on', []),
                        'duration_days': sub_duration,
                        'start_offset_days': sub_offset_days,
                        'start_date': sub_start.isoformat(),
                        'end_date': sub_end.isoformat()
                    }
                    
                    ms_start_dates.append(sub_start)
                    ms_end_dates.append(sub_end)
                    gantt_data.append(sub_rec)

            # Set milestone span based on children
            if ms_start_dates:
                ms_record['start_date'] = min(ms_start_dates).isoformat()
            if ms_end_dates:
                ms_record['end_date'] = max(ms_end_dates).isoformat()
            else:
                # Fallback if no dates
                ms_record['start_date'] = base_date.isoformat()
                ms_record['end_date'] = base_date.isoformat()

    logger.info(f"Converted {len(gemini_output.get('milestones', []))} milestones to {len(gantt_data)} Gantt items")
    return gantt_data

# ---------------------------------------------------------------------
# HELPER: Inject Absolute Dates into Analysis Result
# ---------------------------------------------------------------------
def inject_absolute_dates(analysis_result, project_start_date, project_end_date):
    """Add start_date and end_date fields to tasks/subtasks/milestones in analysis_result.
    Uses project_start_date with each item's start_offset_days and duration_days.
    Clamps to project boundaries and guarantees end_date >= start_date.
    """
    try:
        if not analysis_result or not isinstance(analysis_result, dict):
            return analysis_result
        if not project_start_date:
            # Without project start, we cannot compute absolute dates reliably
            return analysis_result

        def clamp(date_obj):
            if not date_obj:
                return None
            if project_end_date and date_obj > project_end_date:
                return project_end_date
            if project_start_date and date_obj < project_start_date:
                return project_start_date
            return date_obj

        milestones = analysis_result.get('milestones', [])
        for ms in milestones:
            ms_start_candidates = []
            ms_end_candidates = []

            tasks = ms.get('tasks', []) if isinstance(ms, dict) else []
            for t in tasks:
                # Compute task dates
                offset = t.get('start_offset_days')
                if offset is None:
                    offset = 0
                try:
                    offset = int(offset)
                except Exception:
                    offset = 0
                start = project_start_date + timedelta(days=max(0, offset))

                dur = t.get('duration_days', 1)
                try:
                    dur = int(dur)
                except Exception:
                    dur = 1
                dur = max(1, dur)
                end = start + timedelta(days=dur - 1)

                # Clamp within project bounds
                start = clamp(start)
                end = clamp(end)
                if end and start and end < start:
                    end = start

                # Persist on task
                t['start_date'] = start.isoformat() if start else None
                t['end_date'] = end.isoformat() if end else None

                # Track milestone span
                if start:
                    ms_start_candidates.append(start)
                if end:
                    ms_end_candidates.append(end)

                # Subtasks relative to task start
                subs = t.get('subtasks', []) if isinstance(t.get('subtasks', []), list) else []
                for st in subs:
                    st_offset = st.get('start_offset_days', 0)
                    try:
                        st_offset = int(st_offset)
                    except Exception:
                        st_offset = 0
                    st_start = (start + timedelta(days=max(0, st_offset))) if start else None
                    st_dur = st.get('duration_days', 1)
                    try:
                        st_dur = int(st_dur)
                    except Exception:
                        st_dur = 1
                    st_dur = max(1, st_dur)
                    st_end = (st_start + timedelta(days=st_dur - 1)) if st_start else None

                    st_start = clamp(st_start) if st_start else None
                    st_end = clamp(st_end) if st_end else None
                    if st_end and st_start and st_end < st_start:
                        st_end = st_start

                    st['start_date'] = st_start.isoformat() if st_start else None
                    st['end_date'] = st_end.isoformat() if st_end else None

                    if st_start:
                        ms_start_candidates.append(st_start)
                    if st_end:
                        ms_end_candidates.append(st_end)

            # Set milestone dates from children
            if isinstance(ms, dict):
                if ms_start_candidates:
                    ms['start_date'] = min(ms_start_candidates).isoformat()
                if ms_end_candidates:
                    ms['end_date'] = max(ms_end_candidates).isoformat()
                # Ensure milestones have completion default
                ms['completion'] = ms.get('completion', 0) or 0

        return analysis_result
    except Exception:
        # If anything fails, return original to avoid generation failure
        return analysis_result
