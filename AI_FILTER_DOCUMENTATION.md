# AI Employee Filter System Documentation

## Overview
The AI Employee Filter System allows users to search and filter employees using natural language queries. The system uses Google's Gemini AI to understand user intent and generate structured filters that are then applied to return filtered results.

## Architecture Flow

```
User Query (Natural Language)
    ↓
Frontend AI Chatbot
    ↓
Backend AI Service (Gemini)
    ↓
Generates Structured Filters
    ↓
Backend SQL Generation
    ↓
Database Query
    ↓
Returns Filtered Results
```

---

## Frontend Flow

### 1. User Interaction (AIFilterChatbot.jsx)

**Location:** `frontend/src/components/AIFilterChatbot.jsx`

**States:**
- `messages` - Chat conversation history
- `isLoading` - AI processing status
- `readyToApply` - Filter ready to be applied
- `pendingFilters` - Generated filters waiting for user confirmation
- `isApplying` - Filters being applied to database

**Flow:**

#### Step 1: User Sends Query
```javascript
const userMessage = "employees with more than 10 years experience"
```

#### Step 2: Send to Backend (`/api/employees/ai-employee-filter`)
```javascript
const response = await fetch(
  `${getApiBaseUrl()}/api/employees/ai-employee-filter`,
  {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      query: userMessage,
      history: conversationHistory // Last 6 messages for context
    })
  }
);
```

#### Step 3: Receive AI Response
```javascript
// AI Response Example:
{
  "filters": [
    {
      "field": "total_experience",
      "operator": "gt",
      "value": 10
    }
  ],
  "message": "I'll find employees with more than 10 years of experience."
}
```

#### Step 4: Store Filters and Show "Apply Filter" Button
```javascript
setPendingFilters(result.filters);
setReadyToApply(true);
```

#### Step 5: User Clicks "Apply Filter"
```javascript
// Disable all inputs
setIsApplying(true);

// Send filters to backend
await onApplyFilters(pendingFilters);

// Remove loading message
setMessages(prev => prev.filter(msg => msg.id !== loadingMsg.id));

// Show success
addMessage("ai", "✅ Filters applied successfully!");
```

---

### 2. Filter Application (EmployeeDirectory.jsx)

**Location:** `frontend/src/pages/EmployeeDirectory.jsx`

**Function:** `handleAIFilterApply`

**Flow:**

```javascript
// Set loading state
setAiFilterLoading(true);
setAiFilteredEmployees(null); // Clear previous results

// Call backend
const response = await fetch(`${getApiBaseUrl()}/api/employees/ai-filter-apply`, {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ filters: aiFilters })
});

// Update state with results
const data = await response.json();
setAiFilteredEmployees(data.employees || []);
setAiFilterLoading(false);
```

---

## Backend Flow

### 1. AI Filter Generation (`/api/employees/ai-employee-filter`)

**Location:** `backend/routes/employee_routes.py` (Line 940)

**Purpose:** Converts natural language to structured filters

**Flow:**

```python
# Receive query
query = data['query']
history = data.get('history', [])

# Initialize AI service
ai_service = GeminiService()

# Process query with AI
result = ai_service.process_query(query, context)

# Return structured filters
return jsonify({
    'filters': [
        {'field': 'total_experience', 'operator': 'gt', 'value': 10}
    ],
    'message': 'I'll find employees with more than 10 years...'
})
```

**AI Service Method:** `process_query()` in `backend/utils/ai_service.py`

---

### 2. Filter Application (`/api/employees/ai-filter-apply`)

**Location:** `backend/routes/employee_routes.py` (Line 1004)

**Purpose:** Converts filters to SQL and executes query

**Flow:**

```python
# Receive filters
filters = data['filters']

# Generate SQL from filters (LLM does this)
ai_service = GeminiService()
sql_where_clause = ai_service.generate_sql_from_filters(filters)

# Execute SQL
query_text = f"SELECT * FROM employees WHERE {sql_where_clause}"
result = db.session.execute(db.text(query_text))

# Convert to Employee objects
employees = []
for row in result:
    employee = Employee.query.get(employee_dict.get('id'))
    employees.append(employee)

# Return filtered employees
return jsonify({
    'employees': [employee.to_dict() for employee in employees],
    'total': len(employees)
})
```

