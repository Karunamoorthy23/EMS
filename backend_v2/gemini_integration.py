import os
import json
import re
import time
import vertexai
from vertexai.preview.generative_models import GenerativeModel
from typing import Dict, Any, List
import logging

logger = logging.getLogger(__name__)

vertexai.init(project="internal-automation-pocs", location="us-central1")
model = GenerativeModel("gemini-2.0-flash")


# -------------------- CONTENT PROCESSOR --------------------
def _parse_json_content(content_str: str):
    """
    Parse JSON string content, handling errors gracefully.
    
    Returns:
        Parsed content or None if parsing fails
    """
    try:
        return json.loads(content_str)
    except (json.JSONDecodeError, TypeError):
        return None


def _normalize_to_list(contents):
    """
    Normalize contents to a list format.
    
    Returns:
        List of items or None if normalization fails
    """
    if isinstance(contents, list):
        return contents
    if isinstance(contents, dict):
        return [contents]
    return None


def _process_item(item):
    """
    Extract filename and content from an item (dict or string).
    
    Returns:
        Tuple of (filename, content) or None if item is invalid
    """
    if isinstance(item, dict):
        return (item.get('filename', 'unknown_file'), item.get('content', ''))
    if isinstance(item, str):
        return (item, "")
    return None


def process_project_contents(project_file_contents) -> str:
    """
    Concatenate project file contents from JSON array into a single text blob.
    Handles both string (JSON) and list/dict formats.
    Assumes project_file_contents is a list of dicts with 'filename' and 'content' keys.
    """
    if not project_file_contents:
        return ""

    # Normalize: parse if it's a string, otherwise use as-is
    contents = project_file_contents
    if isinstance(project_file_contents, str):
        parsed = _parse_json_content(project_file_contents)
        if parsed is None:
            return f"---FILE: unknown\n{project_file_contents}\n"
        contents = parsed
    
    # Ensure it's a list
    contents = _normalize_to_list(contents)
    if contents is None:
        return ""

    parts = []
    for item in contents:
        item_data = _process_item(item)
        if item_data is None:
            continue
        
        filename, content = item_data
        if content:
            parts.append(f"---FILE: {filename}\n{content}\n")
        else:
            parts.append(f"---FILE: {filename} (empty content)\n")

    return "\n\n".join(parts)


