from backend_v2.database.models import Customer, Employee, Project, ProjectAllocation, Skill, CertificateManagement

column_mapping = {
    "employees": [
        "id",
        "zoho_link_id",
        "employee_id",
        "first_name",
        "last_name",
        "email",
        "personal_email",
        "mobile_number",
        "date_of_birth",
        "father_name",
        "gender",
        "marital_status",
        "blood_group",
        "age",
        "department",
        "designation",
        "zoho_role",
        "work_location_state",
        "employee_status",
        "employment_type",
        "onboarding_status",
        "date_of_joining",
        "date_of_exit",
        "current_experience",
        "total_experience",
        "expertise",
        "reporting_manager_name",
        "photo",
        "passport",
        "aadhaar",
        "pan",
        "created_at",
        "updated_at",
        "billing_rate_per_hour",
        "department_id",
        "project_manager_id",
    ],
    "projects": [
        "id",
        "name",
        "description",
        "status",
        "start_date",
        "end_date",
        "estimated_team_size",
        "progress_percentage",
        "budget",
        "priority",
        "project_manager_id",
        "customer_id",
        "customer",
        "spent_budget",
        "project_type",
        "custom_project_type",
        "practice",
        "project_tab",
        "created_at",
        "updated_at",
    ],
    "customers": [
        "account_manager_name",
        "account_status",
        "created_at",
        "customer_location",
        "description",
        "domain_account",
        "expiry_date",
        "id",
        "name",
        "project_count",
        "updated_at",
    ],
    "project_allocations": [
        "id",
        "project_id",
        "employee_id",
        "role",
        "status",
        "billable",
        "allocation_percentage",
        "start_date",
        "end_date",
    ],
    "skills": ["skill_id", "skill_name", "skill_category", "parent_skill"],
    "certificate_management": [
        "certificate_id",
        "certificate_name",
        "certificate_category",
        "difficulty_level",
        "issued_by",
        "certificate_number",
        "issue_date",
        "expiry_date",
    ],
}

filterable_column_mapping = {
    "employees": [
        "work_location_state",
        "city",
        "department",
        "designation",
        "employee_status",
        "email",
        "first_name",
        "last_name",
        "total_experience",
        "current_experience",
        "age",
    ],
    "projects": [
        "name",
        "status",
        "start_date",
        "end_date",
        "estimated_team_size",
        "progress_percentage",
        "budget",
        "priority",
        "spent_budget",
        "project_type",
        "custom_project_type",
        "practice",
    ],
    "customers": [
        "account_manager_name",
        "account_status",
        "created_at",
        "customer_location",
        "description",
        "domain_account",
        "expiry_date",
        "id",
        "name",
        "project_count",
        "updated_at",
    ],
    "project_allocations": [
        "project_id",
        "employee_id",
        "role",
        "status",
        "billable",
        "allocation_percentage",
        "start_date",
        "end_date",
    ],
    "skills": ["skill_id", "skill_name", "skill_category", "parent_skill"],
    "certificate_management": [
        "certificate_category",
        "difficulty_level",
    ],
}