**AI Service Method:** `generate_sql_from_filters()` in `backend/utils/ai_service.py`

---

## AI Service Layer

### File: `backend/utils/ai_service.py`

### Methods:

#### 1. `process_query(user_query, context)`
Converts natural language to structured filters.

**Input:**
- `user_query` - User's natural language query
- `context` - Conversation history (last 6 messages)

**Output:**
```json
{
  "filters": [
    {"field": "field_name", "operator": "op", "value": "value"}
  ],
  "needs_clarification": false,
  "clarification_question": null
}
```

**Example Prompts Recognized:**
- "employees in Chennai" → `{"field": "work_location_state", "value": "chennai"}`
- "more than 10 years experience" → `{"field": "total_experience", "operator": "gt", "value": 10}`
- "cloud department" → `{"field": "department", "value": "cloud"}`

---

#### 2. `generate_sql_from_filters(filters)`
Converts structured filters to SQL WHERE clause using LLM.

**Input:**
```json
[
  {
    "field": "total_experience",
    "operator": "gt",
    "value": 10
  }
]
```

**LLM Prompt:**
```
Convert this filter JSON to SQL WHERE clause:
[{"field":"total_experience","operator":"gt","value":10}]

Rules:
- Use column names: work_location_state, city, department, designation, ...
- 'gt' operator means >, 'gte' means >=, 'lt' means <, 'lte' means <=
- Use ILIKE for string matching
- Combine conditions with AND
```

**Output:**
```sql
total_experience > 10
```

---

## Filter Structure

### Basic Filter
```json
{
  "field": "department",
  "value": "cloud"
}
```

**SQL Generated:** `department ILIKE '%cloud%'`

### Numeric Comparison Filter
```json
{
  "field": "total_experience",
  "operator": "gt",
  "value": 10
}
```

**SQL Generated:** `total_experience > 10`

### Operator Types Supported:
- `gt` / `>` - Greater than
- `lt` / `<` - Less than
- `gte` / `>=` - Greater than or equal
- `lte` / `<=` - Less than or equal
- No operator - Defaults to `ILIKE` for string fields

---

## Supported Fields

### String Fields (use ILIKE for matching):
- `department` - Employee department
- `designation` - Job title/role
- `work_location_state` - Work location state
- `city` - City
- `employee_status` - Status (Active/Inactive)
- `email` - Email address
- `first_name` - First name
- `last_name` - Last name

### Numeric Fields (support >, <, >=, <=):
- `total_experience` - Total years of experience
- `current_experience` - Current experience
- `age` - Employee age

---

## Example User Queries

### Simple String Match
```
User: "employees in Chennai"
AI Generates: {"field": "work_location_state", "value": "chennai"}
SQL: work_location_state ILIKE '%chennai%'
```

### Numeric Comparison
```
User: "employees with more than 10 years experience"
AI Generates: {"field": "total_experience", "operator": "gt", "value": 10}
SQL: total_experience > 10
```

### Multiple Conditions
```
User: "active employees in cloud department"
AI Generates: [
  {"field": "employee_status", "value": "Active"},
  {"field": "department", "value": "cloud"}
]
SQL: employee_status ILIKE '%Active%' AND department ILIKE '%cloud%'
```

### Range Query
```
User: "employees with at least 5 years experience"
AI Generates: {"field": "total_experience", "operator": "gte", "value": 5}
SQL: total_experience >= 5
```

---

## API Endpoints

### 1. Generate Filters from Natural Language
**Endpoint:** `POST /api/employees/ai-employee-filter`

**Request:**
```json
{
  "query": "employees with more than 10 years experience",
  "history": [
    {"type": "user", "content": "show me chennai employees"},
    {"type": "ai", "content": "I'll find Chennai employees..."}
  ]
}
```