# -------------------- AI PROMPT TEMPLATE --------------------
DEFAULT_PROMPT = '''
You are an expert technical project manager and solutions architect with deep expertise in planning complex software delivery projects.

**YOUR TASK**: 
Analyze the provided project document(s) and generate a detailed, professional project execution plan. 
The plan must be structured into "Milestones" (logical groupings of work) rather than generic phases.
The tasks must be highly specific, technical, and actionable, derived directly from the analysis of the documents.

**HIERARCHY**:
1. **Milestones** (Major phases of the project)
2. **Tasks** (Specific actionable items within a Milestone)
3. **Subtasks** (Detailed steps to complete a Task)

**CRITICAL REQUIREMENTS**:
1. **Structure**: Generate 4-6 major Milestones. **Titles must be logical and derived from the project content.**
2. **Detail Level**: Each Milestone must contain 3-6 high-impact tasks.
3. **Subtasks**: Each task must have 2-4 detailed subtasks.
4. **Timing**: Organize work logically. Use `start_offset_days` to show dependencies.
5. **Specificity**: 
   - BAD: "Setup database"
   - GOOD: "Provision Cloud SQL instance with HA and PITR enabled"
6. **Resource Assignment**:
   - Identify the REQUIRED ROLE for each task (e.g., "DevOps Engineer", "Frontend Developer", "QA Tester").
   - Use specific placeholders if multiple resources of the same type are needed (e.g., "dev1", "dev2", "tester1").
   - Assign these roles to the `assigned_role` field in the JSON.

**ANALYSIS APPROACH**:
- **Identify Technologies**: Look for specific tech mentions (e.g., GKE, Cloud SQL, Redis, React, FastApi) and include them in task names.
- **Identify Compliance**: Look for compliance needs and create specific tasks for them.
- **Identify Infrastructure**: Look for specific infrastructure components (Terraform,etc) and include them.
- **Identify Roles**: Determine which role is best suited for each task based on the technology and scope.

**MILESTONE STRUCTURE GUIDANCE**:
*The following is just an EXAMPLE for a Cloud/Infrastructure project. You must ADAPT the structure to fit the specific project type (e.g., Software Dev, Research, Marketing).*

**Example (Cloud/Infra Project)**:
1. **Discovery & Foundation**
2. **Infrastructure & Networking**
3. **Core Platform & Data**
4. **Application Development/Migration**
5. **Security & Compliance**
6. **Go-Live & Operations**

**Example (Software Dev Project)**:
1. **Requirements & Design**
2. **Frontend Implementation**
3. **Backend API Development**
4. **Integration & Testing**
5. **Deployment & Release**
6. **Monitoring & Maintenance**

**RESPONSE FORMAT (STRICT JSON - NO MARKDOWN, NO CODE BLOCKS)**:
{{
  "milestones": [
    {{
      "title": "Infrastructure & Networking",
      "tasks": [
        {{
          "title": "Implement Shared VPC and Network Security",
          "priority": "High",
          "start_offset_days": 5,
          "duration_days": 5,
          "assigned_role": "devops1",
          "subtasks": [
             {{ "title": "Provision Shared VPC host and service projects via Terraform", "duration_days": 2, "assigned_role": "devops1" }},
             {{ "title": "Configure firewall rules for internal pod communication", "duration_days": 1, "assigned_role": "devops1" }},
             {{ "title": "Set up Cloud NAT for private GKE nodes", "duration_days": 2, "assigned_role": "devops1" }}
          ]
        }},
        {{
          "title": "Configure Hybrid Connectivity (VPN/Interconnect)",
          "priority": "High",
          "start_offset_days": 10,
          "duration_days": 5,
          "assigned_role": "network_engineer1",
          "subtasks": []
        }}
      ]
    }}
  ]
}}

**IMPORTANT RULES**:
- **Milestone Naming**: Use descriptive technical titles (e.g., "Infrastructure & Networking").
- **No Generic Placeholders**: **STRICTLY FORBIDDEN** to use "Task 1", "Phase 1", "Do work". Always use descriptive technical titles.
- **Quality over Quantity**: It is better to have fewer, high-quality specific tasks than many generic ones.
- **Realistic Estimates**: Infrastructure tasks take longer (3-8 days). Configuration tasks are shorter (1-3 days).
- **Role Assignment**: ALWAYS include `assigned_role` for every task and subtask. Use "dev1", "dev2", "tester1", etc.
- **JSON Only**: Return ONLY valid JSON. No markdown formatting.

**PROJECT DOCUMENTS TO ANALYZE**:
{files}

**NOW ANALYZE THE DOCUMENTS AND GENERATE THE PLAN**:
'''


# -------------------- MODEL CALL --------------------
def _extract_text_from_response(response):
    """
    Extract text content from Gemini API response.
    
    Returns:
        Extracted text string or empty string if no text found
    """
    if not response or not response.candidates:
        return ""
    
    parts = response.candidates[0].content.parts
    return "".join(p.text for p in parts if hasattr(p, "text")).strip()


def _clean_and_extract_json(text: str) -> str:
    """
    Clean markdown wrappers and extract JSON from text.
    
    Returns:
        Cleaned text with JSON extracted
    """
    # Remove markdown wrappers if present
    text = re.sub(r'^```(json)?', '', text)
    text = re.sub(r'```$', '', text)
    text = text.strip()
    
    # Extract only JSON if additional text appears
    json_match = re.search(r'\{[\s\S]*\}', text)
    if json_match:
        text = json_match.group(0)
    
    return text


def _parse_json_with_auto_fix(text: str):
    """
    Parse JSON with automatic trailing comma fix.
    
    Returns:
        Parsed JSON dict or None if parsing fails
    """
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        # Try auto-fix for trailing commas
        fixed = re.sub(r',([\s\]*[}\]])', r'\1', text)
        try:
            return json.loads(fixed)
        except json.JSONDecodeError:
            return None


def _handle_retry_backoff(attempt: int, max_retries: int):
    """
    Handle retry backoff logic with exponential delay.
    
    Returns:
        True if should retry, False otherwise
    """
    if attempt < max_retries - 1:
        sleep_time = 2 ** attempt
        logger.info(f"Retrying in {sleep_time}s...")
        time.sleep(sleep_time)
        return True
    return False


def _make_gemini_api_call(prompt: str):
    """
    Make a single Gemini API call.
    
    Returns:
        Tuple of (response, duration) or (None, None) on error
    """
    try:
        logger.info(f"Gemini API call, prompt length: {len(prompt)} chars")
        start_time = time.time()
        
        response = model.generate_content(
            prompt,
            generation_config={
                "temperature": 0.2, 
                "max_output_tokens": 8192,
                # Note: Vertex AI SDK doesn't support timeout in generation_config
                # Timeout is handled via request-level timeout in production
            }
        )
        
        duration = time.time() - start_time
        logger.info(f"Gemini API call completed in {duration:.2f}s")
        return response, duration
    except Exception as e:
        logger.error(f"Gemini API call failed: {str(e)}")
        return None, None