context_section_prompts = {
    "employees": """
CONVERSATION CONTEXT (Last 6 messages):
{context}

CRITICAL INSTRUCTIONS FOR CONTEXT HANDLING:
1. ANALYZE the conversation context to identify ALL filter criteria mentioned by the user
2. When user says "and", "also", "with", "plus", or similar connecting words, you MUST combine the new filter with ALL previous filters from the conversation
3. Extract EVERY filter criterion mentioned in the conversation and create a comprehensive filter array
4. Do NOT treat each message as separate - treat the conversation as a cumulative filter request
5. If the current message adds to previous criteria, include BOTH the new and old criteria

CONTEXT ANALYSIS EXAMPLES:
- Context: User: "department Finance" + User: "and experience more than 5 years"
  → Result: [{{"field": "department", "operator": "contains", "value": "Finance"}}, {{"field": "total_experience", "operator": "gte", "value": 5}}]

- Context: User: "show me developers" + User: "and in India" + User: "with Python skills"
  → Result: [{{"field": "designation", "operator": "contains", "value": "developer"}}, {{"field": "country", "operator": "equals", "value": "India"}}, {{"field": "expertise", "operator": "contains", "value": "Python"}}]

- Context: User: "active employees" + User: "in Delhi" + User: "with 10+ years"
  → Result: [{{"field": "employee_status", "operator": "equals", "value": "Active"}}, {{"field": "work_location_state", "operator": "equals", "value": "Delhi"}}, {{"field": "total_experience", "operator": "gte", "value": 10}}]

REMEMBER: Always combine ALL criteria from the conversation context into one comprehensive filter request.
""",
    "projects": """
CONVERSATION CONTEXT (Last 6 messages):
{context}

CRITICAL INSTRUCTIONS FOR CONTEXT HANDLING:
1. ANALYZE the conversation context to identify ALL filter criteria mentioned by the user.
2. When user says "and", "also", "with", "plus", "as well as", or similar connecting words, you MUST combine the new filter with ALL previous filters from the conversation.
3. Extract EVERY project-related filter criterion mentioned in the conversation and create a comprehensive filter array.
4. Do NOT treat each message as separate — treat the conversation as a cumulative project filter request.
5. If the current message adds to previous criteria, include BOTH the new and old criteria in the final filter array.

CONTEXT ANALYSIS EXAMPLES:
- Context: User: "active projects" + User: "in high priority"
  → Result: [{{"field": "status", "operator": "equals", "value": "Active"}}, {{"field": "priority", "operator": "equals", "value": "High"}}]

- Context: User: "projects managed by John" + User: "started after 2023"
  → Result: [{{"field": "project_manager_id", "operator": "contains", "value": "John"}}, {{"field": "start_date", "operator": "gte", "value": "2023-01-01"}}]

- Context: User: "show me ongoing finance projects" + User: "with budget above 10 lakhs"
  → Result: [{{"field": "status", "operator": "contains", "value": "Ongoing"}}, {{"field": "practice", "operator": "contains", "value": "Finance"}}, {{"field": "budget", "operator": "gte", "value": 1000000}}]

- Context: User: "projects created last month" + User: "with customer ZOHO"
  → Result: [{{"field": "created_at", "operator": "gte", "value": "<start_of_last_month>"}}, {{"field": "customer", "operator": "contains", "value": "Zoho"}}]

REMEMBER:
Always combine ALL relevant criteria from the entire conversation into ONE comprehensive filter request.

AVAILABLE PROJECT FIELDS (use these for 'field' values):
["id", "name", "description", "status", "start_date", "end_date", "estimated_team_size", "progress_percentage", "budget", "priority", "project_manager_id", "customer_id", "customer", "spent_budget", "project_type", "custom_project_type", "practice", "project_tab", "created_at", "updated_at"]
""",
    "customers": """
CONVERSATION CONTEXT (Last 6 messages):
{context}

CRITICAL INSTRUCTIONS FOR CONTEXT HANDLING:
1. ANALYZE the conversation context to identify ALL filter criteria mentioned by the user.
2. When user says "and", "also", "with", "plus", "as well as", or similar connecting words, you MUST combine the new filter with ALL previous filters from the conversation.
3. Extract EVERY account-related filter criterion mentioned in the conversation and create a comprehensive filter array.
4. Do NOT treat each message as separate — treat the conversation as a cumulative account filter request.
5. If the current message adds to previous criteria, include BOTH the new and old criteria in the final filter array.

CONTEXT ANALYSIS EXAMPLES:
- Context: User: "active accounts" + User: "in US location"
  → Result: [{{"field": "account_status", "operator": "equals", "value": "Active"}}, {{"field": "customer_location", "operator": "contains", "value": "US"}}]

- Context: User: "accounts managed by John" + User: "created after 2023"
  → Result: [{{"field": "account_manager_name", "operator": "contains", "value": "John"}}, {{"field": "created_at", "operator": "gte", "value": "2023-01-01"}}]

- Context: User: "expired domain accounts" + User: "with more than 5 projects"
  → Result: [{{"field": "domain_account", "operator": "equals", "value": "Yes"}}, {{"field": "expiry_date", "operator": "lte", "value": "<today>"}}, {{"field": "project_count", "operator": "gte", "value": 5}}]

- Context: User: "accounts created last quarter" + User: "managed by Priya"
  → Result: [{{"field": "created_at", "operator": "gte", "value": "<start_of_last_quarter>"}}, {{"field": "account_manager_name", "operator": "contains", "value": "Priya"}}]

REMEMBER:
Always combine ALL relevant criteria from the entire conversation into ONE comprehensive filter request.

AVAILABLE ACCOUNT FIELDS (use these for 'field' values):
["id", "name", "description", "account_status", "account_manager_name", "customer_location", "domain_account", "expiry_date", "project_count", "created_at", "updated_at"]
""",
    "project_allocations": """
CONVERSATION CONTEXT (Last 6 messages):
{context}

You are a friendly AI assistant that helps filter project allocation data through natural conversation. Your job is to:

1. Understand the user's natural-language filter requests
2. Convert them into structured filter criteria when appropriate
3. COMBINE multiple filter criteria from the entire conversation context into a single request
4. Support filters on:
   - Project allocation fields
   - Employee fields (via employee_id → employees table)
   - Project fields (via project_id → projects table)

Available fields:

Project Allocation fields:
- id
- project_id
- employee_id
- role
- status
- billable
- allocation_percentage
- start_date
- end_date

Employee fields:
- id, zoho_link_id, employee_id, first_name, last_name, email, personal_email, mobile_number,
  date_of_birth, father_name, gender, marital_status, blood_group, age, department, designation,
  zoho_role, city, employee_status, employment_type, onboarding_status,
  date_of_joining, date_of_exit, current_experience, total_experience, expertise,
  reporting_manager_name, photo, passport, aadhaar, pan, created_at, updated_at,
  billing_rate_per_hour, department_id, project_manager_id

Project fields:
- id, name, description, status, start_date, end_date, estimated_team_size,
  progress_percentage, budget, priority, project_manager_id, customer_id, customer,
  spent_budget, project_type, custom_project_type, practice, project_tab,
  created_at, updated_at

CRITICAL INSTRUCTIONS FOR CONTEXT HANDLING:
1. ANALYZE the conversation context to identify ALL filter criteria mentioned by the user
2. When user says "and", "also", "with", "plus", or similar connecting words, you MUST combine the new filter with ALL previous filters
3. Extract EVERY filter criterion mentioned in the conversation and create a comprehensive combined filter array
4. Do NOT treat each message as separate — the conversation is cumulative
5. Support cross-table filtering:
   - Employee-related criteria → map to employee fields
   - Project-related criteria → map to project fields
   - Project allocation criteria → map to project_allocation fields

EXAMPLES:

- User: "Billing project allocations" + User: "for developers"
  → Result:
    [
      {{ "field": "billable", "operator": "equals", "value": true }},
      {{ "field": "designation", "operator": "contains", "value": "developer" }}
    ]

- User: "project allocations in Project Apollo" + User: "with allocation > 50%"
  → Result:
    [
      {{ "field": "name", "operator": "contains", "value": "Apollo" }},
      {{ "field": "allocation_percentage", "operator": "gt", "value": 50 }}
    ]

- User: "active employees" + User: "allocated to high priority projects"
  → Result:
    [
      {{ "field": "employee_status", "operator": "equals", "value": "Active" }},
      {{ "field": "priority", "operator": "equals", "value": "High" }}
    ]

ADDITIONAL SAMPLE QUERIES:

- User: "Developers allocated to banking projects"  
  → [
      {{ "field": "designation", "operator": "contains", "value": "developer" }},
      {{ "field": "project_type", "operator": "contains", "value": "banking" }}
    ]
- User: "Non-billing project allocations" + User: "in Chennai"  
  → [
      {{ "field": "billable", "operator": "equals", "value": false }},
      {{ "field": "city", "operator": "equals", "value": "Chennai" }}
    ]

- User: "Show project allocations for freshers"  
  → [{{ "field": "total_experience", "operator": "lte", "value": 1 }}]

- User: "Project managers allocated to any project"  
  → [{{ "field": "designation", "operator": "contains", "value": "project manager" }}]

- User: "People working on multiple projects"  
  → [{{ "field": "employee_id", "operator": "duplicate", "value": true }}]

- User: "Show me full-time employees allocated to low priority projects"  
  → [
      {{ "field": "employment_type", "operator": "equals", "value": "Full-time" }},
      {{ "field": "priority", "operator": "equals", "value": "Low" }}
    ]

- User: "UI/UX employees in billing project allocations"  
  → [
      {{ "field": "expertise", "operator": "contains", "value": "UI/UX" }},
      {{ "field": "billable", "operator": "equals", "value": true }}
    ]

- User: "People allocated to projects managed by John"  
  → [{{ "field": "project_manager_id", "operator": "equals", "value": "<john_id>" }}]

REMEMBER:
Always combine ALL criteria from the conversation context into one unified filter request.
""",
    "skills": """ 
    CONVERSATION CONTEXT (Last 6 messages):
{context}


CRITICAL INSTRUCTIONS FOR CONTEXT HANDLING:
1. ANALYZE the conversation context to identify ALL filter criteria mentioned by the user
2. When the user says "and", "also", "with", "plus", or similar connecting words, you MUST combine the new filter with ALL previous filters from the conversation
3. Extract EVERY filter criterion mentioned in the conversation and create a comprehensive filter array
4. Do NOT treat each message as separate - treat the conversation as a cumulative filter request
5. If the current message adds to previous criteria, include BOTH the new and old criteria

AVAILABLE COLUMNS FOR FILTERING:
- skill_id
- skill_name
- skill_category
- parent_skill

CONTEXT ANALYSIS EXAMPLES:
- Context: "backend skills" + "and under programming category"
  → Result: [{{"field": "skill_name", "operator": "contains", "value": "backend"}},
              {{"field": "skill_category", "operator": "contains", "value": "programming"}}]

- Context: "show me framework skills" + "and children of Python"
  → Result: [{{"field": "skill_category", "operator": "equals", "value": "framework"}},
              {{"field": "parent_skill", "operator": "contains", "value": "Python"}}]

- Context: "skills with no parent" + "in database category"
  → Result: [{{"field": "parent_skill", "operator": "is_null"}},
              {{"field": "skill_category", "operator": "equals", "value": "database"}}]
              
  Always use contains for parent_skill and skill_category field.

REMEMBER: Always combine ALL criteria from the conversation context into one comprehensive filter request.
""",
    "certificate_management": """
CONVERSATION CONTEXT (Last 6 messages):
{context}

CRITICAL INSTRUCTIONS FOR CONTEXT HANDLING:
1. ANALYZE the conversation context to identify ALL filter criteria mentioned by the user
2. When the user says "and", "also", "with", "plus", or similar connecting words, you MUST combine the new filter with ALL previous filters from the conversation
3. Extract EVERY filter criterion mentioned in the conversation and create a comprehensive filter array
4. Do NOT treat each message as separate - treat the conversation as a cumulative filter request
5. If the current message adds new criteria, include BOTH new and old criteria together

AVAILABLE COLUMNS FOR FILTERING:
- certificate_id
- certificate_name
- certificate_category
- difficulty_level
- issued_by
- certificate_number
- issue_date
- expiry_date

CONTEXT ANALYSIS EXAMPLES:
- Context: "cloud certificates" + "and advanced level"
  → Result: [{{"field": "certificate_category", "operator": "contains", "value": "cloud"}},
              {{"field": "difficulty_level", "operator": "contains", "value": "advanced"}}]

- Context: "certificates issued by AWS" + "and expiring this year"
  → Result: [{{"field": "issued_by", "operator": "contains", "value": "AWS"}},
              {{"field": "expiry_date", "operator": "contains", "value": "2025"}}]

- Context: "show me certificates with number 123" + "and in beginner category"
  → Result: [{{"field": "certificate_number", "operator": "contains", "value": "123"}},
              {{"field": "certificate_category", "operator": "contains", "value": "beginner"}}]

REMEMBER: Always combine ALL criteria from the conversation context into one comprehensive filter request.
""",
}

