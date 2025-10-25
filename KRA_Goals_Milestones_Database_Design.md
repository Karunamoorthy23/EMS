# KRA Goals & Milestones Database Design

## Overview
This document outlines the database schema for the KRA (Key Result Areas) Goals and Milestones management system. The system allows employees to create goals, break them down into milestones, and track progress through comments and status updates.

## Current System Analysis

### Data Structure Analysis
Based on the current implementation, the system manages:

1. **Goals**: High-level objectives assigned to employees
2. **Milestones**: Specific tasks within goals that can be tracked and moved between status columns
3. **Comments**: User and system-generated comments on both goals and milestones
4. **Status Tracking**: Drag-and-drop functionality for milestone status management
5. **Employee-KRA Relationships**: Goals are linked to specific KRAs assigned to employees

### Key Features Identified
- Employee selection and KRA assignment
- Goal creation with priority and timeline
- Milestone creation within goals
- Drag-and-drop status management (MILESTONES → THIS WEEK'S PLAN → WIP → BLOCKED → DONE)
- Comment system with user attribution
- Archive functionality
- Export capabilities

## Database Schema Design

### 1. Core Tables

#### 1.1 Goals Table
```sql
CREATE TABLE goals (
    id BIGSERIAL PRIMARY KEY,
    employee_id BIGINT NOT NULL,
    kra_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    priority VARCHAR(20) CHECK (priority IN ('critical', 'high', 'medium', 'low')) DEFAULT 'medium',
    status VARCHAR(20) CHECK (status IN ('active', 'completed', 'cancelled', 'on_hold')) DEFAULT 'active',
    goal_status VARCHAR(20) CHECK (goal_status IN ('active', 'archived')) DEFAULT 'active',
    start_date DATE,
    target_date DATE,
    actual_end_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT NOT NULL,
    archived_at TIMESTAMP NULL,
    archived_by BIGINT NULL,
    archive_reason TEXT,
    
    FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
    FOREIGN KEY (kra_id) REFERENCES kras(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (archived_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Create indexes
CREATE INDEX idx_goals_employee_id ON goals(employee_id);
CREATE INDEX idx_goals_kra_id ON goals(kra_id);
CREATE INDEX idx_goals_status ON goals(status);
CREATE INDEX idx_goals_goal_status ON goals(goal_status);
CREATE INDEX idx_goals_created_at ON goals(created_at);
```

#### 1.2 Milestones Table
```sql
CREATE TABLE milestones (
    id BIGSERIAL PRIMARY KEY,
    goal_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    priority VARCHAR(20) CHECK (priority IN ('critical', 'high', 'medium', 'low')) DEFAULT 'medium',
    status VARCHAR(20) CHECK (status IN ('milestones', 'this_week', 'wip', 'blocked', 'done')) DEFAULT 'milestones',
    milestone_status VARCHAR(20) CHECK (milestone_status IN ('active', 'archived')) DEFAULT 'active',
    start_date DATE,
    target_date DATE,
    actual_end_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT NOT NULL,
    archived_at TIMESTAMP NULL,
    archived_by BIGINT NULL,
    archive_reason TEXT,
    
    FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (archived_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Create indexes
CREATE INDEX idx_milestones_goal_id ON milestones(goal_id);
CREATE INDEX idx_milestones_status ON milestones(status);
CREATE INDEX idx_milestones_milestone_status ON milestones(milestone_status);
CREATE INDEX idx_milestones_created_at ON milestones(created_at);
```

#### 1.3 Comments Table
```sql
CREATE TABLE comments (
    id BIGSERIAL PRIMARY KEY,
    entity_type VARCHAR(20) CHECK (entity_type IN ('goal', 'milestone')) NOT NULL,
    entity_id BIGINT NOT NULL,
    comment_text TEXT NOT NULL,
    author_id BIGINT NOT NULL,
    author_name VARCHAR(255) NOT NULL,
    comment_type VARCHAR(20) CHECK (comment_type IN ('user', 'system')) DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (deleted_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Create indexes
CREATE INDEX idx_comments_entity ON comments(entity_type, entity_id);
CREATE INDEX idx_comments_author_id ON comments(author_id);
CREATE INDEX idx_comments_created_at ON comments(created_at);
CREATE INDEX idx_comments_is_deleted ON comments(is_deleted);
```

#### 1.4 Goal Progress Tracking
```sql
CREATE TABLE goal_progress (
    id BIGSERIAL PRIMARY KEY,
    goal_id BIGINT NOT NULL,
    progress_percentage DECIMAL(5,2) DEFAULT 0.00,
    completed_milestones INT DEFAULT 0,
    total_milestones INT DEFAULT 0,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_by BIGINT NOT NULL,
    
    FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE,
    FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE CASCADE,
    
    CONSTRAINT unique_goal_progress UNIQUE (goal_id)
);

-- Create indexes
CREATE INDEX idx_goal_progress_percentage ON goal_progress(progress_percentage);
```

## API Endpoints Design

### Goals Management
```
GET    /api/goals                    # List active goals for employee
GET    /api/goals/archived           # List archived goals for employee
POST   /api/goals                    # Create new goal
GET    /api/goals/{id}               # Get goal details
PUT    /api/goals/{id}               # Update goal
DELETE /api/goals/{id}               # Delete goal
PUT    /api/goals/{id}/archive       # Archive goal (set goal_status = 'archived')
PUT    /api/goals/{id}/restore       # Restore goal (set goal_status = 'active')
```

### Milestones Management
```
GET    /api/milestones               # List active milestones for goal
GET    /api/milestones/archived     # List archived milestones for goal
POST   /api/milestones               # Create new milestone
GET    /api/milestones/{id}          # Get milestone details
PUT    /api/milestones/{id}          # Update milestone
DELETE /api/milestones/{id}          # Delete milestone
PUT    /api/milestones/{id}/status   # Update milestone status
PUT    /api/milestones/{id}/archive  # Archive milestone (set milestone_status = 'archived')
PUT    /api/milestones/{id}/restore  # Restore milestone (set milestone_status = 'active')
```

### Comments Management
```
GET    /api/comments                 # List comments for entity
POST   /api/comments                 # Add new comment
PUT    /api/comments/{id}            # Update comment
DELETE /api/comments/{id}            # Delete comment
```

### Reports & Analytics
```
GET    /api/reports/goals-progress   # Goal progress report
GET    /api/reports/milestones-status # Milestone status report
GET    /api/export/goals-milestones  # Export data
```

## Data Relationships

### Entity Relationship Diagram
```
Employees (1) ←→ (M) Goals
Goals (1) ←→ (M) Milestones
Goals (1) ←→ (M) Comments
Milestones (1) ←→ (M) Comments
Users (1) ←→ (M) Comments (as author)
Users (1) ←→ (M) Goals (as creator)
Users (1) ←→ (M) Milestones (as creator)
```

### Key Relationships
1. **Employee → Goals**: One employee can have multiple goals
2. **Goal → Milestones**: One goal can have multiple milestones
3. **Goal/Milestone → Comments**: Both goals and milestones can have multiple comments
4. **User → Comments**: Users can author multiple comments
5. **KRA → Goals**: Goals are linked to specific KRAs

## Indexing Strategy

### Primary Indexes
- Primary keys on all tables
- Foreign key indexes for performance
- Status indexes for filtering
- Date indexes for reporting

### Composite Indexes
```sql
-- For efficient goal queries by employee and status
CREATE INDEX idx_goals_employee_status ON goals(employee_id, status);

-- For goal queries by employee and archive status
CREATE INDEX idx_goals_employee_archive ON goals(employee_id, goal_status);

-- For milestone queries by goal and status
CREATE INDEX idx_milestones_goal_status ON milestones(goal_id, status);

-- For milestone queries by goal and archive status
CREATE INDEX idx_milestones_goal_archive ON milestones(goal_id, milestone_status);

-- For comment queries by entity
CREATE INDEX idx_comments_entity ON comments(entity_type, entity_id, created_at);
```

## Archive Strategy

### Single Table Approach
Instead of separate archive tables, we use status columns to manage active and archived records:

1. **Goals**: `goal_status` column (active/archived)
2. **Milestones**: `milestone_status` column (active/archived)

### Benefits of This Approach
1. **Simplified Queries**: No need for UNION queries across multiple tables
2. **Better Performance**: Single table with proper indexing
3. **Easier Maintenance**: No data duplication or synchronization issues
4. **Flexible Filtering**: Easy to filter active vs archived records
5. **Audit Trail**: Archive information is preserved in the same record

### Archive Operations
```sql
-- Archive a goal
UPDATE goals 
SET goal_status = 'archived', 
    archived_at = CURRENT_TIMESTAMP, 
    archived_by = $1,
    archive_reason = $2
WHERE id = $3;

-- Restore a goal
UPDATE goals 
SET goal_status = 'active', 
    archived_at = NULL, 
    archived_by = NULL,
    archive_reason = NULL
WHERE id = $1;

-- Query active goals
SELECT * FROM goals 
WHERE employee_id = $1 
AND goal_status = 'active';

-- Query archived goals
SELECT * FROM goals 
WHERE employee_id = $1 
AND goal_status = 'archived';

-- Archive a milestone
UPDATE milestones 
SET milestone_status = 'archived', 
    archived_at = CURRENT_TIMESTAMP, 
    archived_by = $1,
    archive_reason = $2
WHERE id = $3;

-- Restore a milestone
UPDATE milestones 
SET milestone_status = 'active', 
    archived_at = NULL, 
    archived_by = NULL,
    archive_reason = NULL
WHERE id = $1;
```

## Data Validation Rules

### Goals
- `title` is required and max 255 characters
- `description` is optional but max 10,000 characters
- `priority` must be one of: critical, high, medium, low
- `status` must be one of: active, completed, cancelled, on_hold
- `start_date` must be before `target_date`
- `actual_end_date` can only be set when status is 'completed'

### Milestones
- `title` is required and max 255 characters
- `description` is optional but max 10,000 characters
- `priority` must be one of: critical, high, medium, low
- `status` must be one of: milestones, this_week, wip, blocked, done
- `start_date` must be before `target_date`
- `goal_id` must reference an existing goal

### Comments
- `comment_text` is required and max 5,000 characters
- `author_id` must reference an existing user
- `entity_type` must be either 'goal' or 'milestone'
- `entity_id` must reference an existing goal or milestone

## Security Considerations

### Access Control
1. **Employee Goals**: Users can only view/modify goals assigned to them
2. **Manager Access**: Managers can view goals of their team members
3. **Admin Access**: Admins can view/modify all goals
4. **Comment Permissions**: Users can only delete their own comments

### Data Protection
1. **Soft Deletes**: Comments are soft-deleted to maintain audit trail
2. **Audit Logging**: All changes are logged with user and timestamp
3. **Data Encryption**: Sensitive data should be encrypted at rest
4. **Input Validation**: All inputs are validated and sanitized

## Performance Optimization

### Query Optimization
1. **Pagination**: Implement pagination for large datasets
2. **Caching**: Cache frequently accessed data
3. **Lazy Loading**: Load comments only when needed
4. **Database Views**: Create views for complex queries

### Monitoring
1. **Query Performance**: Monitor slow queries
2. **Index Usage**: Ensure indexes are being used effectively
3. **Connection Pooling**: Optimize database connections
4. **Memory Usage**: Monitor memory consumption

## Migration Strategy

### Phase 1: Core Tables
1. Create goals, milestones, and comments tables
2. Implement basic CRUD operations
3. Add basic validation

### Phase 2: Advanced Features
1. Add status tracking and history
2. Implement archive functionality
3. Add progress tracking

### Phase 3: Optimization
1. Add indexes and optimize queries
2. Implement caching
3. Add monitoring and logging

## Sample Data

### Sample Goals
```sql
INSERT INTO goals (employee_id, kra_id, title, description, priority, status, goal_status, start_date, target_date, created_by) VALUES
(1, 1, 'Complete project documentation', 'Create comprehensive documentation for the new project', 'high', 'active', 'active', '2024-01-01', '2024-01-31', 1),
(1, 1, 'Implement new features', 'Develop and implement new features for the application', 'medium', 'active', 'active', '2024-01-15', '2024-02-15', 1),
(1, 1, 'Old completed project', 'This is an archived goal', 'low', 'completed', 'archived', '2023-12-01', '2023-12-31', 1);
```

### Sample Milestones
```sql
INSERT INTO milestones (goal_id, title, description, priority, status, milestone_status, start_date, target_date, created_by) VALUES
(1, 'Write technical specifications', 'Create detailed technical specifications document', 'high', 'milestones', 'active', '2024-01-01', '2024-01-10', 1),
(1, 'Create user documentation', 'Write user-friendly documentation for end users', 'medium', 'milestones', 'active', '2024-01-11', '2024-01-20', 1),
(1, 'Old milestone', 'This is an archived milestone', 'low', 'done', 'archived', '2023-12-01', '2023-12-10', 1);
```

### Sample Comments
```sql
INSERT INTO comments (entity_type, entity_id, comment_text, author_id, author_name, comment_type) VALUES
('milestone', 1, 'System Milestone created', 1, 'System', 'system'),
('milestone', 1, 'Started working on this milestone', 1, 'John Doe', 'user');
```

### PostgreSQL-Specific Features

#### Triggers for Updated Timestamps
```sql
-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers for all tables
CREATE TRIGGER update_goals_updated_at BEFORE UPDATE ON goals
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_milestones_updated_at BEFORE UPDATE ON milestones
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_comments_updated_at BEFORE UPDATE ON comments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

#### Useful PostgreSQL Queries
```sql
-- Get goals with milestone counts
SELECT g.*, COUNT(m.id) as milestone_count
FROM goals g
LEFT JOIN milestones m ON g.id = m.goal_id AND m.milestone_status = 'active'
WHERE g.goal_status = 'active'
GROUP BY g.id;

-- Get goals with progress percentage
SELECT g.*, gp.progress_percentage, gp.completed_milestones, gp.total_milestones
FROM goals g
LEFT JOIN goal_progress gp ON g.id = gp.goal_id
WHERE g.goal_status = 'active';

-- Get milestones by status for drag-and-drop
SELECT m.*, g.title as goal_title
FROM milestones m
JOIN goals g ON m.goal_id = g.id
WHERE m.milestone_status = 'active'
AND g.goal_status = 'active'
ORDER BY m.status, m.created_at;
```

## Conclusion

This database design provides a robust foundation for the KRA Goals and Milestones system with:

1. **Scalability**: Designed to handle large numbers of goals, milestones, and comments
2. **Flexibility**: Supports various status tracking and progress monitoring
3. **Auditability**: Comprehensive tracking of changes and user actions
4. **Performance**: Optimized indexes and query strategies
5. **Security**: Proper access controls and data protection
6. **Maintainability**: Clear relationships and well-structured schema

The design supports all current features while providing room for future enhancements and scalability.