def call_gemini(prompt: str, max_retries: int = 3, timeout: int = 60) -> Dict[str, Any]:
    """
    Call Vertex Gemini with retry logic, timeout, and strong JSON validation.
    
    Args:
        prompt: The prompt to send to Gemini
        max_retries: Number of retry attempts (default: 3)
        timeout: Timeout in seconds (default: 60)
    
    Returns:
        Dict containing parsed JSON response or error information
    """
    last_error = None
    
    for attempt in range(max_retries):
        logger.info(f"Gemini API call attempt {attempt + 1}/{max_retries}")
        
        response, duration = _make_gemini_api_call(prompt)
        if response is None:
            error_msg = "Gemini API call failed"
            last_error = error_msg
            if not _handle_retry_backoff(attempt, max_retries):
                return {
                    "error": error_msg,
                    "attempt": attempt + 1,
                    "exception_type": "APIError"
                }
            continue

        text = _extract_text_from_response(response)
        if not text:
            error_msg = "Empty response from model"
            logger.warning(f"{error_msg} (attempt {attempt + 1}/{max_retries})")
            last_error = error_msg
            if not _handle_retry_backoff(attempt, max_retries):
                return {"error": error_msg, "attempt": attempt + 1, "duration": duration}
            continue

        # Clean and extract JSON
        text = _clean_and_extract_json(text)
        
        # Parse JSON with auto-fix
        result = _parse_json_with_auto_fix(text)
        if result is not None:
            logger.info(f"Successfully parsed JSON response with {len(result.get('milestones', []))} milestones")
            return result
        
        # JSON parsing failed
        error_msg = f"JSON parse failed even after auto-fix"
        logger.error(f"{error_msg}\nFirst 500 chars of response: {text[:500]}")
        last_error = error_msg
        if not _handle_retry_backoff(attempt, max_retries):
            return {
                "error": error_msg,
                "attempt": attempt + 1,
                "raw_response_preview": text[:500]
            }
    
    # Should not reach here, but just in case
    return {
        "error": last_error or "All retry attempts failed",
        "attempts": max_retries
    }


