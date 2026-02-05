-- Add Performance Evaluator permissions to the database
-- This script adds the necessary permissions for Performance Evaluator functionality

-- Insert Performance Evaluator permissions
INSERT INTO permissions (permission_name, permission_description) VALUES 
('culture-performance-create', 'Create new performance evaluations'),
('culture-performance-read', 'View performance evaluations and history'),
('culture-performance-update', 'Edit existing performance evaluations'),
('culture-performance-delete', 'Delete performance evaluations'),
('culture-performance-export', 'Export performance evaluation data to CSV')
ON CONFLICT (permission_name) DO NOTHING;

-- Assign Performance Evaluator permissions to Administrator role (all permissions)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Administrator' 
AND p.permission_name IN ('culture-performance-create', 'culture-performance-read', 'culture-performance-update', 'culture-performance-delete', 'culture-performance-export')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Assign Performance Evaluator permissions to Manager role (create, read, update, export)
-- Note: Managers can only evaluate their direct reports (enforced in backend)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Manager' 
AND p.permission_name IN ('culture-performance-create', 'culture-performance-read', 'culture-performance-update', 'culture-performance-export')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Note: Employee role does not get these permissions as they cannot view their own evaluations

