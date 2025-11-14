import os
import json
import re
import vertexai
from vertexai.preview.generative_models import GenerativeModel
from typing import Dict, Any

vertexai.init(project="internal-automation-pocs", location="us-central1")
model = GenerativeModel("gemini-2.0-flash")


# -------------------- CONTENT PROCESSOR --------------------
def process_project_contents(project_file_contents) -> str:
    """
    Concatenate project file contents from JSON array into a single text blob.
    Handles both string (JSON) and list/dict formats.
    Assumes project_file_contents is a list of dicts with 'filename' and 'content' keys.
    """
    parts = []
    if not project_file_contents:
        return ""

    # Normalize: parse if it's a string, otherwise use as-is
    contents = project_file_contents
    if isinstance(project_file_contents, str):
        try:
            contents = json.loads(project_file_contents)
        except (json.JSONDecodeError, TypeError):
            # If parsing fails, return empty or handle as single string
            return f"---FILE: unknown\n{project_file_contents}\n"
    
    # Ensure it's a list
    if not isinstance(contents, list):
        if isinstance(contents, dict):
            contents = [contents]
        else:
            return ""

    for item in contents:
        # Handle both dict and string items
        if isinstance(item, dict):
            filename = item.get('filename', 'unknown_file')
            content = item.get('content', '')
        elif isinstance(item, str):
            # If item is a string, try to parse it or use as filename
            filename = item
            content = ""
        else:
            continue
            
        if content:
            parts.append(f"---FILE: {filename}\n{content}\n")
        else:
            parts.append(f"---FILE: {filename} (empty content)\n")

    return "\n\n".join(parts)


# -------------------- AI PROMPT TEMPLATE --------------------
DEFAULT_PROMPT = '''
You are an expert project planner and software delivery manager with deep expertise in analyzing project requirements and creating comprehensive execution plans.

**YOUR TASK**: 
Analyze the provided project document(s) and generate a structured project plan. DO NOT simply extract or copy milestones/tasks from the document. Instead:
1. **ANALYZE** the document content to understand the project scope, requirements, and objectives
2. **INTERPRET** the requirements to identify what needs to be built
3. **BREAK DOWN** the work into logical phases (milestones) and actionable tasks
4. **CREATE** a comprehensive plan that covers all aspects of project delivery

**CRITICAL REQUIREMENTS**:
1. Generate 9-12 milestones representing major project phases
2. Each milestone contains 3-8 specific, actionable tasks
3. Each task has 2-5 subtasks that represent concrete work items
4. All dates are calculated as start_offset_days from project start (0 = project start day)

**ANALYSIS APPROACH**:
- Read and understand the entire document content
- Identify key project requirements, features, and deliverables
- Determine dependencies between different work areas
- Create milestones that represent logical phases (e.g., Requirements, Design, Development, Testing, Deployment)
- Generate tasks that are specific and measurable, not generic placeholders
- Base task durations on realistic complexity estimates

**MILESTONE STRUCTURE** (use as guidance, adapt based on document analysis):
1. Requirements & Compliance Setup - Analyze requirements, compliance needs, define scope
2. System Design & Architecture - Design system architecture, data models, integrations
3. Backend Development - Core backend services, APIs, databases
4. Frontend Development - User interfaces, user experience
5. API Integration & Middleware - Integrate systems, APIs, data flows
6. Testing & Quality Assurance - Comprehensive testing strategy
7. Security & Compliance - Security implementation, compliance validation
8. Documentation & Training - User guides, technical documentation, training materials
9. Deployment & Release - Production deployment, go-live activities
10. Monitoring & Maintenance - Post-deployment monitoring, support setup

**TASK REQUIREMENTS**:
- Tasks must be SPECIFIC and ACTIONABLE based on document analysis
- Example GOOD: "Analyze HIPAA, HL7, and FHIR requirements" (if document mentions healthcare/compliance)
- Example BAD: "Analyze requirements" (too generic)
- Example BAD: Copying exact milestone titles from document (not analysis)
- Duration: 2-7 days per task (realistic based on complexity)
- Start offset: Cumulative from project start
  - First task in milestone 1: start_offset_days = 0
  - Next task: start_offset_days = previous_task_start + previous_task_duration
- Priority: "High" for critical path, "Medium" for important, "Low" for optional
- Dependencies: Empty array [] for tasks with no dependencies

**RESPONSE FORMAT (STRICT JSON - NO MARKDOWN, NO CODE BLOCKS)**:
{{
  "milestones": [
    {{
      "title": "Requirements & Compliance Setup",
      "tasks": [
        {{
          "title": "Analyze HIPAA, HL7, and FHIR requirements",
          "priority": "High",
          "start_offset_days": 0,
          "duration_days": 3,
          "subtasks": []
        }},
        {{
          "title": "Define core functional modules",
          "priority": "High",
          "start_offset_days": 3,
          "duration_days": 2,
          "subtasks": []
        }}
      ]
    }}
  ]
}}

**IMPORTANT RULES**:
- Return ONLY valid JSON, no markdown, no code blocks, no explanations
- Task titles must be specific and based on document analysis
- Calculate start_offset_days cumulatively (each task starts after previous ends)
- Duration must be realistic (2-7 days for tasks, 1-3 days for subtasks)
- Priority must be exactly: "High", "Medium", or "Low"
- Generate 9-12 milestones with 3-8 tasks each
- Each task must have at least 2 subtasks (can be empty array [] if not needed, but preferred)
- Subtasks are optional but recommended for detailed planning

**PROJECT DOCUMENTS TO ANALYZE**:
{files}

**NOW ANALYZE THE DOCUMENTS AND GENERATE A COMPREHENSIVE PROJECT PLAN**:
- Understand what the project is about
- Identify key requirements and features
- Create logical milestones and tasks
- Generate the complete JSON response:
'''


