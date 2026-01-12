--
-- Migration: Create pending_updates table for Zoho webhook integration
-- Created: 2024
-- Description: Stores employee updates from Zoho webhooks pending admin approval
--

-- Create pending_updates table
CREATE TABLE IF NOT EXISTS public.pending_updates (
    id SERIAL PRIMARY KEY,
    
    -- Zoho employee identification
    zoho_link_id VARCHAR(100) NOT NULL,
    
    -- Employee matching fields
    employee_id VARCHAR(50),
    email VARCHAR(120),
    
    -- Update metadata
    update_type VARCHAR(20) NOT NULL DEFAULT 'UPDATE',
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    
    -- Payload storage (JSONB for PostgreSQL)
    normalized_data JSONB NOT NULL,
    
    -- Review information
    reviewed_by INTEGER,
    
    -- System fields
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key constraint
    CONSTRAINT fk_reviewed_by FOREIGN KEY (reviewed_by) 
        REFERENCES public.users(id) ON DELETE SET NULL,
    
    -- Check constraints
    CONSTRAINT chk_update_type CHECK (update_type IN ('CREATE', 'UPDATE')),
    CONSTRAINT chk_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_pending_updates_zoho_link_id ON public.pending_updates(zoho_link_id);
CREATE INDEX IF NOT EXISTS idx_pending_updates_employee_id ON public.pending_updates(employee_id);
CREATE INDEX IF NOT EXISTS idx_pending_updates_email ON public.pending_updates(email);
CREATE INDEX IF NOT EXISTS idx_pending_updates_status ON public.pending_updates(status);
CREATE INDEX IF NOT EXISTS idx_pending_updates_created_at ON public.pending_updates(created_at DESC);

-- Add comment to table
COMMENT ON TABLE public.pending_updates IS 'Stores employee updates from Zoho webhooks pending admin approval';

-- Add comments to columns
COMMENT ON COLUMN public.pending_updates.zoho_link_id IS 'Zoho employee ID (zoho_id from webhook)';
COMMENT ON COLUMN public.pending_updates.employee_id IS 'Existing employee_id if this is an update';
COMMENT ON COLUMN public.pending_updates.email IS 'Employee email for matching existing employees';
COMMENT ON COLUMN public.pending_updates.update_type IS 'Type of update: CREATE or UPDATE';
COMMENT ON COLUMN public.pending_updates.status IS 'Status: PENDING, APPROVED, or REJECTED';
COMMENT ON COLUMN public.pending_updates.normalized_data IS 'Employee data ready to apply to Employee model';
COMMENT ON COLUMN public.pending_updates.reviewed_by IS 'User ID who reviewed this update';

