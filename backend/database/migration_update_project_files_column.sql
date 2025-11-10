-- Migration to update project_files column size
-- This fixes the "value too long for type character varying(40)" error

-- Update the project_files column to allow longer file paths
ALTER TABLE projects 
ALTER COLUMN project_files TYPE VARCHAR(500);

-- Add a comment to document the change
COMMENT ON COLUMN projects.project_files IS 'File path for uploaded project files - increased from VARCHAR(40) to VARCHAR(500) to accommodate long filenames';