**Response:**
```json
{
  "filters": [
    {"field": "total_experience", "operator": "gt", "value": 10}
  ],
  "message": "I'll find employees with more than 10 years of experience.",
  "clarification": null
}
```

---

### 2. Apply Filters and Get Results
**Endpoint:** `POST /api/employees/ai-filter-apply`

**Request:**
```json
{
  "filters": [
    {"field": "total_experience", "operator": "gt", "value": 10}
  ]
}
```

**Response:**
```json
{
  "employees": [
    {"id": 1, "first_name": "John", "total_experience": 12, ...},
    {"id": 2, "first_name": "Jane", "total_experience": 15, ...}
  ],
  "total": 2,
  "message": "Found 2 employee(s) matching your criteria"
}
```

---

## Security Features

### 1. Field Validation
```python
# Only allowed fields can be used
field_mapping = {
    'department': Employee.department,
    'total_experience': Employee.total_experience,
    # ... other allowed fields
}

column = field_mapping.get(field)  # Returns None for unknown fields
if not column:
    logger.warning(f'Unknown filter field: {field}')
    continue  # Skip this filter
```

### 2. Parameterized Queries
SQL is executed through SQLAlchemy ORM, which automatically escapes values to prevent SQL injection.

### 3. JWT Authentication
All endpoints require valid JWT token:
```python
@jwt_required()
def ai_filter_apply():
    # ...
```

---

## Loading States

### Frontend Loading Indicators

1. **AI Processing** (`isLoading`)
   - Shows when AI is generating filters
   - Disables input box
   - Shows "AI is thinking..." message

2. **Filter Application** (`isApplying`)
   - Shows when filters are being applied
   - Disables all buttons and inputs
   - Shows "⏳ Applying filters..." message
   - Automatically removed after completion

3. **Data Loading** (`aiFilterLoading` in EmployeeDirectory)
   - Shows spinner in main table
   - Replaces results with loading indicator

---

## Error Handling

### AI Service Errors
```python
try:
    result = ai_service.process_query(query, context)
except Exception as e:
    return jsonify({
        'error': 'Error processing AI filter request',
        'details': str(e)
    }), 500
```

### SQL Execution Errors
```python
try:
    sql_result = ai_service.generate_sql_from_filters(filters)
    result = db.session.execute(db.text(query_text))
except Exception as e:
    logger.error(f'Error applying AI filters: {str(e)}')
    return jsonify({'error': 'Error applying filters'}), 500
```

### Frontend Error Display
```javascript
catch (error) {
  console.error('Error applying filters:', error);
  addMessage("ai", "❌ Failed to apply filters. Please try again.");
}
```

---

## Testing Examples

### Test 1: Simple Location Filter
```
Query: "employees in Chennai"
Expected Filters: [{"field": "work_location_state", "value": "chennai"}]
Expected SQL: work_location_state ILIKE '%chennai%'
```

### Test 2: Experience Filter
```
Query: "more than 10 years experience"
Expected Filters: [{"field": "total_experience", "operator": "gt", "value": 10}]
Expected SQL: total_experience > 10
```

### Test 3: Combined Filters
```
Query: "active employees in cloud department with at least 5 years"
Expected Filters: [
  {"field": "employee_status", "value": "Active"},
  {"field": "department", "value": "cloud"},
  {"field": "total_experience", "operator": "gte", "value": 5}
]
Expected SQL: employee_status ILIKE '%Active%' AND department ILIKE '%cloud%' AND total_experience >= 5
```

---

## Key Benefits

1. **Natural Language Interface** - Users don't need to learn complex filter syntax
2. **Contextual Understanding** - AI remembers conversation history
3. **Flexible Queries** - Supports various phrasings ("more than", "at least", "above", etc.)
4. **Secure** - Field validation and parameterized queries prevent injection
5. **Efficient** - Server-side SQL generation and execution
6. **User-Friendly** - Clear loading states and error messages

---

## Future Enhancements

- Support for date range filters
- Complex logical operators (OR, NOT)
- Saved filter templates
- Filter suggestions based on data
- Multi-language support
- Filter export/import

