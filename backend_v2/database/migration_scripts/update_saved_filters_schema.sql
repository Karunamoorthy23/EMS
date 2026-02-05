-- Update saved_filters table to use user_email instead of user_id
-- This allows us to work with JWT email without needing user records

-- Drop the existing foreign key constraint and user_id column
ALTER TABLE saved_filters DROP CONSTRAINT IF EXISTS saved_filters_user_id_fkey;
ALTER TABLE saved_filters DROP COLUMN IF EXISTS user_id;

-- Add user_email column
ALTER TABLE saved_filters ADD COLUMN user_email VARCHAR(120) NOT NULL;

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_saved_filters_user_email ON saved_filters (user_email);

-- Update the unique constraint to use user_email instead of user_id
ALTER TABLE saved_filters DROP CONSTRAINT IF EXISTS unique_user_filter_name;
ALTER TABLE saved_filters ADD CONSTRAINT unique_user_filter_name UNIQUE (user_email, filter_name, page_context);
