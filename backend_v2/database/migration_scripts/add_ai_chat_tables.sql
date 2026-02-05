-- Create AI Chat Interface tables
-- This script creates the necessary tables for AI Chat functionality

-- Table 1: ai_conversations - Stores conversation sessions
CREATE TABLE IF NOT EXISTS ai_conversations (
    id SERIAL PRIMARY KEY,
    user_email VARCHAR(120) NOT NULL,
    user_name VARCHAR(255) NOT NULL,
    title VARCHAR(255) NOT NULL,  -- Auto-generated from first message
    status VARCHAR(20) NOT NULL DEFAULT 'active',  -- 'active' or 'archived'
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key constraint
    CONSTRAINT fk_ai_conversations_user_email 
        FOREIGN KEY (user_email) 
        REFERENCES employees(email) 
        ON DELETE CASCADE,
    
    -- Constraints
    CONSTRAINT chk_ai_conversations_status 
        CHECK (status IN ('active', 'archived'))
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_email ON ai_conversations(user_email);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_status ON ai_conversations(status);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_created_at ON ai_conversations(created_at DESC);

-- Comments
COMMENT ON TABLE ai_conversations IS 'Stores AI Chat conversation sessions';
COMMENT ON COLUMN ai_conversations.title IS 'Auto-generated title from first user message';
COMMENT ON COLUMN ai_conversations.status IS 'active: ongoing conversation, archived: user archived';

-- Table 2: ai_messages - Stores individual messages
CREATE TABLE IF NOT EXISTS ai_messages (
    id SERIAL PRIMARY KEY,
    conversation_id INTEGER NOT NULL,
    message_type VARCHAR(20) NOT NULL,  -- 'user', 'ai', 'system'
    content TEXT NOT NULL,
    metadata JSONB,  -- Stores AI reasoning, data sources, intent, etc.
    requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
    approval_status VARCHAR(20),  -- 'pending', 'approved', 'rejected', NULL
    formatted_response TEXT,  -- Stored formatted response (only if approved)
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key constraint
    CONSTRAINT fk_ai_messages_conversation_id 
        FOREIGN KEY (conversation_id) 
        REFERENCES ai_conversations(id) 
        ON DELETE CASCADE,
    
    -- Constraints
    CONSTRAINT chk_ai_messages_type 
        CHECK (message_type IN ('user', 'ai', 'system')),
    CONSTRAINT chk_ai_messages_approval_status 
        CHECK (approval_status IN ('pending', 'approved', 'rejected') OR approval_status IS NULL)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation_id ON ai_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_ai_messages_type ON ai_messages(message_type);
CREATE INDEX IF NOT EXISTS idx_ai_messages_approval_status ON ai_messages(approval_status);
CREATE INDEX IF NOT EXISTS idx_ai_messages_requires_approval ON ai_messages(requires_approval);
CREATE INDEX IF NOT EXISTS idx_ai_messages_created_at ON ai_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_messages_metadata ON ai_messages USING GIN(metadata);  -- GIN index for JSONB queries

-- Comments
COMMENT ON TABLE ai_messages IS 'Stores individual messages in AI Chat conversations';
COMMENT ON COLUMN ai_messages.metadata IS 'JSONB storing: intent, data_sources, permissions_checked, error_details';
COMMENT ON COLUMN ai_messages.formatted_response IS 'Formatted response stored after approval (tables, lists, etc.)';
COMMENT ON COLUMN ai_messages.approval_status IS 'NULL for user messages, pending/approved/rejected for AI messages requiring approval';

-- Table 3: ai_approvals - Stores approval records
CREATE TABLE IF NOT EXISTS ai_approvals (
    id SERIAL PRIMARY KEY,
    message_id INTEGER NOT NULL,
    user_email VARCHAR(120) NOT NULL,
    approval_type VARCHAR(50) NOT NULL DEFAULT 'view_results',  -- Future extensibility
    status VARCHAR(20) NOT NULL,  -- 'approved' or 'rejected'
    approved_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB,  -- Stores what was approved, response preview, etc.
    
    -- Foreign key constraints
    CONSTRAINT fk_ai_approvals_message_id 
        FOREIGN KEY (message_id) 
        REFERENCES ai_messages(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_ai_approvals_user_email 
        FOREIGN KEY (user_email) 
        REFERENCES employees(email) 
        ON DELETE CASCADE,
    
    -- Constraints
    CONSTRAINT chk_ai_approvals_status 
        CHECK (status IN ('approved', 'rejected')),
    CONSTRAINT chk_ai_approvals_type 
        CHECK (approval_type IN ('view_results'))
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_ai_approvals_message_id ON ai_approvals(message_id);
CREATE INDEX IF NOT EXISTS idx_ai_approvals_user_email ON ai_approvals(user_email);
CREATE INDEX IF NOT EXISTS idx_ai_approvals_status ON ai_approvals(status);
CREATE INDEX IF NOT EXISTS idx_ai_approvals_approved_at ON ai_approvals(approved_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_approvals_message_unique ON ai_approvals(message_id);  -- One approval per message

-- Comments
COMMENT ON TABLE ai_approvals IS 'Stores approval records for viewing AI Chat results';
COMMENT ON COLUMN ai_approvals.metadata IS 'JSONB storing: response_preview, data_summary, approval_reason';