# -------------------- PROJECT TYPE DETECTION --------------------
def detect_project_type(files_text: str) -> Dict[str, Any]:
    """
    Detect project type from file content to auto-adjust templates.
    
    Returns:
        Dict with 'type' and 'templates' for milestone expansion
    """
    text_lower = files_text.lower()
    
    # Define keyword patterns for different project types
    project_types = {
        'software': {
            'keywords': ['api', 'backend', 'frontend', 'database', 'endpoint', 'authentication', 
                        'react', 'angular', 'vue', 'node', 'python', 'java', 'javascript',
                        'microservice', 'rest', 'graphql', 'sql', 'mongodb'],
            'weight': 0
        },
        'research': {
            'keywords': ['hypothesis', 'experiment', 'literature', 'methodology', 'analysis',
                        'research', 'study', 'survey', 'data collection', 'findings', 
                        'publication', 'peer review', 'statistical'],
            'weight': 0
        },
        'construction': {
            'keywords': ['blueprint', 'materials', 'contractor', 'building', 'foundation',
                        'structural', 'electrical', 'plumbing', 'hvac', 'permits',
                        'inspection', 'construction', 'renovation'],
            'weight': 0
        },
        'marketing': {
            'keywords': ['campaign', 'audience', 'content', 'branding', 'social media',
                        'seo', 'analytics', 'conversion', 'engagement', 'marketing',
                        'advertising', 'promotion', 'launch'],
            'weight': 0
        },
        'infrastructure': {
            'keywords': ['server', 'deployment', 'cloud', 'aws', 'azure', 'gcp', 'kubernetes',
                        'docker', 'ci/cd', 'monitoring', 'scaling', 'load balancer',
                        'infrastructure', 'devops', 'terraform'],
            'weight': 0
        },
        'compliance': {
            'keywords': ['hipaa', 'gdpr', 'compliance', 'regulation', 'audit', 'security',
                        'privacy', 'certification', 'standards', 'policy', 'sox',
                        'pci', 'iso', 'fhir', 'hl7'],
            'weight': 0
        }
    }
    
    # Count keyword matches for each type
    for ptype, data in project_types.items():
        for keyword in data['keywords']:
            if keyword in text_lower:
                data['weight'] += 1
    
    # Find type with highest weight
    detected_type = 'software'  # Default
    max_weight = 0
    for ptype, data in project_types.items():
        if data['weight'] > max_weight:
            max_weight = data['weight']
            detected_type = ptype
    
    # Define templates for each project type
    templates = {
        'software': [
            {"title": "Discovery & Requirements", "priority": "High"},
            {"title": "System Architecture & Design", "priority": "High"},
            {"title": "Backend Services & API", "priority": "High"},
            {"title": "Frontend & User Interface", "priority": "High"},
            {"title": "Integration & Middleware", "priority": "Medium"},
            {"title": "Testing & QA", "priority": "High"},
            {"title": "Security & Compliance", "priority": "High"},
            {"title": "Deployment & DevOps", "priority": "High"}
        ],
        'research': [
            {"title": "Literature & Hypothesis", "priority": "High"},
            {"title": "Methodology Design", "priority": "High"},
            {"title": "Data Collection", "priority": "High"},
            {"title": "Analysis & Interpretation", "priority": "High"},
            {"title": "Writing & Publication", "priority": "High"}
        ],
        'construction': [
            {"title": "Planning & Permits", "priority": "High"},
            {"title": "Site Preparation", "priority": "High"},
            {"title": "Structural Construction", "priority": "High"},
            {"title": "Systems Installation (MEP)", "priority": "High"},
            {"title": "Finishing & Interior", "priority": "Medium"},
            {"title": "Inspection & Handover", "priority": "High"}
        ],
        'marketing': [
            {"title": "Strategy & Audience", "priority": "High"},
            {"title": "Content & Creative", "priority": "High"},
            {"title": "Channel Setup", "priority": "Medium"},
            {"title": "Campaign Execution", "priority": "High"},
            {"title": "Analytics & Optimization", "priority": "High"}
        ],
        'infrastructure': [
            {"title": "Requirements & Planning", "priority": "High"},
            {"title": "Network & Security", "priority": "High"},
            {"title": "Compute & Storage", "priority": "High"},
            {"title": "Containerization & Orchestration", "priority": "High"},
            {"title": "CI/CD & Automation", "priority": "High"},
            {"title": "Monitoring & Observability", "priority": "High"}
        ],
        'compliance': [
            {"title": "Assessment & Gap Analysis", "priority": "High"},
            {"title": "Policy Development", "priority": "High"},
            {"title": "Technical Controls", "priority": "High"},
            {"title": "Training & Awareness", "priority": "Medium"},
            {"title": "Audit & Remediation", "priority": "High"}
        ]
    }
    
    logger.info(f"Detected project type: {detected_type} (confidence: {max_weight} keyword matches)")
    
    return {
        'type': detected_type,
        'confidence': max_weight,
        'templates': templates.get(detected_type, templates['software'])
    }


# -------------------- OUTPUT QUALITY VALIDATION --------------------
# Generic/meaningless patterns to detect
_GENERIC_PATTERNS = [
    'task 1', 'task 2', 'task 3',
    'step 1', 'step 2', 'step 3',
    'todo', 'tbd', 'placeholder',
    'generic', 'example', 'sample'
]


def _has_generic_pattern(title: str) -> bool:
    """
    Check if a title contains generic patterns.
    
    Returns:
        True if title contains generic patterns, False otherwise
    """
    title_lower = title.lower()
    return any(pattern in title_lower for pattern in _GENERIC_PATTERNS)


def _validate_title_quality(title: str, min_length: int = 5) -> bool:
    """
    Validate title quality (length check).
    
    Returns:
        True if title is valid, False if too short
    """
    return len(title) >= min_length


def _validate_subtasks(subtasks: List[Dict], issues: List[str]) -> None:
    """
    Validate subtasks and add issues to the list.
    """
    if not isinstance(subtasks, list):
        return
    
    for subtask in subtasks:
        if not isinstance(subtask, dict):
            continue
        
        st_title = subtask.get('title', '').lower()
        if _has_generic_pattern(st_title):
            issues.append(f"Subtask '{subtask.get('title')}' has generic title")


def _validate_task(task: Dict, milestone_title: str, issues: List[str]) -> None:
    """
    Validate a single task and add issues to the list.
    """
    if not isinstance(task, dict):
        return
    
    task_title = task.get('title', '').lower()
    task_title_display = task.get('title', '')
    
    # Check task title quality
    if not _validate_title_quality(task_title):
        issues.append(f"Task '{task_title_display}' in milestone '{milestone_title}' has very short title")
    
    if _has_generic_pattern(task_title):
        issues.append(f"Task '{task_title_display}' in milestone '{milestone_title}' has generic title")
    
    # Check for missing duration
    if 'duration_days' not in task or task.get('duration_days', 0) <= 0:
        issues.append(f"Task '{task_title_display}' has invalid or missing duration")
    
    # Check for unrealistic durations
    duration = task.get('duration_days', 0)
    if duration > 30:
        issues.append(f"Task '{task_title_display}' has unusually long duration: {duration} days")
    
    # Check subtasks
    subtasks = task.get('subtasks', [])
    _validate_subtasks(subtasks, issues)