# -------------------- MODEL CALL --------------------
def call_gemini(prompt: str) -> Dict[str, Any]:
    """Call Vertex Gemini with strong JSON validation and fallback repair."""
    try:
        response = model.generate_content(
            prompt,
            generation_config={"temperature": 0.2, "max_output_tokens": 8192}
        )

        text = ""
        if response and response.candidates:
            parts = response.candidates[0].content.parts
            text = "".join(p.text for p in parts if hasattr(p, "text")).strip()

        if not text:
            return {"error": "Empty response from model"}

        # Remove markdown wrappers if present
        text = re.sub(r'^```(json)?', '', text)
        text = re.sub(r'```$', '', text)
        text = text.strip()

        # Extract only JSON if additional text appears
        json_match = re.search(r'\{[\s\S]*\}', text)
        if json_match:
            text = json_match.group(0)

        # Attempt to parse JSON robustly
        try:
            return json.loads(text)
        except json.JSONDecodeError as e:
            # Try auto-fix for trailing commas
            fixed = re.sub(r',(\s*[}\]])', r'\1', text)
            return json.loads(fixed)
    except Exception as e:
        return {"error": f"Gemini call failed: {str(e)}"}


# -------------------- MAIN FUNCTION --------------------
def analyze_project_with_gemini(project_file_contents, overrides: Dict = None) -> Dict:
    """
    Main orchestrator:
    - Processes project file contents (handles both string and list formats)
    - Calls Gemini to analyze and generate milestones, tasks, and subtasks
    - Validates/normalizes structure
    - Prints result to console for verification
    """
    try:
        # Normalize project_file_contents if it's a string
        normalized_contents = project_file_contents
        if isinstance(project_file_contents, str):
            try:
                normalized_contents = json.loads(project_file_contents)
            except (json.JSONDecodeError, TypeError):
                # If it's not valid JSON, return error
                return {"error": "Invalid project_file_contents format - expected JSON array"}
        
        files_text = process_project_contents(normalized_contents)
        if not files_text.strip():
            return {"error": "No readable project file contents found"}

        prompt = DEFAULT_PROMPT.format(files=files_text)
        if overrides and isinstance(overrides, dict):
            fb = overrides.get('user_feedback')
            if fb and isinstance(fb, str) and fb.strip():
                prompt += "\n\nUSER FEEDBACK AND MODIFICATIONS:\n" + fb.strip() + "\nApply these constraints and changes when generating the plan. Return JSON only."
        result = call_gemini(prompt)

        if "milestones" not in result or not isinstance(result["milestones"], list):
            result = _synthesize_backup_plan(files_text)

        milestones = result.get("milestones", [])
        if not isinstance(milestones, list):
            milestones = []

        milestones = _validate_and_enrich_milestones(milestones)

        constraints = _extract_constraints(overrides)
        target_min = constraints.get("min_count") or 9
        target_max = constraints.get("max_count") or None
        exact = constraints.get("exact_count")

        if exact is not None:
            target_min = exact
            target_max = exact

        if len(milestones) < target_min:
            milestones = _expand_milestones(milestones, target_min)
        if target_max is not None and len(milestones) > target_max:
            milestones = _trim_milestones(milestones, target_max)

        milestones = _apply_user_constraints(milestones, constraints)

        result["milestones"] = milestones

        # Print to console for verification
        print("=== GEMINI ANALYSIS RESULT ===")
        print(json.dumps(result, indent=2))
        print("=== END OF ANALYSIS ===")

        return result
    except Exception as e:
        error_result = {"error": f"Analysis failed: {str(e)}"}
        print("=== GEMINI ANALYSIS ERROR ===")
        print(json.dumps(error_result, indent=2))
        print("=== END OF ERROR ===")
        return error_result


