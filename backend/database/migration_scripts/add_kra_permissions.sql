-- Add KRA permissions to the database
-- This script adds the necessary permissions for KRA management functionality

-- Insert KRA permissions
INSERT INTO permissions (permission_name, permission_description) VALUES 
('kra-view', 'View KRA management page and data'),
('kra-add', 'Add new KRAs'),
('kra-edit', 'Edit existing KRAs'),
('kra-delete', 'Delete KRAs')
ON CONFLICT (permission_name) DO NOTHING;

-- Assign KRA permissions to Administrator role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Administrator' 
AND p.permission_name IN ('kra-view', 'kra-add', 'kra-edit', 'kra-delete')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Assign KRA permissions to Manager role (view and add only)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Manager' 
AND p.permission_name IN ('kra-view', 'kra-add')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Assign KRA view permission to Employee role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Employee' 
AND p.permission_name = 'kra-view'
ON CONFLICT (role_id, permission_id) DO NOTHING;
