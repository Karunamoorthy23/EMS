-- =====================================================
-- Certificate Status Management - Database Migration
-- Version: 1.0
-- Date: October 2024
-- Database: PostgreSQL
-- =====================================================

-- Migration: Add certificate status fields to employee_certificates table
-- This migration adds status tracking, start date, and expiry date fields
-- to support the new certificate status management functionality.

-- =====================================================
-- STEP 1: Check if columns already exist
-- =====================================================

-- Check current table structure
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'employee_certificates'
ORDER BY ordinal_position;

-- =====================================================
-- STEP 2: Add new columns (if they don't exist)
-- =====================================================

-- Add status column with default value
-- This tracks the certificate completion status: Not Started, In-Progress, Completed
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'employee_certificates' 
        AND column_name = 'status'
    ) THEN
        ALTER TABLE employee_certificates 
        ADD COLUMN status VARCHAR(50) NOT NULL DEFAULT 'Not Started';
        
        RAISE NOTICE 'Added status column to employee_certificates table';
    ELSE
        RAISE NOTICE 'status column already exists in employee_certificates table';
    END IF;
END $$;

-- Add start_date column
-- This tracks when the employee started working on the certificate
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'employee_certificates' 
        AND column_name = 'start_date'
    ) THEN
        ALTER TABLE employee_certificates 
        ADD COLUMN start_date DATE NULL;
        
        RAISE NOTICE 'Added start_date column to employee_certificates table';
    ELSE
        RAISE NOTICE 'start_date column already exists in employee_certificates table';
    END IF;
END $$;

-- Add expiry_date column
-- This tracks when the certificate expires (if applicable)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'employee_certificates' 
        AND column_name = 'expiry_date'
    ) THEN
        ALTER TABLE employee_certificates 
        ADD COLUMN expiry_date DATE NULL;
        
        RAISE NOTICE 'Added expiry_date column to employee_certificates table';
    ELSE
        RAISE NOTICE 'expiry_date column already exists in employee_certificates table';
    END IF;
END $$;

-- =====================================================
-- STEP 3: Verify the changes
-- =====================================================

-- Verify all new columns exist
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'employee_certificates'
AND column_name IN ('status', 'start_date', 'expiry_date')
ORDER BY column_name;

-- Check table structure after migration
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'employee_certificates'
ORDER BY ordinal_position;

-- =====================================================
-- STEP 4: Update existing records (if needed)
-- =====================================================

-- All existing records will automatically have 'Not Started' status
-- due to the DEFAULT value. No additional updates needed.

-- Optional: Update existing records to 'Completed' if they were previously assigned
-- (Uncomment the following lines if you want to mark existing assignments as completed)
/*
UPDATE employee_certificates 
SET status = 'Completed' 
WHERE status = 'Not Started' 
AND created_at < NOW() - INTERVAL '1 day';
*/

-- =====================================================
-- STEP 5: Create indexes for better performance (optional)
-- =====================================================

-- Index on status for faster filtering
CREATE INDEX IF NOT EXISTS idx_employee_certificates_status 
ON employee_certificates(status);

-- Index on expiry_date for expiry-based queries
CREATE INDEX IF NOT EXISTS idx_employee_certificates_expiry_date 
ON employee_certificates(expiry_date);

-- Composite index for common queries
CREATE INDEX IF NOT EXISTS idx_employee_certificates_emp_status 
ON employee_certificates(emp_id, status);

-- =====================================================
-- ROLLBACK SCRIPT (if needed)
-- =====================================================

-- To rollback this migration, run the following commands:
/*
-- Remove indexes first
DROP INDEX IF EXISTS idx_employee_certificates_emp_status;
DROP INDEX IF EXISTS idx_employee_certificates_expiry_date;
DROP INDEX IF EXISTS idx_employee_certificates_status;

-- Remove columns in reverse order
ALTER TABLE employee_certificates DROP COLUMN IF EXISTS expiry_date;
ALTER TABLE employee_certificates DROP COLUMN IF EXISTS start_date;
ALTER TABLE employee_certificates DROP COLUMN IF EXISTS status;
*/

-- =====================================================
-- VERIFICATION QUERIES
-- =====================================================

-- Test query to verify the new functionality
SELECT 
    ec.id,
    ec.emp_id,
    ec.certificate_id,
    ec.status,
    ec.start_date,
    ec.expiry_date,
    e.first_name,
    e.last_name,
    cm.certificate_name
FROM employee_certificates ec
JOIN employees e ON ec.emp_id = e.id
JOIN certificate_management cm ON ec.certificate_id = cm.certificate_id
ORDER BY ec.created_at DESC
LIMIT 10;

-- Count certificates by status
SELECT 
    status,
    COUNT(*) as count
FROM employee_certificates
GROUP BY status
ORDER BY status;

-- Count certificates with and without expiry dates
SELECT 
    CASE 
        WHEN expiry_date IS NULL THEN 'No Expiry Date'
        ELSE 'Has Expiry Date'
    END as expiry_status,
    COUNT(*) as count
FROM employee_certificates
WHERE status = 'Completed'
GROUP BY (expiry_date IS NULL);

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

-- The migration is now complete!
-- The employee_certificates table now supports:
-- 1. Status tracking (Not Started, In-Progress, Completed)
-- 2. Start date tracking
-- 3. Expiry date tracking
-- 4. Proper indexing for performance

-- Next steps:
-- 1. Restart the backend application
-- 2. Test the new certificate status functionality
-- 3. Verify the frontend displays correctly
-- 4. Run the test script to ensure everything works
