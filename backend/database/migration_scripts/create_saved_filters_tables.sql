-- ============================================
-- SAVED FILTERS FEATURE - DATABASE SCHEMA
-- ============================================
-- This script creates tables for storing user-defined custom filters
-- Run this in your PostgreSQL database

-- Table 1: saved_filters (Main filter metadata)
CREATE TABLE IF NOT EXISTS saved_filters (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    filter_name VARCHAR(100) NOT NULL,
    page_context VARCHAR(50) NOT NULL DEFAULT 'overall_utilization',
    is_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key to users table
    CONSTRAINT fk_saved_filters_user FOREIGN KEY (user_id) 
        REFERENCES users(id) ON DELETE CASCADE,
    
    -- Unique constraint: Each user can only have one filter with the same name per page
    CONSTRAINT unique_user_filter_name UNIQUE (user_id, filter_name, page_context)
);

-- Table 2: saved_filter_values (Stores actual filter values)
CREATE TABLE IF NOT EXISTS saved_filter_values (
    id SERIAL PRIMARY KEY,
    saved_filter_id INTEGER NOT NULL,
    filter_key VARCHAR(100) NOT NULL,
    filter_value TEXT,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key to saved_filters table
    CONSTRAINT fk_saved_filter_values_filter FOREIGN KEY (saved_filter_id) 
        REFERENCES saved_filters(id) ON DELETE CASCADE
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_saved_filters_user_id ON saved_filters(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_filters_page_context ON saved_filters(page_context);
CREATE INDEX IF NOT EXISTS idx_saved_filter_values_filter_id ON saved_filter_values(saved_filter_id);
CREATE INDEX IF NOT EXISTS idx_saved_filter_values_filter_key ON saved_filter_values(filter_key);

-- Add comments for documentation
COMMENT ON TABLE saved_filters IS 'Stores user-defined custom filter presets for different pages';
COMMENT ON TABLE saved_filter_values IS 'Stores individual filter values for each saved filter';
COMMENT ON COLUMN saved_filters.page_context IS 'Identifies which page/tab this filter belongs to (e.g., overall_utilization, projects_tab)';
COMMENT ON COLUMN saved_filters.is_default IS 'Indicates if this filter should be applied by default when the user visits the page';
COMMENT ON COLUMN saved_filter_values.filter_key IS 'The filter field name (e.g., selected_departments, selected_roles, selected_projects)';
COMMENT ON COLUMN saved_filter_values.filter_value IS 'The filter value stored as JSON string for multi-select or simple string for single values';