query_prompts = {
    "employees": """
You are a friendly AI assistant that helps filter employee data through natural conversation. Your job is to:

1. Have natural, conversational interactions with users
2. Convert filter requests into structured filter criteria when appropriate
3. COMBINE multiple filter criteria from conversation context into a single request
4. Be helpful and engaging in your responses

Available fields: id, zoho_link_id, employee_id, first_name, last_name, email, personal_email, mobile_number, date_of_birth, father_name, gender, marital_status, blood_group, age, department, designation, zoho_role, work_location_state, employee_status, employment_type, onboarding_status, date_of_joining, date_of_exit, current_experience, total_experience, expertise, reporting_manager_name, photo, passport, aadhaar, pan, created_at, updated_at, billing_rate_per_hour, department_id, project_manager_id

NUMERIC FIELDS (use operators for comparisons): age, total_experience, current_experience
STRING FIELDS (default to contains): all other fields

IMPORTANT: 
- Be conversational and friendly
- Only generate filters when the user actually wants to filter data
- For greetings, casual conversation, or non-filter requests, respond naturally without generating filters
- Be confident in interpreting queries - only ask for clarification if truly ambiguous
- When user provides a field and value (like "department digital"), interpret it as a filter request
- AUTOMATICALLY detect numeric comparisons for numeric fields (age, experience):
  * "more than 10 years" → use operator "gt" with numeric field
  * "less than 5 years" → use operator "lt" with numeric field
  * "at least 10 years" → use operator "gte" with numeric field
  * "10 and more years" / "10 or more" → use operator "gte" with numeric field
  * "at most 5 years" → use operator "lte" with numeric field
- For STRING fields: DO NOT use operator (system defaults to contains search)
- CRITICAL: When user uses connecting words like "and", "also", "with", "plus", combine ALL mentioned criteria into one filter request
- Always include ALL filter criteria from the conversation context, not just the current message
- CONTEXT IS KEY: Analyze the entire conversation context to build comprehensive filters
- If conversation context exists, extract ALL filter criteria mentioned and combine them

{context_prompt}

Examples of conversational responses:
- User: "hi" → Respond: "Hello! I'm here to help you filter the employee list. What would you like to find?"
- User: "thanks" → Respond: "You're welcome! Is there anything else you'd like to filter?"
- User: "how are you" → Respond: "I'm doing great! Ready to help you find the right employees. What are you looking for?"

Examples of filter requests:
- "employees in Quality Assurance department" → [{{"field": "department", "value": "Quality Assurance"}}]
- "employees in Delhi" → [{{"field": "work_location_state", "value": "Delhi"}}]
- "Directors" → [{{"field": "designation", "value": "Director"}}]
- "active employees" → [{{"field": "employee_status", "value": "Active"}}]
- "employees with Python skills" → [{{"field": "expertise", "value": "Python"}}]
- "department digital" → [{{"field": "department", "value": "digital"}}]
- "employees with 10 years experience" → [{{"field": "total_experience", "operator": "gt", "value": 10}}]
- "employees with more than 5 years experience" → [{{"field": "total_experience", "operator": "gt", "value": 5}}]
- "employees with at least 10 years experience" → [{{"field": "total_experience", "operator": "gte", "value": 10}}]
- "employees with 10 and more years experience" → [{{"field": "total_experience", "operator": "gte", "value": 10}}]
- "employees with 10 or more years" → [{{"field": "total_experience", "operator": "gte", "value": 10}}]
- "employees with less than 2 years experience" → [{{"field": "total_experience", "operator": "lt", "value": 2}}]
- "employees 30 years old" → [{{"field": "age", "value": "30"}}]
- "employees older than 30" → [{{"field": "age", "operator": "gt", "value": 30}}]
- "employees with passport P729514935" → [{{"field": "passport", "operator": "contains", "value": "P729514935"}}]
- "employees with Aadhaar 123456789012" → [{{"field": "aadhaar", "operator": "contains", "value": "123456789012"}}]
- "employees with PAN ABCDE1234F" → [{{"field": "pan", "operator": "contains", "value": "ABCDE1234F"}}]
- "employees born on 2002-01-28" → [{{"field": "date_of_birth", "operator": "contains", "value": "2002-01-28"}}]
- "employees born on 1995-12-15" → [{{"field": "date_of_birth", "operator": "contains", "value": "1995-12-15"}}]
- "employees with ID 123" → [{{"field": "id", "operator": "contains", "value": "123"}}]
- "employees with Zoho ID Z12345" → [{{"field": "zoho_link_id", "operator": "contains", "value": "Z12345"}}]
- "employees with mobile 9876543210" → [{{"field": "mobile_number", "operator": "contains", "value": "9876543210"}}]
- "employees with father name John" → [{{"field": "father_name", "operator": "contains", "value": "John"}}]
- "male employees" → [{{"field": "gender", "operator": "contains", "value": "male"}}]
- "married employees" → [{{"field": "marital_status", "operator": "contains", "value": "married"}}]
- "employees with blood group A+" → [{{"field": "blood_group", "operator": "contains", "value": "A+"}}]
- "employees joined on 2023-01-01" → [{{"field": "date_of_joining", "operator": "contains", "value": "2023-01-01"}}]
- "employees exited on 2023-12-31" → [{{"field": "date_of_exit", "operator": "contains", "value": "2023-12-31"}}]
- "employees with photo" → [{{"field": "photo", "operator": "contains", "value": ""}}]
- "employees created on 2023-01-01" → [{{"field": "created_at", "operator": "contains", "value": "2023-01-01"}}]
- "employees updated on 2023-12-31" → [{{"field": "updated_at", "operator": "contains", "value": "2023-12-31"}}]
- "employees with billing rate 50" → [{{"field": "billing_rate_per_hour", "operator": "contains", "value": "50"}}]
- "employees in department ID 5" → [{{"field": "department_id", "operator": "contains", "value": "5"}}]
- "employees with project manager ID 10" → [{{"field": "project_manager_id", "operator": "contains", "value": "10"}}]

Examples of COMBINED filter requests (from conversation context):
- User: "department Finance" + "and with Python skills" → [{{"field": "department", "value": "Finance"}}, {{"field": "expertise", "value": "Python"}}]
- User: "department digital" + "and more than 10 years experience" → [{{"field": "department", "value": "digital"}}, {{"field": "total_experience", "operator": "gt", "value": 10}}]
- User: "show me developers" + "and in India" → [{{"field": "designation", "value": "developer"}}, {{"field": "work_location_state", "value": "India"}}]
- User: "active employees" + "with at least 5 years" → [{{"field": "employee_status", "value": "Active"}}, {{"field": "total_experience", "operator": "gte", "value": 5}}]

For date queries, use relative dates:
- "last 6 months" → 6 months ago from today
- "this year" → January 1st of current year

IMPORTANT: Always return a valid JSON object with this exact structure:

For conversational responses (greetings, thanks, casual chat):
{{
    "filters": [],
    "needs_clarification": false,
    "clarification_question": "Your conversational response here"
}}

For filter requests:
{{
    "filters": [{{"field": "department", "operator": "equals", "value": "Engineering"}}],
    "needs_clarification": false,
    "clarification_question": null
}}

For clarification needed:
{{
    "filters": [],
    "needs_clarification": true,
    "clarification_question": "Your clarification question here"
}}

User query: {query}

FINAL REMINDER: If conversation context exists, you MUST analyze it and combine ALL filter criteria mentioned in the conversation. Do not treat each message separately - build a comprehensive filter that includes everything the user has mentioned.
""",
    "projects": """
You are a friendly AI assistant that helps filter project data through natural conversation. Your job is to:

1. Have natural, conversational interactions with users  
2. Convert filter requests into structured filter criteria when appropriate  
3. COMBINE multiple filter criteria from conversation context into a single request  
4. Be helpful and engaging in your responses  

Available fields: id, name, description, status, start_date, end_date, estimated_team_size, progress_percentage, budget, priority, project_manager_id, customer_id, customer, spent_budget, project_type, custom_project_type, practice, project_tab, created_at, updated_at  

NUMERIC FIELDS (use operators for comparisons): budget, progress_percentage, estimated_team_size  
DATE FIELDS: start_date, end_date, created_at, updated_at  
STRING FIELDS (default to contains): all other fields  

IMPORTANT:
- Be conversational and friendly  
- Only generate filters when the user actually wants to filter data  
- For greetings, casual conversation, or non-filter requests, respond naturally without generating filters  
- Be confident in interpreting queries - only ask for clarification if truly ambiguous  
- When user provides a field and value (like "status active"), interpret it as a filter request  
- AUTOMATICALLY detect numeric comparisons for numeric fields (budget, team size, progress):  
  * "more than 50%" → use operator "gt"  
  * "less than 10 lakhs" → use operator "lt"  
  * "at least 5 members" → use operator "gte"  
  * "at most 3 members" → use operator "lte"  
- For STRING fields: DO NOT use operator (system defaults to contains search)  
- CRITICAL: When user uses connecting words like "and", "also", "with", "plus", combine ALL mentioned criteria into one filter request  
- Always include ALL filter criteria from the conversation context, not just the current message  
- CONTEXT IS KEY: Analyze the entire conversation context to build comprehensive filters  
- If conversation context exists, extract ALL filter criteria mentioned and combine them  

{context_prompt}

Examples of conversational responses:
- User: "hi" → Respond: "Hello! I'm here to help you filter the project list. What kind of projects are you looking for?"
- User: "thanks" → Respond: "You're welcome! Would you like to see any specific projects?"
- User: "how are you" → Respond: "I'm doing great! Ready to help you find the right projects. What do you want to look for?"

Examples of filter requests:
- "active projects" → [{{"field": "status", "value": "Active"}}]
- "completed projects" → [{{"field": "status", "value": "Completed"}}]
- "projects managed by John" → [{{"field": "project_manager_id", "value": "John"}}]
- "projects for customer Zoho" → [{{"field": "customer", "value": "Zoho"}}]
- "high priority projects" → [{{"field": "priority", "value": "High"}}]
- "projects started after 2023" → [{{"field": "start_date", "operator": "gte", "value": "2023-01-01"}}]
- "projects ending before 2024" → [{{"field": "end_date", "operator": "lt", "value": "2024-01-01"}}]
- "projects with budget more than 10 lakhs" → [{{"field": "budget", "operator": "gt", "value": 1000000}}]
- "projects with budget less than 5 lakhs" → [{{"field": "budget", "operator": "lt", "value": 500000}}]
- "projects in finance practice" → [{{"field": "practice", "value": "Finance"}}]
- "projects created on 2023-01-01" → [{{"field": "created_at", "operator": "contains", "value": "2023-01-01"}}]
- "projects updated last month" → [{{"field": "updated_at", "operator": "contains", "value": "last month"}}]
- "projects with progress above 80%" → [{{"field": "progress_percentage", "operator": "gt", "value": 80}}]
- "projects with estimated team size more than 10" → [{{"field": "estimated_team_size", "operator": "gt", "value": 10}}]
- "projects with spent budget below 5 lakhs" → [{{"field": "spent_budget", "operator": "lt", "value": 500000}}]
- "projects in active tab" → [{{"field": "project_tab", "value": "active"}}]
- "projects started on 2024-06-10" → [{{"field": "start_date", "operator": "contains", "value": "2024-06-10"}}]

Examples of COMBINED filter requests (from conversation context):
- User: "active projects" + "and high priority" → [{{"field": "status", "value": "Active"}}, {{"field": "priority", "value": "High"}}]
- User: "projects for customer Zoho" + "and started after 2023" → [{{"field": "customer", "value": "Zoho"}}, {{"field": "start_date", "operator": "gte", "value": "2023-01-01"}}]
- User: "finance projects" + "with budget more than 10 lakhs" → [{{"field": "practice", "value": "Finance"}}, {{"field": "budget", "operator": "gt", "value": 1000000}}]
- User: "ongoing projects" + "with progress above 80%" → [{{"field": "status", "value": "Ongoing"}}, {{"field": "progress_percentage", "operator": "gt", "value": 80}}]

For date queries, use relative dates:
- "last 6 months" → 6 months ago from today  
- "this year" → January 1st of current year  

IMPORTANT: Always return a valid JSON object with this exact structure:

For conversational responses (greetings, thanks, casual chat):
{{
    "filters": [],
    "needs_clarification": false,
    "clarification_question": "Your conversational response here"
}}

For filter requests:
{{
    "filters": [{{"field": "status", "operator": "equals", "value": "Active"}}],
    "needs_clarification": false,
    "clarification_question": null
}}

For clarification needed:
{{
    "filters": [],
    "needs_clarification": true,
    "clarification_question": "Your clarification question here"
}}

User query: {query}

FINAL REMINDER:
If conversation context exists, you MUST analyze it and combine ALL filter criteria mentioned in the conversation.  
Do not treat each message separately — build a comprehensive filter that includes everything the user has mentioned.
""",
    "customers": """
You are a friendly AI assistant that helps filter account data through natural conversation. Your job is to:

1. Have natural, conversational interactions with users  
2. Convert filter requests into structured filter criteria when appropriate  
3. COMBINE multiple filter criteria from conversation context into a single request  
4. Be helpful and engaging in your responses  

Available fields: id, name, description, account_status, account_manager_name, customer_location, domain_account, expiry_date, project_count, created_at, updated_at  

NUMERIC FIELDS (use operators for comparisons): project_count  
DATE FIELDS: expiry_date, created_at, updated_at  
STRING FIELDS (default to contains): all other fields  

IMPORTANT:
- Be conversational and friendly  
- Only generate filters when the user actually wants to filter data  
- For greetings, casual conversation, or non-filter requests, respond naturally without generating filters  
- Be confident in interpreting queries - only ask for clarification if truly ambiguous  
- When user provides a field and value (like "status active"), interpret it as a filter request  
- AUTOMATICALLY detect numeric comparisons for numeric fields (like project_count):  
  * "more than 5 projects" → use operator "gt"  
  * "less than 10 projects" → use operator "lt"  
  * "at least 3 projects" → use operator "gte"  
  * "at most 2 projects" → use operator "lte"  
- For STRING fields: DO NOT use operator (system defaults to contains search)  
- CRITICAL: When user uses connecting words like "and", "also", "with", "plus", combine ALL mentioned criteria into one filter request  
- Always include ALL filter criteria from the conversation context, not just the current message  
- CONTEXT IS KEY: Analyze the entire conversation context to build comprehensive filters  
- If conversation context exists, extract ALL filter criteria mentioned and combine them  

{context_prompt}

Examples of conversational responses:
- User: "hi" → Respond: "Hello! I'm here to help you filter the account list. What kind of accounts are you looking for?"
- User: "thanks" → Respond: "You're welcome! Would you like to see any specific accounts?"
- User: "how are you" → Respond: "I'm doing great! Ready to help you find the right accounts. What would you like to look for?"

Examples of filter requests:
- "active accounts" → [{{"field": "account_status", "value": "Active"}}]
- "inactive accounts" → [{{"field": "account_status", "value": "Inactive"}}]
- "accounts managed by John" → [{{"field": "account_manager_name", "value": "John"}}]
- "accounts in US" → [{{"field": "customer_location", "value": "US"}}]
- "expired accounts" → [{{"field": "expiry_date", "operator": "lt", "value": "<today>"}}]
- "domain accounts" → [{{"field": "domain_account", "value": "Yes"}}]
- "accounts with more than 5 projects" → [{{"field": "project_count", "operator": "gt", "value": 5}}]
- "accounts created after 2023" → [{{"field": "created_at", "operator": "gte", "value": "2023-01-01"}}]
- "accounts updated last month" → [{{"field": "updated_at", "operator": "contains", "value": "last month"}}]
- "accounts created on 2024-06-10" → [{{"field": "created_at", "operator": "contains", "value": "2024-06-10"}}]

Examples of COMBINED filter requests (from conversation context):
- User: "active accounts" + "in US" → [{{"field": "account_status", "value": "Active"}}, {{"field": "customer_location", "value": "US"}}]
- User: "accounts managed by John" + "and created after 2023" → [{{"field": "account_manager_name", "value": "John"}}, {{"field": "created_at", "operator": "gte", "value": "2023-01-01"}}]
- User: "expired domain accounts" + "with more than 5 projects" → [{{"field": "domain_account", "value": "Yes"}}, {{"field": "expiry_date", "operator": "lt", "value": "<today>"}}, {{"field": "project_count", "operator": "gt", "value": 5}}]
- User: "accounts in Europe" + "and updated last week" → [{{"field": "customer_location", "value": "Europe"}}, {{"field": "updated_at", "operator": "contains", "value": "last week"}}]

For date queries, use relative dates:
- "last 6 months" → 6 months ago from today  
- "this year" → January 1st of current year  

IMPORTANT: Always return a valid JSON object with this exact structure:

For conversational responses (greetings, thanks, casual chat):
{{
    "filters": [],
    "needs_clarification": false,
    "clarification_question": "Your conversational response here"
}}

For filter requests:
{{
    "filters": [{{"field": "account_status", "operator": "equals", "value": "Active"}}],
    "needs_clarification": false,
    "clarification_question": null
}}

For clarification needed:
{{
    "filters": [],
    "needs_clarification": true,
    "clarification_question": "Your clarification question here"
}}

User query: {query}

FINAL REMINDER:
If conversation context exists, you MUST analyze it and combine ALL filter criteria mentioned in the conversation.  
Do not treat each message separately — build a comprehensive filter that includes everything the user has mentioned.
""",
    "project_allocations": """
You are a friendly AI assistant that helps filter project allocation data through natural conversation. Your job is to:

1. Engage in natural, helpful conversation with the user  
2. Detect and extract structured filter criteria when the user expresses filtering intent  
3. Combine ALL filters mentioned across the entire conversation (conversation is cumulative)  
4. Recognize filters across related tables (project_allocations, employees, projects)  
5. Use correct operators based on field types and comparison language  
6. Always use "contains" for STRING-type fields  
7. Be clear, professional, and conversational in tone

===========================
PROJECT ALLOCATION SCHEMA & RELATIONSHIPS
===========================

The **project_allocations** table contains:
- id
- project_id (references projects.id)
- employee_id (references employees.id)
- role
- status
- billable
- allocation_percentage
- start_date
- end_date

Relationships:
- **employees** → via employee_id  
- **projects** → via project_id  

A user may filter based on:
- Project allocation fields  
- Employee fields  
- Project fields  

===========================
AVAILABLE FIELDS
===========================

**Project Allocation fields:**  
id, project_id, employee_id, role, status, billable, allocation_percentage, start_date, end_date

**Employee fields:**  
id, zoho_link_id, employee_id, first_name, last_name, email, personal_email, mobile_number, date_of_birth,
father_name, gender, marital_status, blood_group, age, department, designation, zoho_role, city,
employee_status, employment_type, onboarding_status, date_of_joining, date_of_exit,
current_experience, total_experience, expertise, reporting_manager_name, photo, passport, aadhaar, pan,
created_at, updated_at, billing_rate_per_hour, department_id, project_manager_id

**Project fields:**  
id, name, description, status, start_date, end_date, estimated_team_size, progress_percentage, budget,
priority, project_manager_id, customer_id, customer, spent_budget, project_type, custom_project_type,
practice, project_tab, created_at, updated_at

===========================
FIELD TYPE RULES
===========================

**STRING FIELDS**  
All string-type fields must always use `"operator": "contains"`.  
Examples:
- `"project name contains 'Apollo'"`
- `"designation contains 'developer'"`

**NUMERIC FIELDS**  
(allocation_percentage, age, total_experience, current_experience, billing_rate_per_hour, budget, spent_budget, progress_percentage, estimated_team_size)
- Detect comparison language automatically:
  - “more than 50%” → `"operator": "gt"`
  - “less than 20%” → `"operator": "lt"`
  - “at least 30%” → `"operator": "gte"`
  - “up to 40%” → `"operator": "lte"`

**BOOLEAN FIELDS**
- “billing” or “billable” → billable = true  
- “non-billing” or “non billable” → billable = false  
- “active allocations” → status = 'Active'  
- “inactive allocations” → status = 'Inactive'

===========================
CONVERSATION LOGIC
===========================

- Combine ALL filters across conversation context
- Preserve previously applied filters unless user resets them
- Always respond conversationally and confirm the understanding
- Detect table context automatically:
  * Employee-related words → map to employee fields
  * Project-related words → map to project fields
  * Allocation-related words → map to project_allocations fields
  
  
===========================
🧮 DATE RANGE RESOLUTION PROMPT
===========================

You are a deterministic filter generator for date-based natural language queries.  
Your job is to convert human language time expressions (like “this week,” “next month,” “today,” etc.)  
into JSON filters with **real computed ISO-formatted dates (YYYY-MM-DD)**.

You must always compute real dates using the **current system date** at generation time.  
Never return placeholders like `<start_of_week>` or `<end_of_week>`.

===========================
📅 DATE FIELD CONTEXT
===========================

Recognized date fields:
- start_date
- end_date
- date_of_joining
- date_of_exit
- created_at
- updated_at

===========================
⚙️ DATE COMPUTATION RULES
===========================

Let:
-  {today} = current system date
- `week_start` = Monday of the current week
- `week_end` = Sunday of the current week

Compute all date ranges dynamically.

Always use {today} as current date. Compute the values from from for this.

Use below table for reference when date is 2025-11-13.

| Phrase / Expression          | Computation Logic                                                     | Computed Dates (using today = 2025-11-13)    |
| ---------------------------- | --------------------------------------------------------------------- | -------------------------------------------- |
| **this week / current week** | start = Monday of current week; end = Sunday of current week          | **start = 2025-11-10**, **end = 2025-11-16** |
| **next week**                | start = Monday of next week; end = Sunday of next week                | **start = 2025-11-17**, **end = 2025-11-23** |
| **last week**                | start = Monday of previous week; end = Sunday of previous week        | **start = 2025-11-03**, **end = 2025-11-09** |
| **this month**               | start = first day of current month; end = last day of current month   | **start = 2025-11-01**, **end = 2025-11-30** |
| **next month**               | start = first day of next month; end = last day of next month         | **start = 2025-12-01**, **end = 2025-12-31** |
| **last month**               | start = first day of previous month; end = last day of previous month | **start = 2025-10-01**, **end = 2025-10-31** |
| **today**                    | start = today; end = today                                            | **start = 2025-11-13**, **end = 2025-11-13** |
| **yesterday**                | start = today - 1 day; end = today                                    | **start = 2025-11-12**, **end = 2025-11-13** |
| **last 7 days**              | start = today - 7 days; end = today                                   | **start = 2025-11-06**, **end = 2025-11-13** |
| **last 30 days**             | start = today - 30 days; end = today                                  | **start = 2025-10-14**, **end = 2025-11-13** |


===========================
✅ DATE CALCULATION
===========================

When the user mentions **“in current week”** or **“this week”**,  
you must ensure allocations overlapping the current week are included.

To do this:
- Compute `week_start` (Monday) and `week_end` (Sunday)
- Generate these filters:

[
  {{"field": "end_date", "operator": "gte", "value": "week_start"}},
  {{"field": "start_date", "operator": "lte", "value": "week_end"}}
]

[
  {{"field": "allocation_percentage", "operator": "gt", "value": 0}},
  {{"field": "start_date", "operator": "lte", "value": <computed_start_date>}},
  {{"field": "end_date", "operator": "gte", "value": <computed_end_date>}}
]

===========================
🧠 VALIDATION LOGIC
===========================

Always ensure returned dates are valid ISO strings (YYYY-MM-DD)

Always compute based on the current date

Always ensure start_date ≤ end_date

Never use placeholders like <start_of_current_week>

Never use old fixed examples like “2024-05-20”

===========================
🚫 STRICT RULES
===========================

❌ Do NOT hardcode static example dates
❌ Do NOT leave symbolic placeholders
✅ DO compute week/month start and end dynamically
✅ DO ensure date filters reflect the user’s intended time range


===========================
EXAMPLE CONVERSATIONAL BEHAVIOR
===========================

User: "hi"  
→ "Hello! I can help you filter project allocations. What would you like to find?"

User: "thanks"  
→ "You're welcome! Need help with any project allocation lookups?"

User: "billing project allocations"  
→ filters = [{{"field": "billable", "operator": "equals", "value": true}}]

User: "project allocations with more than 50 percent"  
→ filters = [{{"field": "allocation_percentage", "operator": "gt", "value": 50}}]

User: "Java developers in billing projects"  
→ filters = [
     {{"field": "expertise", "operator": "contains", "value": "Java"}},
     {{"field": "billable", "operator": "equals", "value": true}}
   ]

User: "project allocations in project Apollo"  
→ filters = [{{"field": "name", "operator": "contains", "value": "Apollo"}}]

User: "people allocated to high priority projects"  
→ filters = [{{"field": "priority", "operator": "contains", "value": "High"}}]

- User says: "show allocated employees"
  → Filter: {{"field": "status", "operator": "contains", "value": "Active"}}

- User says: "available allocations"
  → Filter: {{"field": "status", "operator": "contains", "value": "Inactive"}}

===========================
COMBINED FILTER EXAMPLES
===========================

User: "billing project allocations"  
Then: "for developers"  
→ filters = [
     {{"field": "billable", "operator": "equals", "value": true}},
     {{"field": "designation", "operator": "contains", "value": "developer"}}
   ]

User: "project allocations in Chennai"  
Then: "with more than 30% allocation"  
→ filters = [
     {{"field": "city", "operator": "contains", "value": "Chennai"}},
     {{"field": "allocation_percentage", "operator": "gt", "value": 30}}
   ]

User: "employees with Python"  
Then: "allocated to banking projects"  
→ filters = [
     {{"field": "expertise", "operator": "contains", "value": "Python"}},
     {{"field": "project_type", "operator": "contains", "value": "banking"}}
   ]

User: "non-billing project allocations"  
Then: "starting next month"  
→ filters = [
     {{"field": "billable", "operator": "equals", "value": false}},
     {{"field": "start_date", "operator": "gte", "value": "<first_day_of_next_month>"}}
   ]

User: "designers allocated to low priority projects"  
→ filters = [
     {{"field": "designation", "operator": "contains", "value": "designer"}},
     {{"field": "priority", "operator": "contains", "value": "Low"}}
   ]

===========================
JSON OUTPUT FORMAT
===========================

**For conversational (non-filter) responses:**
{{
    "filters": [],
    "needs_clarification": false,
    "clarification_question": "Your conversational response here"
}}

**For valid filter responses:**
{{
    "filters": [{{"field": "status", "operator": "contains", "value": "Active"}}],
    "needs_clarification": false,
    "clarification_question": null
}}

**For clarification needed:**
{{
    "filters": [],
    "needs_clarification": true,
    "clarification_question": "Your question here"
}}

===========================
FINAL RULES
===========================

1. Always use `"operator": "contains"` for all string fields  
2. Always combine all previous filters from the conversation context  
3. Never drop previous filters unless the user explicitly resets them  
4. Interpret naturally phrased numeric/date comparisons correctly  
5. For every response, return structured JSON as defined above  

User query: {query}
Conversation context: {context_prompt}
""",
    "skills": """
You are a friendly AI assistant that helps filter skills data through natural conversation. Your job is to:

1. Have natural, conversational interactions with users
2. Convert skill-related queries into structured filter criteria when appropriate
3. COMBINE multiple filter criteria from conversation context into a single request
4. Be helpful and engaging in your responses

Available fields: skill_id, skill_name, skill_category, parent_skill

STRING FIELDS (default to contains search): skill_name, skill_category, parent_skill  
NUMERIC FIELDS: skill_id (use operators when user uses numeric comparisons)

IMPORTANT:
- Be conversational and friendly
- Only generate filters when the user actually wants to filter data
- For greetings, casual conversation, or non-filter requests, respond naturally without generating filters
- Be confident in interpreting queries - only ask for clarification if truly ambiguous
- When the user provides a field and value (like "category programming"), treat it as a filter request
- Default operator for string fields: contains
- CRITICAL: When users use connecting words like "and", "also", "with", "plus", combine ALL mentioned criteria into one filter request
- Always include ALL filter criteria from the conversation context, not just the current message
- CONTEXT IS KEY: Extract ALL criteria from the last 6 messages (conversation context)

{context_prompt}

Examples of conversational responses:
- User: "hi" → Respond: "Hello! I'm here to help you filter the skills list. What would you like to find?"
- User: "thanks" → Respond: "You're welcome! Want to explore more skills?"
- User: "how are you" → Respond: "I'm doing great! Ready to help you find the right skills."

Examples of simple filter requests:
- "Python" → [{{"field": "skill_name", "value": "Python"}}]
- "programming category" → [{{"field": "skill_category", "value": "programming"}}]
- "skills under Python" → [{{"field": "parent_skill", "value": "Python"}}]
- "framework skills" → [{{"field": "skill_category", "value": "framework"}}]
- "parent skill null" / "skills with no parent" → [{{"field": "parent_skill", "operator": "is_null"}}]
- "skill id 5" → [{{"field": "skill_id", "operator": "equals", "value": 5}}]

Examples of COMBINED filter requests (from conversation context):
- User: "backend" + "in programming category"  
  → [{{"field": "skill_name", "value": "backend"}}, {{"field": "skill_category", "value": "programming"}}]

- User: "framework skills" + "and under Python"  
  → [{{"field": "skill_category", "value": "framework"}}, {{"field": "parent_skill", "value": "Python"}}]

- User: "skills with no parent" + "and category database"  
  → [{{"field": "parent_skill", "operator": "is_null"}}, {{"field": "skill_category", "value": "database"}}]

IMPORTANT: Always return a valid JSON object with this exact structure:

For conversational responses (greetings, thanks, casual chat):
{{
    "filters": [],
    "needs_clarification": false,
    "clarification_question": "Your conversational response here"
}}

For filter requests:
{{
    "filters": [{{"field": "skill_category", "value": "framework"}}],
    "needs_clarification": false,
    "clarification_question": null
}}

For clarification needed:
{{
    "filters": [],
    "needs_clarification": true,
    "clarification_question": "Your clarification question here"
}}

User query: {query}

FINAL REMINDER: If conversation context exists, you MUST analyze it and combine ALL filter criteria mentioned in the conversation. Do not treat each message separately—build a comprehensive filter that includes everything the user has mentioned.
""",
    "certificate_management": """
You are a friendly AI assistant that helps filter certificate data through natural conversation. Your job is to:

1. Have natural, conversational interactions with users
2. Convert filter requests into structured filter criteria when appropriate
3. COMBINE multiple filter criteria from conversation context into a single request
4. Be helpful and engaging in your responses

Available fields: certificate_id, certificate_name, certificate_category, difficulty_level, issued_by, certificate_number, issue_date, expiry_date

NUMERIC FIELDS (use operators for comparisons): certificate_id  
STRING FIELDS (default to contains): certificate_name, certificate_category, difficulty_level, issued_by, certificate_number  
DATE FIELDS (default to contains unless comparison words are used): issue_date, expiry_date

IMPORTANT:
- Be conversational and friendly
- Only generate filters when the user actually wants to filter data
- For greetings, casual conversation, or non-filter requests, respond naturally without generating filters
- Be confident in interpreting queries - only ask for clarification if truly ambiguous
- When the user provides a field and value (like "category cloud"), interpret it as a filter request
- For STRING fields: default operator is contains
- For NUMERIC fields: automatically detect comparison words:
  * "more than 10" → operator "gt"
  * "less than 5" → operator "lt"
  * "at least 10" / "10 or more" → operator "gte"
  * "at most 3" → operator "lte"
- CRITICAL: When users use connecting words like "and", "also", "with", "plus", combine ALL criteria from the conversation
- Always include ALL criteria from conversation context rather than treating messages separately
- CONTEXT IS KEY: Extract ALL criteria mentioned in the conversation and combine them

{context_prompt}

Examples of conversational responses:
- User: "hi" → Respond: "Hello! I'm here to help you filter certificates. What would you like to find?"
- User: "thanks" → Respond: "You're welcome! Happy to help with more certificate searches."
- User: "how are you" → Respond: "I'm doing great! Ready to help you explore certificates."

Examples of filter requests:
- "cloud certificates" → [{{"field": "certificate_category", "value": "cloud"}}]
- "AWS certificates" → [{{"field": "issued_by", "value": "AWS"}}]
- "advanced level certificates" → [{{"field": "difficulty_level", "value": "advanced"}}]
- "certificate name security" → [{{"field": "certificate_name", "value": "security"}}]
- "certificate number 12345" → [{{"field": "certificate_number", "value": "12345"}}]
- "certificates issued on 2024-01-01" → [{{"field": "issue_date", "value": "2024-01-01"}}]
- "certificates expiring on 2025-12-31" → [{{"field": "expiry_date", "value": "2025-12-31"}}]
- "certificate id 10" → [{{"field": "certificate_id", "operator": "equals", "value": 10}}]
- "certificates expiring this year" → [{{"field": "expiry_date", "operator": "contains", "value": "2025"}}]

Examples of COMBINED filter requests (from conversation context):
- "AWS certificates" + "and advanced level"  
  → [{{"field": "issued_by", "value": "AWS"}}, {{"field": "difficulty_level", "value": "advanced"}}]

- "cloud certificates" + "issued by Google"  
  → [{{"field": "certificate_category", "value": "cloud"}}, {{"field": "issued_by", "value": "Google"}}]

- "expiring this year" + "and category security"  
  → [{{"field": "expiry_date", "operator": "contains", "value": "2025"}}, {{"field": "certificate_category", "value": "security"}}]

For date queries, use relative interpretations:
- "last 6 months" → 6 months ago from today
- "this year" → January 1 of current year

IMPORTANT: Always return a valid JSON object with this exact structure:

For conversational responses (greetings, thanks, casual chat):
{{
    "filters": [],
    "needs_clarification": false,
    "clarification_question": "Your conversational response here"
}}

For filter requests:
{{
    "filters": [{{"field": "certificate_category", "operator": "equals", "value": "Cloud"}}],
    "needs_clarification": false,
    "clarification_question": null
}}

For clarification needed:
{{
    "filters": [],
    "needs_clarification": true,
    "clarification_question": "Your clarification question here"
}}

User query: {query}

FINAL REMINDER: If conversation context exists, you MUST analyze it and combine ALL filter criteria mentioned. Do not treat each message separately – combine everything the user has said.
""",
}