# -------------------- FALLBACK PLAN --------------------
def _synthesize_backup_plan(files_blob: str) -> Dict[str, Any]:
    """Fallback if Gemini output is invalid."""
    filenames = re.findall(r"---FILE:\s+(.+?)\n", files_blob)
    selected = [f for f in filenames if not any(x in f for x in ['node_modules', 'dist', 'build', '.git', '__pycache__'])]
    selected = selected[:10] if selected else ['README.md']

    milestones = []
    start = 0
    for i, name in enumerate(selected, start=1):
        milestones.append({
            "id": f"ms{i}",
            "title": f"Phase {i}: Work on {os.path.basename(name)}",
            "description": f"Tasks related to {name}",
            "tasks": [{
                "id": f"t{i}",
                "title": f"Implement {name}",
                "description": "Auto-generated task",
                "priority": "Medium",
                "depends_on": [],
                "duration_days": 2,
                "start_offset_days": start,
                "estimate_level": "inferred",
                "subtasks": []
            }]
        })
        start += 2

    return {"milestones": milestones, "notes": "Fallback synthesized plan"}


def _validate_and_enrich_milestones(milestones):
    """
    Validate and enrich milestones with proper structure.
    Handles both full structure (with id, description, etc.) and simplified structure (title, priority, start_offset_days, duration_days only).
    """
    validated = []
    task_counter = 1
    subtask_counter = 1
    
    for idx, ms in enumerate(milestones):
        if not isinstance(ms, dict):
            continue
            
        milestone_id = ms.get("id", f"ms{idx+1}")
        milestone_title = ms.get("title", f"Milestone {idx+1}")
        milestone_desc = ms.get("description", "")
        milestone_priority = ms.get("priority", "High")
        
        # Validate and enrich tasks
        tasks = ms.get("tasks", [])
        if not isinstance(tasks, list):
            tasks = []
        
        validated_tasks = []
        cumulative_offset = 0
        
        for t_idx, task in enumerate(tasks):
            if not isinstance(task, dict):
                continue
                
            task_id = task.get("id", f"t{task_counter}")
            task_counter += 1
            task_title = task.get("title", f"Task {t_idx+1}")
            task_desc = task.get("description", "")
            task_priority = task.get("priority", "Medium")
            task_duration = max(1, int(task.get("duration_days", 3)))
            
            # Use provided offset or calculate cumulative
            if "start_offset_days" in task:
                task_offset = max(0, int(task.get("start_offset_days", 0)))
            else:
                # If no offset provided, use cumulative (start after previous task ends)
                task_offset = cumulative_offset
            
            # Validate and enrich subtasks
            subtasks = task.get("subtasks", [])
            if not isinstance(subtasks, list):
                subtasks = []
            
            validated_subtasks = []
            subtask_offset = 0
            
            for st_idx, subtask in enumerate(subtasks):
                if not isinstance(subtask, dict):
                    continue
                    
                subtask_id = subtask.get("id", f"st{subtask_counter}")
                subtask_counter += 1
                subtask_title = subtask.get("title", f"Subtask {st_idx+1}")
                subtask_desc = subtask.get("description", "")
                subtask_duration = max(1, int(subtask.get("duration_days", 1)))
                
                if "start_offset_days" in subtask:
                    st_offset = max(0, int(subtask.get("start_offset_days", 0)))
                else:
                    st_offset = subtask_offset
                
                validated_subtasks.append({
                    "id": subtask_id,
                    "title": subtask_title,
                    "description": subtask_desc,
                    "duration_days": subtask_duration,
                    "start_offset_days": st_offset
                })
                
                subtask_offset += subtask_duration
            
            # Build task object - only include fields that exist or are required
            task_obj = {
                "id": task_id,
                "title": task_title,
                "priority": task_priority,
                "duration_days": task_duration,
                "start_offset_days": task_offset,
                "subtasks": validated_subtasks
            }
            
            # Add optional fields only if they exist in original
            if task_desc:
                task_obj["description"] = task_desc
            if "depends_on" in task:
                task_obj["depends_on"] = task.get("depends_on", [])
            if "estimate_level" in task:
                task_obj["estimate_level"] = task.get("estimate_level", "inferred")
            
            validated_tasks.append(task_obj)
            
            # Update cumulative offset for next task
            cumulative_offset = task_offset + task_duration
        
        # Ensure at least 3 tasks per milestone
        while len(validated_tasks) < 3:
            validated_tasks.append({
                "id": f"t{task_counter}",
                "title": f"Complete {milestone_title} - Task {len(validated_tasks) + 1}",
                "description": f"Additional task for {milestone_title}",
                "priority": "Medium",
                "depends_on": [],
                "duration_days": 3,
                "start_offset_days": cumulative_offset,
                "estimate_level": "inferred",
                "subtasks": [
                    {
                        "id": f"st{subtask_counter}",
                        "title": f"Step 1 for Task {len(validated_tasks) + 1}",
                        "description": "Initial work",
                        "duration_days": 1,
                        "start_offset_days": 0
                    },
                    {
                        "id": f"st{subtask_counter+1}",
                        "title": f"Step 2 for Task {len(validated_tasks) + 1}",
                        "description": "Final work",
                        "duration_days": 2,
                        "start_offset_days": 1
                    }
                ]
            })
            task_counter += 2
            subtask_counter += 2
            cumulative_offset += 3
        
        milestone_obj = {
            "id": milestone_id,
            "title": milestone_title,
            "priority": milestone_priority,
            "tasks": validated_tasks
        }
        
        # Add optional fields only if they exist
        if milestone_desc:
            milestone_obj["description"] = milestone_desc
        
        validated.append(milestone_obj)
    
    return validated


