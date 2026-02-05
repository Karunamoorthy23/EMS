-- Remove assigned_at column from kra_assignments table
-- This column is redundant with created_at

-- Drop the assigned_at column
ALTER TABLE kra_assignments DROP COLUMN IF EXISTS assigned_at;

-- Verify the change
-- The table should now have: id, employee_id, kra_id, assigned_by, created_at, updated_at