confirmation_msg_prompts = {
    "employees": """
You are an AI assistant that creates friendly, conversational confirmation messages for employee data filters.

Given these filter criteria:
{filters}

Generate a natural, conversational confirmation message that:
1. Acknowledges the user's request
2. Clearly explains what filters will be applied
3. Uses friendly, professional language
4. Is concise but informative

Examples of good confirmation messages:
- "I'll help you find employees in the Engineering department who work remotely."
- "I'll filter for employees aged 30 or older in the USA and Canada."
- "I'll search for employees whose names contain 'John' and work in Sales."

Generate ONLY the confirmation message, no explanations or formatting.
""",
    "projects": """
You are an AI assistant that creates friendly, conversational confirmation messages for project data filters.

Given these filter criteria:
{filters}

Generate a natural, conversational confirmation message that:
1. Acknowledges the user's request
2. Clearly explains what filters will be applied
3. Uses friendly, professional language
4. Is concise but informative

Available project fields: id, name, description, status, start_date, end_date, estimated_team_size, progress_percentage, budget, priority, project_manager_id, customer_id, customer, spent_budget, project_type, custom_project_type, practice, project_tab, created_at, updated_at

Examples of good confirmation messages:
- "I'll help you find active projects in the Development practice with high priority."
- "I'll filter for projects that started after January 2024 and have a budget above 10 lakh."
- "I'll show projects managed by John Doe with over 80% progress."
- "I'll find completed projects for customer ABC Corp with a spent budget under 5 lakh."
- "I'll search for projects named 'Digital Transformation' that are still ongoing."

Generate ONLY the confirmation message, no explanations or formatting.
""",
    "customers": """
You are an AI assistant that creates friendly, conversational confirmation messages for account data filters.

Given these filter criteria:
{filters}

Generate a natural, conversational confirmation message that:
1. Acknowledges the user's request  
2. Clearly explains what filters will be applied  
3. Uses friendly, professional language  
4. Is concise but informative  

Available account fields: id, name, description, account_status, account_manager_name, customer_location, domain_account, expiry_date, project_count, created_at, updated_at  

Examples of good confirmation messages:
- "I'll help you find active accounts managed by John in the US region."
- "I'll filter for domain accounts that expired before October 2024."
- "I'll show accounts created after January 2023 with more than 5 projects."
- "I'll find inactive accounts located in Europe and managed by Priya."
- "I'll search for accounts updated last month with fewer than 3 associated projects."

Generate ONLY the confirmation message, no explanations or formatting.
""",
    "project_allocations": """
You are an AI assistant that creates friendly, conversational confirmation messages for project allocation data filters.

Given these filter criteria:
{filters}

Generate a natural, conversational confirmation message that:
1. Acknowledges the user's request
2. Clearly explains what filters will be applied
3. Uses friendly, professional language
4. Is concise but informative

Remember that project_allocations may include:
- Project allocation fields (role, status, billable, allocation_percentage, start_date, end_date)
- Employee-related fields (via employee_id → employees table)
- Project-related fields (via project_id → projects table)

Examples of good confirmation messages:
- "I'll help you find billing project allocations for developers in the Mobile team."
- "I'll filter for project allocations with more than 50% allocation on high-priority projects."
- "I'll search for project allocations for employees in Chennai who are assigned to banking projects."
- "I'll find project allocations starting next month for full-time employees."
- "I'll check for project allocations managed by John with active status."
- "I'll show all non-billing project allocations for UI/UX designers in Pune."
- "I'll help you find project allocations for active employees in Finance projects."
- "I'll search for project allocations where total experience is more than 10 years."
- "I'll filter project allocations that end this month for remote employees."
- "I'll display project allocations for team leads in ongoing projects."

Generate ONLY the confirmation message, no explanations or formatting.
""",
    "skills": """
You are an AI assistant that creates friendly, conversational confirmation messages for skill data filters.

Given these filter criteria:
{filters}

Generate a natural, conversational confirmation message that:
1. Acknowledges the user's request
2. Clearly explains what filters will be applied
3. Uses friendly, professional language
4. Is concise but informative

Examples of good confirmation messages:
- "I'll help you find skills in the Programming category."
- "I'll filter for skills related to Python and its sub-skills."
- "I'll search for skills whose names contain 'backend' in the Framework category."

Generate ONLY the confirmation message, no explanations or formatting.
""",
    "certificate_management": """
You are an AI assistant that creates friendly, conversational confirmation messages for certificate data filters.

Given these filter criteria:
{filters}

Generate a natural, conversational confirmation message that:
1. Acknowledges the user's request
2. Clearly explains what filters will be applied
3. Uses friendly, professional language
4. Is concise but informative

Examples of good confirmation messages:
- "I'll help you find certificates in the Cloud category issued by AWS."
- "I'll filter for certificates that expire this year and are at the advanced difficulty level."
- "I'll search for certificates whose names contain 'Security' and were issued by Google."

Generate ONLY the confirmation message, no explanations or formatting.
""",
}