def _validate_milestone(milestone: Dict, ms_idx: int, issues: List[str]) -> None:
    """
    Validate a single milestone and add issues to the list.
    """
    if not isinstance(milestone, dict):
        return
    
    ms_title = milestone.get('title', '').lower()
    ms_title_display = milestone.get('title', '')
    
    # Check milestone title quality
    if not _validate_title_quality(ms_title):
        issues.append(f"Milestone {ms_idx + 1} has very short title: '{ms_title_display}'")
    
    if _has_generic_pattern(ms_title):
        issues.append(f"Milestone {ms_idx + 1} has generic title: '{ms_title_display}'")
    
    tasks = milestone.get('tasks', [])
    if not isinstance(tasks, list):
        return
    
    # Check if milestone has too few tasks
    if len(tasks) < 2:
        issues.append(f"Milestone '{ms_title_display}' has only {len(tasks)} task(s)")
    
    # Validate each task
    for task in tasks:
        _validate_task(task, ms_title_display, issues)


def _log_validation_results(issues: List[str]) -> None:
    """
    Log validation results.
    """
    if issues:
        logger.warning(f"Quality validation found {len(issues)} issue(s):")
        for issue in issues[:10]:  # Log first 10 issues
            logger.warning(f"  - {issue}")
        if len(issues) > 10:
            logger.warning(f"  ... and {len(issues) - 10} more issues")
    else:
        logger.info("Quality validation passed - no issues found")


def validate_output_quality(result: Dict[str, Any]) -> List[str]:
    """
    Validate AI output quality and return list of issues found.
    Checks for generic/meaningless tasks and other quality problems.
    
    Returns:
        List of warning messages (empty if no issues)
    """
    issues = []
    
    if 'milestones' not in result or not isinstance(result['milestones'], list):
        issues.append("Missing or invalid milestones structure")
        return issues
    
    milestones = result['milestones']
    
    # Validate each milestone
    for ms_idx, milestone in enumerate(milestones):
        _validate_milestone(milestone, ms_idx + 1, issues)
    
    _log_validation_results(issues)
    return issues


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
            logger.info(f"Overrides provided to Gemini integration: user_feedback={fb}")
            if fb and isinstance(fb, str) and fb.strip():
                prompt += "\n\nUSER FEEDBACK AND MODIFICATIONS:\n" + fb.strip() + "\nApply these constraints and changes when generating the plan. Return JSON only."
        logger.info(f"Calling Gemini with prompt length {len(prompt)} characters")
        result = call_gemini(prompt)

        if "milestones" not in result or not isinstance(result["milestones"], list):
            result = _synthesize_backup_plan(files_text)

        milestones = result.get("milestones", [])
        if not isinstance(milestones, list):
            milestones = []

        milestones = _validate_and_enrich_milestones(milestones)

        # Detect project type for template selection
        project_type_info = detect_project_type(files_text)
        logger.info(f"Project type: {project_type_info['type']} (confidence: {project_type_info['confidence']} matches)")

        # Validate output quality
        quality_issues = validate_output_quality(result)
        if quality_issues:
            logger.warning(f"AI output has {len(quality_issues)} quality issues - may need regeneration")
            result['quality_issues'] = quality_issues[:20]  # Include first 20 issues in result

        constraints = _extract_constraints(overrides)
        
        # Log extracted constraints for transparency
        if constraints:
            logger.info("=== EXTRACTED CONSTRAINTS ===")
            for key, value in constraints.items():
                logger.info(f"  {key}: {value}")
            logger.info("=== END CONSTRAINTS ===")
        else:
            logger.info("No user constraints extracted from feedback")
        
        target_min = constraints.get("min_count") or 9
        target_max = constraints.get("max_count") or None
        exact = constraints.get("exact_count")

        if exact is not None:
            target_min = exact
            target_max = exact

        # if len(milestones) < target_min:
        #     logger.info(f"Expanding milestones from {len(milestones)} to {target_min} using {project_type_info['type']} templates")
        #     milestones = _expand_milestones(milestones, target_min, project_type_info['templates'])
        # if target_max is not None and len(milestones) > target_max:
        #     logger.info(f"Trimming milestones from {len(milestones)} to {target_max}")
        #     milestones = _trim_milestones(milestones, target_max)

        logger.info(f"Applying user constraints to {len(milestones)} milestones")
        milestones = _apply_user_constraints(milestones, constraints)

        result["milestones"] = milestones
        result["project_type"] = project_type_info['type']
        result["project_type_confidence"] = project_type_info['confidence']

        # Log result summary for verification
        logger.info("=== GEMINI ANALYSIS RESULT ===")
        logger.info(f"Project Type: {project_type_info['type']}")
        logger.info(f"Milestones: {len(milestones)}")
        logger.info(f"Total Tasks: {sum(len(m.get('tasks', [])) for m in milestones)}")
        logger.info(f"Quality Issues: {len(quality_issues)}")
        if quality_issues:
            logger.info(f"First 3 issues: {quality_issues[:3]}")
        logger.info("=== END OF ANALYSIS ===")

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
                    "start_offset_days": st_offset,
                    "assigned_role": subtask.get("assigned_role", "")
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
            if "assigned_role" in task:
                task_obj["assigned_role"] = task.get("assigned_role")
            
            validated_tasks.append(task_obj)
            
            # Update cumulative offset for next task
            cumulative_offset = task_offset + task_duration
        
        # Ensure at least 3 tasks per milestone
        # Ensure at least 3 tasks per milestone
        # REMOVED: Do not add generic tasks. Trust the AI output.
        # while len(validated_tasks) < 3:
        #    ... (generic task addition logic removed)
        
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





