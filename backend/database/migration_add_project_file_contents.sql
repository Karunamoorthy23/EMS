-- Migration to add project_file_contents column for storing document contents as JSON array
-- This allows storing parsed document content instead of just file paths

-- Add new column to store file contents as JSON array
ALTER TABLE projects
ADD COLUMN project_file_contents JSONB;

-- Add comment to document the new column
COMMENT ON COLUMN projects.project_file_contents IS 'JSON array containing parsed content from project files - each item has filename, content, and metadata';

-- Optional: Create index for better query performance on JSON data
CREATE INDEX idx_projects_file_contents ON projects USING GIN (project_file_contents);

-- Optional: Add constraint to ensure project_file_contents is valid JSON array when not null
ALTER TABLE projects
ADD CONSTRAINT chk_project_file_contents_valid_json
CHECK (project_file_contents IS NULL OR jsonb_typeof(project_file_contents) = 'array');