def _expand_milestones(milestones, target=9):
    """
    Expand milestones logically if Gemini produces fewer than 9.
    """
    phase_templates = [
        {"title": "Requirements & Scope Definition", "priority": "High"},
        {"title": "System Design & Architecture", "priority": "High"},
        {"title": "Backend Development", "priority": "High"},
        {"title": "Frontend Development", "priority": "High"},
        {"title": "API Integration & Middleware", "priority": "Medium"},
        {"title": "Testing & Quality Assurance", "priority": "High"},
        {"title": "Security & Compliance", "priority": "High"},
        {"title": "Documentation & Training", "priority": "Medium"},
        {"title": "Deployment & Release", "priority": "High"},
        {"title": "Monitoring & Maintenance", "priority": "Medium"}
    ]
    
    existing_count = len(milestones)
    task_counter = 1
    subtask_counter = 1
    
    for i in range(existing_count, target):
        template = phase_templates[i] if i < len(phase_templates) else {"title": f"Phase {i+1}", "priority": "Medium"}
        
        # Create 3 tasks for this milestone
        tasks = []
        cumulative_offset = 0
        
        for t in range(3):
            task_id = f"t{task_counter}"
            task_counter += 1
            
            subtasks = []
            subtask_offset = 0
            for st in range(2):
                subtasks.append({
                    "id": f"st{subtask_counter}",
                    "title": f"{template['title']} - Subtask {st+1}",
                    "description": f"Subtask for {template['title']}",
                    "duration_days": 1,
                    "start_offset_days": subtask_offset
                })
                subtask_counter += 1
                subtask_offset += 1
            
            tasks.append({
                "id": task_id,
                "title": f"{template['title']} - Task {t+1}",
                "description": f"Task for {template['title']}",
                "priority": template["priority"],
                "depends_on": [],
                "duration_days": 2,
                "start_offset_days": cumulative_offset,
                "estimate_level": "inferred",
                "subtasks": subtasks
            })
            cumulative_offset += 2
        
        milestones.append({
            "id": f"ms{i+1}",
            "title": template["title"],
            "description": f"Automatically added milestone: {template['title']}",
            "priority": template["priority"],
            "tasks": tasks
        })
    
    return milestones