def _extract_exact_value(text: str, pattern: str) -> int:
    """
    Extract exact value from text using regex pattern.
    
    Returns:
        Extracted integer value or None if not found
    """
    match = re.search(pattern, text)
    if match:
        try:
            return int(match.group(1))
        except (ValueError, IndexError):
            pass
    return None


def _extract_range_values(text: str, pattern1: str, pattern2: str) -> tuple:
    """
    Extract range values from text using two regex patterns.
    
    Returns:
        Tuple of (min, max) or (None, None) if not found
    """
    match1 = re.search(pattern1, text)
    match2 = re.search(pattern2, text)
    match = match1 or match2
    
    if match:
        try:
            a = int(match.group(1))
            b = int(match.group(2))
            return (min(a, b), max(a, b))
        except (ValueError, IndexError):
            pass
    return (None, None)


def _extract_min_value(text: str, pattern: str) -> int:
    """
    Extract minimum value from text using regex pattern.
    
    Returns:
        Extracted integer value or None if not found
    """
    match = re.search(pattern, text)
    if match:
        try:
            return int(match.group(1))
        except (ValueError, IndexError):
            pass
    return None


def _extract_max_value(text: str, pattern: str) -> int:
    """
    Extract maximum value from text using regex pattern.
    
    Returns:
        Extracted integer value or None if not found
    """
    match = re.search(pattern, text)
    if match:
        try:
            return int(match.group(1))
        except (ValueError, IndexError):
            pass
    return None


def _extract_milestone_constraints(text: str, res: Dict[str, int]) -> None:
    """
    Extract milestone count constraints from text.
    """
    # Exact count
    exact = _extract_exact_value(text, r'(?:only|exactly|have only)\s*(\d+)\s*milestones?')
    if exact is not None:
        res['exact_count'] = exact
        return
    
    # Min count
    min_val = _extract_min_value(text, r'(?:at least|minimum|min)\s*(\d+)\s*milestones?')
    if min_val is not None:
        res['min_count'] = min_val
    
    # Max count
    max_val = _extract_max_value(text, r'(?:no more than|at most|max)\s*(\d+)\s*milestones?')
    if max_val is not None:
        res['max_count'] = max_val
    
    # Special case: "more milestones"
    if 'more milestones' in text and 'min_count' not in res:
        res['min_count'] = 12


def _extract_task_constraints(text: str, res: Dict[str, int]) -> None:
    """
    Extract task count constraints from text.
    """
    # Exact count
    exact = _extract_exact_value(text, r'(?:only|exactly|have only)\s*(\d+)\s*tasks?(?:\s*(?:per|each)\s*milestone)?')
    if exact is not None:
        res['tasks_exact'] = exact
        return
    
    # Range
    min_val, max_val = _extract_range_values(
        text,
        r'(\d+)\s*[\-–]\s*(\d+)\s*tasks?(?:\s*(?:per|each)\s*milestone)?',
        r'(?:between|from)\s*(\d+)\s*(?:and|to)\s*(\d+)\s*tasks?(?:\s*(?:per|each)\s*milestone)?'
    )
    if min_val is not None and max_val is not None:
        res['tasks_min'] = min_val
        res['tasks_max'] = max_val
        return
    
    # Min count
    if 'tasks_min' not in res:
        min_val = _extract_min_value(text, r'(?:at least|minimum|min)\s*(\d+)\s*tasks?(?:\s*(?:per|each)\s*milestone)?')
        if min_val is not None:
            res['tasks_min'] = min_val
    
    # Max count
    if 'tasks_max' not in res:
        max_val = _extract_max_value(text, r'(?:no more than|at most|max)\s*(\d+)\s*tasks?(?:\s*(?:per|each)\s*milestone)?')
        if max_val is not None:
            res['tasks_max'] = max_val


