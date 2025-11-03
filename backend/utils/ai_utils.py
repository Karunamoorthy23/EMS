from database.models import Customer, Employee, Project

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
      'account_manager_name',
      'account_status',
      'created_at',
      'customer_location',
      'description',
      'domain_account',
      'expiry_date',
      'id',
      'name',
      'project_count',
      'updated_at'
    ]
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
      'account_manager_name',
      'account_status',
      'created_at',
      'customer_location',
      'description',
      'domain_account',
      'expiry_date',
      'id',
      'name',
      'project_count',
      'updated_at'
    ]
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
"""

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
"""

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
"""
}

db_obj_mapping = {"employees": Employee, "projects" : Project, "customers" : Customer}