def _trim_milestones(milestones, target):
    if not isinstance(milestones, list):
        return []
    target = max(0, int(target))
    return milestones[:target]


def _extract_constraints(overrides: Dict = None) -> Dict[str, int]:
    res = {}
    if not overrides or not isinstance(overrides, dict):
        return res
    fb = overrides.get('user_feedback')
    if not isinstance(fb, str) or not fb.strip():
        return res
    text = fb.lower()
    import re
    m_exact = re.search(r'(?:only|exactly|have only)\s*(\d+)\s*milestones?', text)
    if m_exact:
        try:
            res['exact_count'] = int(m_exact.group(1))
        except Exception:
            pass
    m_min = re.search(r'(?:at least|minimum|min)\s*(\d+)\s*milestones?', text)
    if m_min and 'exact_count' not in res:
        try:
            res['min_count'] = int(m_min.group(1))
        except Exception:
            pass
    m_max = re.search(r'(?:no more than|at most|max)\s*(\d+)\s*milestones?', text)
    if m_max and 'exact_count' not in res:
        try:
            res['max_count'] = int(m_max.group(1))
        except Exception:
            pass
    if 'more milestones' in text and 'exact_count' not in res and 'min_count' not in res:
        res['min_count'] = 12

    t_exact = re.search(r'(?:only|exactly|have only)\s*(\d+)\s*tasks?(?:\s*(?:per|each)\s*milestone)?', text)
    if t_exact:
        try:
            res['tasks_exact'] = int(t_exact.group(1))
        except Exception:
            pass
    if 'tasks_exact' not in res:
        t_range1 = re.search(r'(\d+)\s*[\-–]\s*(\d+)\s*tasks?(?:\s*(?:per|each)\s*milestone)?', text)
        t_range2 = re.search(r'(?:between|from)\s*(\d+)\s*(?:and|to)\s*(\d+)\s*tasks?(?:\s*(?:per|each)\s*milestone)?', text)
        tr = t_range1 or t_range2
        if tr:
            try:
                a = int(tr.group(1)); b = int(tr.group(2))
                lo, hi = (a, b) if a <= b else (b, a)
                res['tasks_min'] = lo
                res['tasks_max'] = hi
            except Exception:
                pass
    if 'tasks_exact' not in res and 'tasks_min' not in res:
        t_min2 = re.search(r'(?:at least|minimum|min)\s*(\d+)\s*tasks?(?:\s*(?:per|each)\s*milestone)?', text)
        if t_min2:
            try:
                res['tasks_min'] = int(t_min2.group(1))
            except Exception:
                pass
    if 'tasks_exact' not in res and 'tasks_max' not in res:
        t_max2 = re.search(r'(?:no more than|at most|max)\s*(\d+)\s*tasks?(?:\s*(?:per|each)\s*milestone)?', text)
        if t_max2:
            try:
                res['tasks_max'] = int(t_max2.group(1))
            except Exception:
                pass

    st_word = r'(?:sub\s*tasks?|sub\-tasks?|steps?)'
    st_exact = re.search(r'(?:only|exactly|have only)\s*(\d+)\s*' + st_word + r'(?:\s*(?:per|each)\s*task)?', text)
    if st_exact:
        try:
            res['subtasks_exact'] = int(st_exact.group(1))
        except Exception:
            pass
    if 'subtasks_exact' not in res:
        st_range1 = re.search(r'(\d+)\s*[\-–]\s*(\d+)\s*' + st_word + r'(?:\s*(?:per|each)\s*task)?', text)
        st_range2 = re.search(r'(?:between|from)\s*(\d+)\s*(?:and|to)\s*(\d+)\s*' + st_word + r'(?:\s*(?:per|each)\s*task)?', text)
        sr = st_range1 or st_range2
        if sr:
            try:
                a = int(sr.group(1)); b = int(sr.group(2))
                lo, hi = (a, b) if a <= b else (b, a)
                res['subtasks_min'] = lo
                res['subtasks_max'] = hi
            except Exception:
                pass
    if 'subtasks_exact' not in res and 'subtasks_min' not in res:
        st_min2 = re.search(r'(?:at least|minimum|min)\s*(\d+)\s*' + st_word + r'(?:\s*(?:per|each)\s*task)?', text)
        if st_min2:
            try:
                res['subtasks_min'] = int(st_min2.group(1))
            except Exception:
                pass
    if 'subtasks_exact' not in res and 'subtasks_max' not in res:
        st_max2 = re.search(r'(?:no more than|at most|max)\s*(\d+)\s*' + st_word + r'(?:\s*(?:per|each)\s*task)?', text)
        if st_max2:
            try:
                res['subtasks_max'] = int(st_max2.group(1))
            except Exception:
                pass

    td_range1 = re.search(r'(?:limit\s*tasks?\s*to|tasks?\s*(?:should|must)\s*(?:be|take)|task\s*durations?)\s*(\d+)\s*(?:[\-–]|to|and)\s*(\d+)\s*days', text)
    td_range2 = re.search(r'(\d+)\s*(?:[\-–]|to|and)\s*(\d+)\s*days\s*(?:per\s*task|for\s*tasks?)', text)
    trd = td_range1 or td_range2
    if trd:
        try:
            a = int(trd.group(1)); b = int(trd.group(2))
            lo, hi = (a, b) if a <= b else (b, a)
            res['task_duration_min'] = lo
            res['task_duration_max'] = hi
        except Exception:
            pass
    td_exact = re.search(r'(?:exactly)\s*(\d+)\s*days\s*(?:per\s*task|for\s*tasks?)', text)
    if td_exact:
        try:
            v = int(td_exact.group(1))
            res['task_duration_min'] = v
            res['task_duration_max'] = v
        except Exception:
            pass
    td_lim1 = re.search(r'limit\s*tasks?\s*to\s*(\d+)\s*days', text)
    if td_lim1 and 'task_duration_min' not in res and 'task_duration_max' not in res:
        try:
            v = int(td_lim1.group(1))
            res['task_duration_min'] = v
            res['task_duration_max'] = v
        except Exception:
            pass
    if 'task_duration_min' not in res:
        td_min = re.search(r'(?:at least|minimum|min)\s*(\d+)\s*days\s*(?:per\s*task|for\s*tasks?)', text)
        if td_min:
            try:
                res['task_duration_min'] = int(td_min.group(1))
            except Exception:
                pass
    if 'task_duration_max' not in res:
        td_max = re.search(r'(?:no more than|at most|max)\s*(\d+)\s*days\s*(?:per\s*task|for\s*tasks?)', text)
        if td_max:
            try:
                res['task_duration_max'] = int(td_max.group(1))
            except Exception:
                pass

    sd_range1 = re.search(r'(?:limit\s*' + st_word + r'\s*to|' + st_word + r'\s*(?:should|must)\s*(?:be|take)|' + st_word + r'\s*durations?)\s*(\d+)\s*(?:[\-–]|to|and)\s*(\d+)\s*days', text)
    sd_range2 = re.search(r'(\d+)\s*(?:[\-–]|to|and)\s*(\d+)\s*days\s*(?:per\s*' + st_word + r'|for\s*' + st_word + r')', text)
    srd = sd_range1 or sd_range2
    if srd:
        try:
            a = int(srd.group(1)); b = int(srd.group(2))
            lo, hi = (a, b) if a <= b else (b, a)
            res['subtask_duration_min'] = lo
            res['subtask_duration_max'] = hi
        except Exception:
            pass
    sd_exact = re.search(r'(?:exactly)\s*(\d+)\s*days\s*(?:per\s*' + st_word + r'|for\s*' + st_word + r')', text)
    if sd_exact:
        try:
            v = int(sd_exact.group(1))
            res['subtask_duration_min'] = v
            res['subtask_duration_max'] = v
        except Exception:
            pass
    sd_lim1 = re.search(r'limit\s*' + st_word + r'\s*to\s*(\d+)\s*days', text)
    if sd_lim1 and 'subtask_duration_min' not in res and 'subtask_duration_max' not in res:
        try:
            v = int(sd_lim1.group(1))
            res['subtask_duration_min'] = v
            res['subtask_duration_max'] = v
        except Exception:
            pass
    if 'subtask_duration_min' not in res:
        sd_min = re.search(r'(?:at least|minimum|min)\s*(\d+)\s*days\s*(?:per\s*' + st_word + r'|for\s*' + st_word + r')', text)
        if sd_min:
            try:
                res['subtask_duration_min'] = int(sd_min.group(1))
            except Exception:
                pass
    if 'subtask_duration_max' not in res:
        sd_max = re.search(r'(?:no more than|at most|max)\s*(\d+)\s*days\s*(?:per\s*' + st_word + r'|for\s*' + st_word + r')', text)
        if sd_max:
            try:
                res['subtask_duration_max'] = int(sd_max.group(1))
            except Exception:
                pass
    return res


