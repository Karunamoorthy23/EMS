-- Add user_role column to employees table
-- This script adds a direct role assignment column to simplify role management

-- Add user_role column to employees table
ALTER TABLE employees 
ADD COLUMN user_role INTEGER REFERENCES roles(id) ON DELETE SET NULL;

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_employees_user_role ON employees(user_role);

-- Update existing employees with default role (Employee role)
-- First, get the Employee role ID and assign it to all existing employees
UPDATE employees 
SET user_role = (
    SELECT id FROM roles WHERE role_name = 'Employee' LIMIT 1
)
WHERE user_role IS NULL;

-- Optional: You can also set specific employees to different roles
-- Example: Set admin users to Admin role
-- UPDATE employees 
-- SET user_role = (SELECT id FROM roles WHERE role_name = 'Admin' LIMIT 1)
-- WHERE email IN ('admin@squareshift.co', 'manager@squareshift.co');

-- Add comment to document the column purpose
COMMENT ON COLUMN employees.user_role IS 'Direct role assignment for simplified role management';