def _extract_subtask_constraints(text: str, res: Dict[str, int]) -> None:
    """
    Extract subtask count constraints from text.
    """
    st_word = r'(?:sub\s*tasks?|sub\-tasks?|steps?)'
    
    # Exact count
    exact = _extract_exact_value(text, r'(?:only|exactly|have only)\s*(\d+)\s*' + st_word + r'(?:\s*(?:per|each)\s*task)?')
    if exact is not None:
        res['subtasks_exact'] = exact
        return
    
    # Range
    min_val, max_val = _extract_range_values(
        text,
        r'(\d+)\s*[\-–]\s*(\d+)\s*' + st_word + r'(?:\s*(?:per|each)\s*task)?',
        r'(?:between|from)\s*(\d+)\s*(?:and|to)\s*(\d+)\s*' + st_word + r'(?:\s*(?:per|each)\s*task)?'
    )
    if min_val is not None and max_val is not None:
        res['subtasks_min'] = min_val
        res['subtasks_max'] = max_val
        return
    
    # Min count
    if 'subtasks_min' not in res:
        min_val = _extract_min_value(text, r'(?:at least|minimum|min)\s*(\d+)\s*' + st_word + r'(?:\s*(?:per|each)\s*task)?')
        if min_val is not None:
            res['subtasks_min'] = min_val
    
    # Max count
    if 'subtasks_max' not in res:
        max_val = _extract_max_value(text, r'(?:no more than|at most|max)\s*(\d+)\s*' + st_word + r'(?:\s*(?:per|each)\s*task)?')
        if max_val is not None:
            res['subtasks_max'] = max_val


def _extract_task_duration_constraints(text: str, res: Dict[str, int]) -> None:
    """
    Extract task duration constraints from text.
    """
    # Range
    min_val, max_val = _extract_range_values(
        text,
        r'(?:limit\s*tasks?\s*to|tasks?\s*(?:should|must)\s*(?:be|take)|task\s*durations?)\s*(\d+)\s*(?:[\-–]|to|and)\s*(\d+)\s*days',
        r'(\d+)\s*(?:[\-–]|to|and)\s*(\d+)\s*days\s*(?:per\s*task|for\s*tasks?)'
    )
    if min_val is not None and max_val is not None:
        res['task_duration_min'] = min_val
        res['task_duration_max'] = max_val
        return
    
    # Exact duration
    exact = _extract_exact_value(text, r'(?:exactly)\s*(\d+)\s*days\s*(?:per\s*task|for\s*tasks?)')
    if exact is not None:
        res['task_duration_min'] = exact
        res['task_duration_max'] = exact
        return
    
    # Limit (exact)
    if 'task_duration_min' not in res and 'task_duration_max' not in res:
        limit = _extract_exact_value(text, r'limit\s*tasks?\s*to\s*(\d+)\s*days')
        if limit is not None:
            res['task_duration_min'] = limit
            res['task_duration_max'] = limit
            return
    
    # Min duration
    if 'task_duration_min' not in res:
        min_val = _extract_min_value(text, r'(?:at least|minimum|min)\s*(\d+)\s*days\s*(?:per\s*task|for\s*tasks?)')
        if min_val is not None:
            res['task_duration_min'] = min_val
    
    # Max duration
    if 'task_duration_max' not in res:
        max_val = _extract_max_value(text, r'(?:no more than|at most|max)\s*(\d+)\s*days\s*(?:per\s*task|for\s*tasks?)')
        if max_val is not None:
            res['task_duration_max'] = max_val


