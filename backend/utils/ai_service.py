import google.generativeai as genai
from typing import Dict, List, Any
import json
import re
import os

class GeminiService:
    def __init__(self, column_names, filterable_column_names):
        # Get API key from environment
        api_key = os.getenv('GEMINI_API_KEY')
        MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
        if not api_key:
            raise ValueError("GEMINI_API_KEY environment variable is required")
        
        genai.configure(api_key=api_key)
        self.model = genai.GenerativeModel(MODEL_NAME)
        self.column_names = column_names
        self.filterable_column_names = filterable_column_names
        
        # Define the filter schema for Gemini
        # self.filter_schema = {
        #     "type": "object",
        #     "properties": {
        #         "filters": {
        #             "type": "array",
        #             "items": {
        #                 "type": "object",
        #                 "properties": {
        #                     "field": {
        #                         "type": "string",
        #                         "enum": column_names
        #                     },
        #                      "operator": {
        #                         "type": "string",
        #                         "enum": ["contains"]
        #                     },
        #                     "value": {
        #                         "type": ["string", "number", "array"]
        #                     }
        #                 },
        #                  "required": ["field", "operator", "value"]
        #             }
        #         },
        #         "needs_clarification": {
        #             "type": "boolean"
        #         },
        #         "clarification_question": {
        #             "type": "string"
        #         }
        #     },
        #     "required": ["filters", "needs_clarification"]
        # }

    def process_query(self, system_prompt: str) -> Dict[str, Any]:
        """Process natural language query and extract filter criteria"""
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

    def generate_confirmation_message(self, system_prompt: str, filters) -> str:
        # Generate a human-readable confirmation message for the filters using Gemini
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
- Use column names: {", ".join(self.filterable_column_names)}
- 'gt' operator means >, 'gte' means >=, 'lt' means <, 'lte' means <=
- For numeric fields with 'equals', use = (e.g., total_experience = 15)
- Use ILIKE for string matching with % in front and back.
- Combine conditions with AND
- Return ONLY the conditions, no WHERE keyword

SQL WHERE clause:"""

        response = self.model.generate_content(system_prompt)
        sql = response.text.strip().replace('```sql', '').replace('```', '').strip()
        
        if sql.upper().startswith('WHERE'):
            sql = sql[5:].strip()
        
        return sql if sql else "1=1"
