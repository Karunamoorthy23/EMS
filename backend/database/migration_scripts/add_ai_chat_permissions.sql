-- Add AI Chat permissions to the database
-- This script adds the necessary AI-specific permissions for AI Chat Interface functionality

-- Insert AI-specific permissions (all with -AI suffix)
INSERT INTO permissions (permission_name, permission_description) VALUES 
('workforce-read-AI', 'Access employee and workforce data via AI Chat interface'),
('projects-read-AI', 'Access project and allocation data via AI Chat interface'),
('skills-read-AI', 'Access skills data via AI Chat interface'),
('kra-read-AI', 'Access KRA data via AI Chat interface')
ON CONFLICT (permission_name) DO NOTHING;

-- Assign all AI Chat permissions to Administrator role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Administrator' 
AND p.permission_name IN ('workforce-read-AI', 'projects-read-AI', 'skills-read-AI', 'kra-read-AI')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Assign workforce and projects AI permissions to Manager role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Manager' 
AND p.permission_name IN ('workforce-read-AI', 'projects-read-AI')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Note: Regular Employee role gets no AI permissions by default
-- Permissions can be assigned manually as needed

