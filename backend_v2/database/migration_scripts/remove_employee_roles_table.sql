-- Remove employee_roles table and related references
-- This script safely removes the old junction table after migration to user_role column

-- Step 1: Verify all employees have been migrated to user_role column
-- (This should be done before running this script)
-- SELECT COUNT(*) FROM employees WHERE user_role IS NULL;
-- SELECT COUNT(*) FROM employee_roles;

-- Step 2: Drop the employee_roles table
DROP TABLE IF EXISTS employee_roles;

-- Step 3: Drop related indexes (if they exist)
DROP INDEX IF EXISTS idx_employee_roles_employee_id;
DROP INDEX IF EXISTS idx_employee_roles_role_id;

-- Step 4: Verify the removal
-- SELECT table_name FROM information_schema.tables WHERE table_name = 'employee_roles';
-- Should return no rows if successful