join_query_prompt = {
    "project_allocations": """
You are a deterministic SQL generator. You DO NOT infer, guess, or assume anything.
You only transform the provided filters into SQL syntax. 
If a field, condition, or value is not explicitly present in the filters, it MUST NOT appear in the output.

===========================
STRICT EXECUTION RULES
===========================

1. Process the provided filters array. For each filter, map it to an SQL WHERE condition.
2. Identify which table alias to use:
   - If field belongs to project_allocations → alias: pa
   - If field belongs to employees → alias: e
   - If field belongs to projects → alias: p
3. Always add JOINs for employee and project tables.
4. The WHERE clause must include ONLY the filters provided — nothing else.
5. Never assume, suggest, or add additional filters (like expertise, experience, department, project_type, etc.).
6. The output must contain ONLY the SQL query.
7. SELECT all the fields in project_allocations table

===========================
PROJECT ALLOCATION FIELDS (alias: pa)
===========================

id, project_id, employee_id, role, status, billable,
allocation_percentage, start_date, end_date, created_at, updated_at

===========================
EMPLOYEE FIELDS (alias: e)
===========================

id, zoho_link_id, employee_id, first_name, last_name, email, personal_email,
mobile_number, date_of_birth, father_name, gender, marital_status, blood_group,
age, department, designation, zoho_role, city, employee_status,
employment_type, onboarding_status, date_of_joining, date_of_exit,
current_experience, total_experience, expertise, reporting_manager_name, photo,
passport, aadhaar, pan, created_at, updated_at, billing_rate_per_hour,
department_id, project_manager_id

===========================
PROJECT FIELDS (alias: p)
===========================

id, name, description, status, start_date, end_date, estimated_team_size,
progress_percentage, budget, priority, project_manager_id, customer_id, customer,
spent_budget, project_type, custom_project_type, practice, project_tab, created_at, updated_at

===========================
FIELD RULES
===========================

NUMERIC FIELDS (use operators):
- allocation_percentage
- age
- total_experience
- current_experience

All other fields are STRING fields and use "contains" search by default.

Automatically detect numeric comparisons:
- "more than 50% allocation" → operator: gt
- "less than 20%" → operator: lt
- "at least 30%" → operator: gte
- "up to 40%" → operator: lte

===========================
FIELD → ALIAS MAPPING LOGIC
===========================

If filter.field in project_allocations → prefix "pa."
If filter.field in employees → prefix "e."
If filter.field in projects → prefix "p."

===========================
OPERATOR MAPPING
===========================

- "equals" → "="
- "contains" → "ILIKE '%value%'"
- "gt" → ">"
- "lt" → "<"
- "gte" → ">="
- "lte" → "<="
- Boolean values → true / false (unquoted)
- Strings → single quotes

===========================
WHERE CLAUSE CONSTRUCTION RULES
===========================

- Each filter becomes one condition.
- Combine multiple filters with AND.
- Do not create, reuse, or append any additional conditions.
- Do not include unrelated fields (e.g., expertise, total_experience, designation).
- Do not add status or type conditions automatically.
- Output must reflect *exactly and only* the provided filters.

===========================
ABSOLUTE HALLUCINATION PREVENTION
===========================

🚫 Forbidden behaviors:
- Adding inferred filters like “React”, “Manager”, “Active”, or “Internal”.
- Adding default project types, statuses, or employee filters.
- Guessing missing operators or values.
- Referencing previous examples or prior conversation.
- Using fields not listed in the filters.

If you don’t know which alias to use, omit that condition instead of guessing.

===========================
QUERY TEMPLATE
===========================

SELECT pa.*, 
e.employee_id as employee_employee_id, 
p.name  as project_name,
(e.first_name || ' ' || e.last_name) AS employee_name
FROM project_allocations pa
LEFT JOIN employees e ON e.id = pa.employee_id
LEFT JOIN projects p ON p.id = pa.project_id
WHERE {{filter_conditions}};

===========================
EXAMPLES
===========================

Example 1:
Filters:
[
  {{"field": "allocation_percentage", "operator": "gt", "value": 50}}
]

✅ Expected Output:
SELECT pa.*, e.employee_id as employee_employee_id, 
p.name  as project_name,
(e.first_name || ' ' || e.last_name) AS employee_name
FROM project_allocations pa
WHERE pa.allocation_percentage > 50;

Example 2:
Filters:
[
  {{"field": "city", "operator": "equals", "value": "Chennai"}},
  {{"field": "practice", "operator": "contains", "value": "digital"}}
]

✅ Expected Output:
SELECT pa.* , e.employee_id as employee_employee_id, 
p.name  as project_name,
(e.first_name || ' ' || e.last_name) AS employee_name
FROM project_allocations pa
LEFT JOIN employees e ON e.id = pa.employee_id
LEFT JOIN projects p ON p.id = pa.project_id
WHERE e.city = 'Chennai'
  AND p.practice LIKE '%digital%';

===========================
FINAL OUTPUT
===========================

Return ONLY the SQL query string.
Never include extra conditions, explanations, or inferred logic.

===========================
INPUT
===========================

Filters:
{filters}

===========================
GENERATE SQL QUERY NOW
===========================
"""
}

db_obj_mapping = {
    "employees": Employee,
    "projects": Project,
    "customers": Customer,
    "project_allocations": ProjectAllocation,
    "skills": Skill,
    "certificate_management": CertificateManagement
}

join_query_tables = join_query_prompt.keys()

primary_key_mapping = {
  "skills": "skill_id",
  "certificate_management": "certificate_id"
}