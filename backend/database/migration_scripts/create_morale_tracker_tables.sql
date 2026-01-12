-- ============================================================================
-- MORALE TRACKER DATABASE MIGRATION
-- Creates tables, triggers, indexes, and initial data for Employee Morale Tracker
-- ============================================================================

-- ============================================================================
-- 1. CREATE TABLES
-- ============================================================================

-- Peer Categories (Reference table - 6 categories)
CREATE TABLE IF NOT EXISTS peer_categories (
    category_id SERIAL PRIMARY KEY,
    category_name VARCHAR(100) NOT NULL
);

-- Peer Questions (Reference table - 12 questions)
CREATE TABLE IF NOT EXISTS peer_questions (
    question_id SERIAL PRIMARY KEY,
    category_id INTEGER NOT NULL,
    question_number VARCHAR(10) NOT NULL UNIQUE,
    question_text TEXT NOT NULL,
    is_red_flags BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_question_category 
        FOREIGN KEY (category_id) 
        REFERENCES peer_categories(category_id)
);

-- Morale Entries (Main entry table)
-- Drop constraint if exists (in case of partial migration)
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'morale_entries') THEN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uk_employee_period') THEN
            ALTER TABLE morale_entries DROP CONSTRAINT uk_employee_period;
        END IF;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS morale_entries (
    entry_id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL,
    evaluator_id INTEGER NOT NULL,
    period_month INTEGER NOT NULL CHECK (period_month >= 1 AND period_month <= 12),
    period_year INTEGER NOT NULL,
    morale_score INTEGER NOT NULL CHECK (morale_score >= 1 AND morale_score <= 5),
    engagement_score INTEGER NOT NULL CHECK (engagement_score >= 1 AND engagement_score <= 5),
    enps_score INTEGER NOT NULL CHECK (enps_score >= 0 AND enps_score <= 10),
    assessment_notes TEXT NOT NULL,
    session_notes TEXT,
    one_on_one_occurred BOOLEAN NOT NULL DEFAULT FALSE,
    skip_level_occurred BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_entry_employee 
        FOREIGN KEY (employee_id) 
        REFERENCES employees(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_entry_evaluator 
        FOREIGN KEY (evaluator_id) 
        REFERENCES employees(id)
);

-- Add unique constraint separately (only if table exists and constraint doesn't)
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'morale_entries') THEN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uk_employee_period') THEN
            ALTER TABLE morale_entries ADD CONSTRAINT uk_employee_period 
                UNIQUE (employee_id, period_month, period_year);
        END IF;
    END IF;
END $$;

-- Peer Responses (JSONB storage for 3 enabled questions)
CREATE TABLE IF NOT EXISTS peer_responses (
    id SERIAL PRIMARY KEY,
    entry_id INTEGER NOT NULL UNIQUE,
    enabled_questions JSONB NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_response_entry 
        FOREIGN KEY (entry_id) 
        REFERENCES morale_entries(entry_id) 
        ON DELETE CASCADE
);

-- Peer Response Employees (Junction table for employee mentions)
-- Drop constraint if exists (in case of partial migration)
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'peer_response_employees') THEN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uk_response_employee_question') THEN
            ALTER TABLE peer_response_employees DROP CONSTRAINT uk_response_employee_question;
        END IF;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS peer_response_employees (
    id SERIAL PRIMARY KEY,
    response_id INTEGER NOT NULL,
    employee_id INTEGER NOT NULL,
    question_id INTEGER NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_response_emp_response 
        FOREIGN KEY (response_id) 
        REFERENCES peer_responses(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_response_emp_employee 
        FOREIGN KEY (employee_id) 
        REFERENCES employees(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_response_emp_question 
        FOREIGN KEY (question_id) 
        REFERENCES peer_questions(question_id) 
        ON DELETE CASCADE
);

-- Add unique constraint separately (only if table exists and constraint doesn't)
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'peer_response_employees') THEN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uk_response_employee_question') THEN
            ALTER TABLE peer_response_employees ADD CONSTRAINT uk_response_employee_question 
                UNIQUE (response_id, employee_id, question_id);
        END IF;
    END IF;
END $$;

-- ============================================================================
-- 2. CREATE INDEXES
-- ============================================================================

-- Morale Entries Indexes
CREATE INDEX IF NOT EXISTS idx_entries_employee ON morale_entries(employee_id);
CREATE INDEX IF NOT EXISTS idx_entries_period ON morale_entries(period_year, period_month);
CREATE INDEX IF NOT EXISTS idx_entries_evaluator ON morale_entries(evaluator_id);
CREATE INDEX IF NOT EXISTS idx_entries_morale ON morale_entries(morale_score);
CREATE INDEX IF NOT EXISTS idx_entries_engagement ON morale_entries(engagement_score);
CREATE INDEX IF NOT EXISTS idx_entries_enps ON morale_entries(enps_score);
-- Composite index for employee history queries (Fix #3)
CREATE INDEX IF NOT EXISTS idx_entries_employee_period 
    ON morale_entries(employee_id, period_year DESC, period_month DESC);

-- Peer Questions Indexes
CREATE INDEX IF NOT EXISTS idx_questions_category ON peer_questions(category_id);
CREATE INDEX IF NOT EXISTS idx_questions_active ON peer_questions(is_active);
CREATE INDEX IF NOT EXISTS idx_questions_number ON peer_questions(question_number);
CREATE INDEX IF NOT EXISTS idx_questions_red_flags ON peer_questions(is_red_flags);

-- Peer Responses Indexes
CREATE INDEX IF NOT EXISTS idx_responses_entry ON peer_responses(entry_id);
-- GIN index for efficient JSONB queries
CREATE INDEX IF NOT EXISTS idx_responses_jsonb ON peer_responses USING GIN (enabled_questions);

-- Peer Response Employees Indexes
CREATE INDEX IF NOT EXISTS idx_response_employees_response ON peer_response_employees(response_id);
CREATE INDEX IF NOT EXISTS idx_response_employees_employee ON peer_response_employees(employee_id);
CREATE INDEX IF NOT EXISTS idx_response_employees_question ON peer_response_employees(question_id);

-- ============================================================================
-- 3. CREATE TRIGGERS AND FUNCTIONS
-- ============================================================================

-- Function to update updated_at timestamp (Fix #1)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Function to validate enabled_questions JSONB (Fix #2)
CREATE OR REPLACE FUNCTION validate_enabled_questions()
RETURNS TRIGGER AS $$
BEGIN
    IF jsonb_typeof(NEW.enabled_questions) != 'object' THEN
        RAISE EXCEPTION 'enabled_questions must be a JSON object';
    END IF;
    
    IF (SELECT COUNT(*) FROM jsonb_object_keys(NEW.enabled_questions)) != 3 THEN
        RAISE EXCEPTION 'enabled_questions must contain exactly 3 questions, found %', 
            (SELECT COUNT(*) FROM jsonb_object_keys(NEW.enabled_questions));
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for morale_entries table (Fix #1)
DROP TRIGGER IF EXISTS update_morale_entries_updated_at ON morale_entries;
CREATE TRIGGER update_morale_entries_updated_at 
    BEFORE UPDATE ON morale_entries
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger for peer_responses table (Fix #1)
DROP TRIGGER IF EXISTS update_peer_responses_updated_at ON peer_responses;
CREATE TRIGGER update_peer_responses_updated_at 
    BEFORE UPDATE ON peer_responses
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger to validate enabled_questions (Fix #2)
DROP TRIGGER IF EXISTS validate_peer_responses_questions ON peer_responses;
CREATE TRIGGER validate_peer_responses_questions
    BEFORE INSERT OR UPDATE ON peer_responses
    FOR EACH ROW
    EXECUTE FUNCTION validate_enabled_questions();

-- ============================================================================
-- 4. INITIAL DATA POPULATION
-- ============================================================================

-- Insert 6 categories
INSERT INTO peer_categories (category_id, category_name) VALUES
(1, 'Execution & Delivery'),
(2, 'Knowledge Sharing & Mentorship'),
(3, 'Leadership & Values'),
(4, 'Innovation & Culture Fit'),
(5, 'Red Flags & Early Warning'),
(6, 'Organizational Improvement')
ON CONFLICT (category_id) DO NOTHING;

-- Insert 12 questions
INSERT INTO peer_questions (category_id, question_number, question_text, is_red_flags) VALUES
(1, 'Q1', 'Who "gets shit done come what may"?', false),
(1, 'Q2', 'Who went above and beyond for a client/project recently?', false),
(2, 'Q3', 'Who has inspired you to become better in the last month?', false),
(2, 'Q4', 'Who is the most helpful person when you''re stuck on a problem?', false),
(3, 'Q5', 'Who demonstrates leadership qualities?', false),
(3, 'Q6', 'Who best represents SquareShift values in their daily work?', false),
(4, 'Q7', 'Who makes you feel most welcome/comfortable at SquareShift?', false),
(4, 'Q8', 'Who has challenged the status quo or suggested a better way?', false),
(5, 'Q9', 'Who is struggling to adapt to SquareShift''s culture?', true),
(5, 'Q10', 'Is anyone showing signs of burnout or disengagement?', true),
(5, 'Q11', 'Whose departure would impact the team most?', true),
(6, 'Q12', 'One thing that can make your career and life better at SquareShift?', false)
ON CONFLICT (question_number) DO NOTHING;

-- ============================================================================
-- MIGRATION COMPLETE
-- ============================================================================

