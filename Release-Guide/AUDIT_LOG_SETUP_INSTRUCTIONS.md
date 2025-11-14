# Audit Log Setup Instructions

## Issue Resolution
The error you're seeing (`Unexpected token '<', "<!doctype "... is not valid JSON`) indicates that the audit logs database table doesn't exist yet. The backend is returning an HTML error page instead of JSON.

## Quick Fix

### Step 1: Create the Database Table

You need to run the database migration to create the `audit_logs` table. Choose one of these methods:

#### Method 1: Using Python Script (Recommended)
```bash
cd backend/database/migrations
python run_audit_migration.py
```

#### Method 2: Using SQL directly
```bash
# Connect to your PostgreSQL database
psql -U your_username -d your_database_name

# Run the migration
\i create_audit_logs_table.sql
```

#### Method 3: Using your database management tool
Copy and paste the contents of `backend/database/migrations/create_audit_logs_table.sql` into your database query tool and execute it.

### Step 2: Restart the Backend Server
After creating the table, restart your Flask backend server.

### Step 3: Test the Audit Log Page
Navigate to `/audit-log` in your application. The page should now load without errors.

## Verification

### Test the API Endpoints
You can test if the audit routes are working by visiting:
- `http://localhost:5000/api/audit-logs/test` (should return JSON)
- `http://localhost:5000/api/audit-logs` (requires authentication)

### Check Database
```sql
-- Verify the table exists
SELECT table_name FROM information_schema.tables WHERE table_name = 'audit_logs';

-- Check table structure
\d audit_logs;

-- See if there are any existing audit logs
SELECT COUNT(*) FROM audit_logs;
```

## Expected Behavior After Setup

1. **Audit Log Page**: Should load with the navigation bar and show "No audit logs found" message
2. **Statistics**: Should show zero counts for all action types
3. **No Errors**: The JSON parsing error should be resolved

## Generate Test Data

To see the audit log in action, perform some operations in your application:
1. Create a new employee
2. Edit an existing employee  
3. Delete an employee
4. Refresh the audit log page to see the recorded actions

## Troubleshooting

### If you still get errors:

1. **Check Backend Logs**: Look for any error messages in your Flask server logs
2. **Verify Database Connection**: Ensure your backend can connect to the database
3. **Check Table Permissions**: Make sure your database user has CREATE and SELECT permissions
4. **Test API Directly**: Use a tool like Postman to test the API endpoints directly

### Common Issues:

- **Permission Denied**: Your database user needs CREATE TABLE permissions
- **Table Already Exists**: The table might already exist, check with `\d audit_logs`
- **Connection Issues**: Verify your database connection settings in the backend

## Next Steps

Once the audit log is working:
1. The system will automatically start logging user actions
2. You can view audit logs in the `/audit-log` page
3. You can export audit logs as CSV
4. The audit log will track all CREATE, EDIT, and DELETE operations

## Support

If you continue to have issues:
1. Check the backend server logs for detailed error messages
2. Verify your database connection and permissions
3. Ensure all required Python packages are installed
4. Check that the Flask server is running on the correct port
