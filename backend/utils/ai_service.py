import google.generativeai as genai
from typing import Dict, List, Any, Optional
import json
import re
import os
from datetime import datetime, timedelta

class GeminiService:
    def __init__(self):
        # Get API key from environment
        api_key = os.getenv('GEMINI_API_KEY')
        MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
        if not api_key:
            raise ValueError("GEMINI_API_KEY environment variable is required")
        
        genai.configure(api_key=api_key)
        self.model = genai.GenerativeModel(MODEL_NAME)
        
        # Define the filter schema for Gemini
        self.filter_schema = {
            "type": "object",
            "properties": {
                "filters": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "field": {
                                "type": "string",
                                "enum": ["id", "zoho_link_id", "employee_id", "first_name", "last_name", "email", "personal_email", "mobile_number", "date_of_birth", "father_name", "gender", "marital_status", "blood_group", "age", "department", "designation", "zoho_role", "work_location_state", "employee_status", "employment_type", "onboarding_status", "date_of_joining", "date_of_exit", "current_experience", "total_experience", "expertise", "reporting_manager_name", "photo", "passport", "aadhaar", "pan", "created_at", "updated_at", "billing_rate_per_hour", "department_id", "project_manager_id"]
                            },
                             "operator": {
                                "type": "string",
                                "enum": ["contains", "equals", "gt", "gte", "lt", "lte"]
                            },
                            "value": {
                                "type": ["string", "number", "array"]
                            }
                        },
                         "required": ["field", "operator", "value"]
                    }
                },
                "needs_clarification": {
                    "type": "boolean"
                },
                "clarification_question": {
                    "type": "string"
                }
            },
            "required": ["filters", "needs_clarification"]
        }

    def process_query(self, user_query: str, context: Optional[str] = None) -> Dict[str, Any]:
        """Process natural language query and extract filter criteria"""
        
        # Build context-aware prompt
        context_section = ""
        if context:
            context_section = f"""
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
"""

        system_prompt = f"""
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
  * "exactly 15 years" / "15 years exactly" / "equal to 15 years" → use operator "equals" with numeric field and value 15
  * "more than 10 years" → use operator "gt" with numeric field
  * "less than 5 years" → use operator "lt" with numeric field
  * "at least 10 years" → use operator "gte" with numeric field
  * "10 and more years" / "10 or more" → use operator "gte" with numeric field
  * "at most 5 years" → use operator "lte" with numeric field
  * CRITICAL: When user says "exactly X" or just provides a number without comparison words (like "15"), interpret as exact match using "equals" operator
- For STRING fields: DO NOT use operator (system defaults to contains search)
- CRITICAL: When user uses connecting words like "and", "also", "with", "plus", combine ALL mentioned criteria into one filter request
- Always include ALL filter criteria from the conversation context, not just the current message
- CONTEXT IS KEY: Analyze the entire conversation context to build comprehensive filters
- If conversation context exists, extract ALL filter criteria mentioned and combine them

{context_section}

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
- "employees with exactly 15 years experience" → [{{"field": "total_experience", "operator": "equals", "value": 15}}]
- "employees with 15 years experience" (when user says "exactly 15" in conversation) → [{{"field": "total_experience", "operator": "equals", "value": 15}}]
- "employees with 10 years experience" (ambiguous, default to >= 10) → [{{"field": "total_experience", "operator": "gte", "value": 10}}]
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

User query: {user_query}

FINAL REMINDER: If conversation context exists, you MUST analyze it and combine ALL filter criteria mentioned in the conversation. Do not treat each message separately - build a comprehensive filter that includes everything the user has mentioned.
"""

        try:
            response = self.model.generate_content(system_prompt)
            response_text = response.text.strip()
            
            # Extract JSON from response
            json_match = re.search(r'\{.*\}', response_text, re.DOTALL)
            if json_match:
                json_str = json_match.group()
                result = json.loads(json_str)
                
                # Validate the result
                if "filters" in result and "needs_clarification" in result:
                    return result
                else:
                    return {
                        "filters": [],
                        "needs_clarification": True,
                        "clarification_question": "I couldn't understand your request. Could you please rephrase it?"
                    }
            else:
                # If no JSON found, treat as conversational response
                return {
                    "filters": [],
                    "needs_clarification": False,
                    "clarification_question": response_text
                }
                
        except Exception as e:
            print(f"Error processing query: {e}")
            return {
                "filters": [],
                "needs_clarification": True,
                "clarification_question": "I encountered an error processing your request. Please try again."
            }

    def generate_confirmation_message(self, filters: List[Dict[str, Any]]) -> str:
        """Generate a human-readable confirmation message for the filters using Gemini"""
        if not filters:
            return "No filters applied."
        
        # Prepare filter data for Gemini
        filters_json = json.dumps(filters, indent=2)
        
        system_prompt = f"""
You are an AI assistant that creates friendly, conversational confirmation messages for employee data filters.

Given these filter criteria:
{filters_json}

Generate a natural, conversational confirmation message that:
1. Acknowledges the user's request
2. Clearly explains what filters will be applied
3. Uses friendly, professional language
4. Is concise but informative

Examples of good confirmation messages:
- "I'll help you find employees in the Engineering department who work remotely."
- "I'll filter for employees aged 30 or older in the USA and Canada."
- "I'll search for employees whose names contain 'John' and work in Sales."
- "I'll find employees with exactly 15 years of total experience."
- CRITICAL: When filter uses "equals" operator, use the word "exactly" in the confirmation message (e.g., "exactly 15 years" not "15 years or less").
- When filter uses "gte" operator, use "at least" or "X or more" in the confirmation.
- When filter uses "lte" operator, use "at most" or "X or less" in the confirmation.

Generate ONLY the confirmation message, no explanations or formatting.
"""

        try:
            response = self.model.generate_content(system_prompt)
            confirmation = response.text.strip()
            
            # Clean up the response
            confirmation = confirmation.replace('"', '').strip()
            
            return confirmation
            
        except Exception as e:
            print(f"Error generating confirmation message with Gemini: {e}")
            # Fallback to simple construction
            return self._generate_simple_confirmation(filters)
    
    def _generate_simple_confirmation(self, filters: List[Dict[str, Any]]) -> str:
        """Simple fallback confirmation message generation"""
        if not filters:
            return "No filters applied."
        
        filter_descriptions = []
        for filter_item in filters:
            field = filter_item["field"]
            operator = filter_item["operator"]
            value = filter_item["value"]
            
            if operator == "in":
                filter_descriptions.append(f"{field} in {', '.join(value)}")
            elif operator == "gte":
                filter_descriptions.append(f"{field} >= {value}")
            elif operator == "lte":
                filter_descriptions.append(f"{field} <= {value}")
            elif operator == "contains":
                filter_descriptions.append(f"{field} contains '{value}'")
            elif operator == "startswith":
                filter_descriptions.append(f"{field} starts with '{value}'")
            elif operator == "equals":
                filter_descriptions.append(f"{field} = {value}")
        
        return "I will filter for employees where: " + " AND ".join(filter_descriptions)

    def generate_filter_summary(self, filters: List[Dict[str, Any]]) -> str:
        """Generate a concise summary for the AI Filter Indicator using Gemini"""
        if not filters:
            return "No filters"
        
        # Prepare filter data for Gemini
        filters_json = json.dumps(filters, indent=2)
        
        system_prompt = f"""
You are an AI assistant that creates concise, technical filter summaries for display in UI indicators.

Given these filter criteria:
{filters_json}

Generate a short, technical summary that:
1. Uses pipe (|) separators between multiple filters
2. Uses standard technical notation (IN, >=, <=, ~, =)
3. Is concise and suitable for UI display
4. Uses title case for field names
5. Keeps it under 100 characters if possible

Examples of good filter summaries:
- "Department = Engineering | Employment Type = Remote"
- "Total Experience >= 5 | Location IN India, USA"
- "First Name ~ 'John' | Department = Sales"

Generate ONLY the filter summary, no explanations or formatting.
"""

        try:
            response = self.model.generate_content(system_prompt)
            summary = response.text.strip()
            
            # Clean up the response
            summary = summary.replace('"', '').strip()
            
            return summary
            
        except Exception as e:
            print(f"Error generating filter summary with Gemini: {e}")
            # Fallback to simple construction
            return self._generate_simple_summary(filters)
    
    def _generate_simple_summary(self, filters: List[Dict[str, Any]]) -> str:
        """Simple fallback filter summary generation"""
        if not filters:
            return "No filters"
        
        summaries = []
        for filter_item in filters:
            field = filter_item["field"]
            operator = filter_item["operator"]
            value = filter_item["value"]
            
            if operator == "in":
                summaries.append(f"{field.title()} IN {', '.join(value)}")
            elif operator == "gte":
                summaries.append(f"{field.title()} >= {value}")
            elif operator == "lte":
                summaries.append(f"{field.title()} <= {value}")
            elif operator == "contains":
                summaries.append(f"{field.title()} ~ '{value}'")
            elif operator == "startswith":
                summaries.append(f"{field.title()} starts with '{value}'")
            elif operator == "equals":
                summaries.append(f"{field.title()} = {value}")
        
        return " | ".join(summaries)
    
    def generate_sql_from_filters(self, filters: List[Dict[str, Any]]) -> str:
        """Generate SQL WHERE clause from filters using LLM - NO backend mapping logic"""
        import json
        
        if not filters or len(filters) == 0:
            return "1=1"
        
        filters_json = json.dumps(filters)
        system_prompt = f"""Convert this filter JSON to SQL WHERE clause (without WHERE keyword):
{filters_json}

Rules:
- Use column names: work_location_state, city, department, designation, employee_status, email, first_name, last_name, total_experience, current_experience, age
- 'equals' operator means = (exact match)
- 'gt' operator means >, 'gte' means >=, 'lt' means <, 'lte' means <=
- For numeric fields with 'equals', use = (e.g., total_experience = 15)
- Use ILIKE for string matching
- Combine conditions with AND
- Return ONLY the conditions, no WHERE keyword

SQL WHERE clause:"""

        response = self.model.generate_content(system_prompt)
        sql = response.text.strip().replace('```sql', '').replace('```', '').strip()
        
        if sql.upper().startswith('WHERE'):
            sql = sql[5:].strip()
        
        return sql if sql else "1=1"