def _apply_user_constraints(milestones, constraints):
    tasks_exact = constraints.get('tasks_exact')
    tasks_min = constraints.get('tasks_min')
    tasks_max = constraints.get('tasks_max')
    subtasks_exact = constraints.get('subtasks_exact')
    subtasks_min = constraints.get('subtasks_min')
    subtasks_max = constraints.get('subtasks_max')
    t_min = constraints.get('task_duration_min')
    t_max = constraints.get('task_duration_max')
    st_min = constraints.get('subtask_duration_min')
    st_max = constraints.get('subtask_duration_max')

    for ms in milestones:
        tasks = ms.get('tasks', [])
        if tasks_exact is not None:
            target = int(tasks_exact)
            if len(tasks) < target:
                add = target - len(tasks)
                for i in range(add):
                    tasks.append({
                        'id': f"t_auto_{len(tasks)+i+1}",
                        'title': f"{ms.get('title','Milestone')} - Task {len(tasks)+i+1}",
                        'priority': ms.get('priority','Medium'),
                        'depends_on': [],
                        'duration_days': 3,
                        'start_offset_days': 0,
                        'estimate_level': 'inferred',
                        'subtasks': []
                    })
            elif len(tasks) > target:
                ms['tasks'] = tasks[:target]
                tasks = ms['tasks']
        else:
            if tasks_min is not None and len(tasks) < int(tasks_min):
                add = int(tasks_min) - len(tasks)
                for i in range(add):
                    tasks.append({
                        'id': f"t_auto_{len(tasks)+i+1}",
                        'title': f"{ms.get('title','Milestone')} - Task {len(tasks)+i+1}",
                        'priority': ms.get('priority','Medium'),
                        'depends_on': [],
                        'duration_days': 3,
                        'start_offset_days': 0,
                        'estimate_level': 'inferred',
                        'subtasks': []
                    })
            if tasks_max is not None and len(tasks) > int(tasks_max):
                ms['tasks'] = tasks[:int(tasks_max)]
                tasks = ms['tasks']

        for t in tasks:
            subs = t.get('subtasks', [])
            if subtasks_exact is not None:
                target = int(subtasks_exact)
                if len(subs) < target:
                    add = target - len(subs)
                    for j in range(add):
                        subs.append({
                            'id': f"st_auto_{len(subs)+j+1}",
                            'title': f"{t.get('title','Task')} - Step {len(subs)+j+1}",
                            'description': '',
                            'duration_days': 1,
                            'start_offset_days': 0
                        })
                elif len(subs) > target:
                    t['subtasks'] = subs[:target]
                    subs = t['subtasks']
            else:
                if subtasks_min is not None and len(subs) < int(subtasks_min):
                    add = int(subtasks_min) - len(subs)
                    for j in range(add):
                        subs.append({
                            'id': f"st_auto_{len(subs)+j+1}",
                            'title': f"{t.get('title','Task')} - Step {len(subs)+j+1}",
                            'description': '',
                            'duration_days': 1,
                            'start_offset_days': 0
                        })
                if subtasks_max is not None and len(subs) > int(subtasks_max):
                    t['subtasks'] = subs[:int(subtasks_max)]
                    subs = t['subtasks']

            if t_min is not None:
                d = max(int(t_min), int(t.get('duration_days', 3)))
                t['duration_days'] = d
            if t_max is not None:
                d = min(int(t_max), int(t.get('duration_days', 3)))
                t['duration_days'] = d

            for s in subs:
                if st_min is not None:
                    d = max(int(st_min), int(s.get('duration_days', 1)))
                    s['duration_days'] = d
                if st_max is not None:
                    d = min(int(st_max), int(s.get('duration_days', 1)))
                    s['duration_days'] = d

        ms['tasks'] = tasks

    for ms in milestones:
        tasks = ms.get('tasks', [])
        offset = 0
        for t in tasks:
            t['start_offset_days'] = offset
            duration = int(t.get('duration_days', 3))
            subs = t.get('subtasks', [])
            sub_offset = 0
            for s in subs:
                s['start_offset_days'] = sub_offset
                sub_offset += int(s.get('duration_days', 1))
            offset += duration
    return milestones
