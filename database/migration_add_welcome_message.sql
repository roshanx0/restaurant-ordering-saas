-- =====================================================
-- MIGRATION: Add welcome_message column to restaurants
-- Run this in Supabase SQL Editor
-- =====================================================

ALTER TABLE restaurants
ADD COLUMN IF NOT EXISTS welcome_message TEXT DEFAULT '';

-- Example: "Welcome! Scan and order fresh dishes right from your table."
COMMENT ON COLUMN restaurants.welcome_message IS 'Custom greeting/welcome message shown on the customer menu page header.';
