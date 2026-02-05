-- Add Culture page permissions to the database
-- This script adds all necessary permissions for Culture page functionality
-- including Performance Evaluator and Morale Tracker modules

-- Insert Performance Evaluator permissions
INSERT INTO permissions (permission_name, permission_description) VALUES 
('culture-performance-read', 'View performance evaluations and history'),
('culture-performance-create', 'Create new performance evaluations'),
('culture-performance-update', 'Edit existing performance evaluations'),
('culture-performance-delete', 'Delete performance evaluations'),
('culture-performance-export', 'Export performance evaluation data to CSV'),
('culture-performance-view-all', 'View all employees in performance evaluations (not just direct reports)')
ON CONFLICT (permission_name) DO NOTHING;

-- Insert Morale Tracker permissions
INSERT INTO permissions (permission_name, permission_description) VALUES 
('culture-morale-read', 'View morale entries and history'),
('culture-morale-create', 'Create new morale entries'),
('culture-morale-update', 'Edit existing morale entries'),
('culture-morale-delete', 'Delete morale entries'),
('culture-morale-export', 'Export morale data to CSV'),
('culture-morale-view-all', 'View all employees in morale tracker (not just direct reports)')
ON CONFLICT (permission_name) DO NOTHING;

-- Assign all Culture permissions to Administrator role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Admin' 
AND p.permission_name IN (
    'culture-performance-read',
    'culture-performance-create',
    'culture-performance-update',
    'culture-performance-delete',
    'culture-performance-export',
    'culture-performance-view-all',
    'culture-morale-read',
    'culture-morale-create',
    'culture-morale-update',
    'culture-morale-delete',
    'culture-morale-export',
    'culture-morale-view-all'
)
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Assign Culture permissions to Manager role
-- Note: Managers can only evaluate/view their direct reports (enforced in backend)
-- They get read, create, update, and export permissions but NOT view-all
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Admin' 
AND p.permission_name IN (
    'culture-performance-read',
    'culture-performance-create',
    'culture-performance-update',
    'culture-performance-export',
    'culture-morale-read',
    'culture-morale-create',
    'culture-morale-update',
    'culture-morale-export'
)
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Note: Employee role does not get these permissions as they cannot view their own evaluations/entries
-- Note: The 'view-all' permissions are reserved for Super Admins/Administrators to view all employees
-- Regular managers can only view their direct reports (enforced via EmployeeHierarchy in backend)

