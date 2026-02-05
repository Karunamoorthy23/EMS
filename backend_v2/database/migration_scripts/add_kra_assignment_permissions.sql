-- Add KRA Assignment permissions
INSERT INTO permissions (permission_name, permission_description) VALUES 
('kra-assign', 'Assign KRAs to employees'),
('kra-assignment-view', 'View KRA assignments'),
('kra-assignment-edit', 'Edit KRA assignments'),
('kra-assignment-delete', 'Delete KRA assignments')
ON CONFLICT (permission_name) DO NOTHING;

-- Add KRA assignment permissions to admin role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'admin' 
AND p.permission_name IN ('kra-assign', 'kra-assignment-view', 'kra-assignment-edit', 'kra-assignment-delete')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Add KRA assignment permissions to manager role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'manager' 
AND p.permission_name IN ('kra-assign', 'kra-assignment-view', 'kra-assignment-edit')
ON CONFLICT (role_id, permission_id) DO NOTHING;