def _extract_subtask_duration_constraints(text: str, res: Dict[str, int]) -> None:
    """
    Extract subtask duration constraints from text.
    """
    st_word = r'(?:sub\s*tasks?|sub\-tasks?|steps?)'
    
    # Range
    min_val, max_val = _extract_range_values(
        text,
        r'(?:limit\s*' + st_word + r'\s*to|' + st_word + r'\s*(?:should|must)\s*(?:be|take)|' + st_word + r'\s*durations?)\s*(\d+)\s*(?:[\-–]|to|and)\s*(\d+)\s*days',
        r'(\d+)\s*(?:[\-–]|to|and)\s*(\d+)\s*days\s*(?:per\s*' + st_word + r'|for\s*' + st_word + r')'
    )
    if min_val is not None and max_val is not None:
        res['subtask_duration_min'] = min_val
        res['subtask_duration_max'] = max_val
        return
    
    # Exact duration
    exact = _extract_exact_value(text, r'(?:exactly)\s*(\d+)\s*days\s*(?:per\s*' + st_word + r'|for\s*' + st_word + r')')
    if exact is not None:
        res['subtask_duration_min'] = exact
        res['subtask_duration_max'] = exact
        return
    
    # Limit (exact)
    if 'subtask_duration_min' not in res and 'subtask_duration_max' not in res:
        limit = _extract_exact_value(text, r'limit\s*' + st_word + r'\s*to\s*(\d+)\s*days')
        if limit is not None:
            res['subtask_duration_min'] = limit
            res['subtask_duration_max'] = limit
            return
    
    # Min duration
    if 'subtask_duration_min' not in res:
        min_val = _extract_min_value(text, r'(?:at least|minimum|min)\s*(\d+)\s*days\s*(?:per\s*' + st_word + r'|for\s*' + st_word + r')')
        if min_val is not None:
            res['subtask_duration_min'] = min_val
    
    # Max duration
    if 'subtask_duration_max' not in res:
        max_val = _extract_max_value(text, r'(?:no more than|at most|max)\s*(\d+)\s*days\s*(?:per\s*' + st_word + r'|for\s*' + st_word + r')')
        if max_val is not None:
            res['subtask_duration_max'] = max_val


def _extract_constraints(overrides: Dict = None) -> Dict[str, int]:
    """
    Extract user constraints from feedback text using regex patterns.
    
    Returns:
        Dictionary of extracted constraints
    """
    res = {}
    if not overrides or not isinstance(overrides, dict):
        return res
    
    fb = overrides.get('user_feedback')
    if not isinstance(fb, str) or not fb.strip():
        return res
    
    text = fb.lower()
    
    # Extract all constraint types
    _extract_milestone_constraints(text, res)
    _extract_task_constraints(text, res)
    _extract_subtask_constraints(text, res)
    _extract_task_duration_constraints(text, res)
    _extract_subtask_duration_constraints(text, res)
    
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
        if not isinstance(tasks, list):
            continue

        # Build id->task map for dependency resolution
        id_map = {t.get('id'): t for t in tasks if isinstance(t, dict) and 'id' in t}

        # Ensure subtasks have start offsets relative to parent by default
        for t in tasks:
            subs = t.get('subtasks', []) if isinstance(t.get('subtasks', []), list) else []
            sub_offset = 0
            for s in subs:
                if 'start_offset_days' not in s or s.get('start_offset_days') is None:
                    s['start_offset_days'] = sub_offset
                sub_offset += int(s.get('duration_days', 1))

        # Assign start offsets respecting explicit offsets and dependencies.
        # We'll iterate through tasks and compute a sensible start for each.
        current_offset = 0
        for t in tasks:
            # Normalize duration
            duration = int(t.get('duration_days', 3)) if t.get('duration_days') is not None else 3
            duration = max(1, duration)

            # If task already has an explicit start_offset_days, respect it
            if 'start_offset_days' in t and t.get('start_offset_days') is not None:
                try:
                    t_offset = max(0, int(t.get('start_offset_days', 0)))
                except Exception:
                    t_offset = 0
                t['start_offset_days'] = t_offset
                current_offset = max(current_offset, t_offset + duration)
                continue

            # If task has dependencies, compute earliest start after dependencies' ends
            deps = t.get('depends_on') or []
            dep_max = None
            if isinstance(deps, list) and deps:
                dep_ends = []
                for dep in deps:
                    dep_task = id_map.get(dep)
                    if dep_task:
                        dep_start = dep_task.get('start_offset_days')
                        dep_dur = dep_task.get('duration_days') or 1
                        try:
                            dep_start = int(dep_start)
                        except Exception:
                            dep_start = 0
                        try:
                            dep_dur = int(dep_dur)
                        except Exception:
                            dep_dur = 1
                        dep_ends.append(dep_start + dep_dur)
                if dep_ends:
                    dep_max = max(dep_ends)

            if dep_max is not None:
                # start after latest dependency end
                t['start_offset_days'] = dep_max
                current_offset = max(current_offset, dep_max + duration)
            else:
                # No explicit offset or dependencies: schedule sequentially after current_offset
                t['start_offset_days'] = current_offset
                current_offset += duration
    return milestones
