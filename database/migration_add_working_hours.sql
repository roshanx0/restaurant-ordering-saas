-- =====================================================
-- MIGRATION: Add working_hours JSONB column to restaurants
-- Run this in Supabase SQL Editor
-- =====================================================

ALTER TABLE restaurants
ADD COLUMN IF NOT EXISTS working_hours JSONB DEFAULT '{}'::jsonb;

-- Example value:
-- {
--   "monday":    {"open": "09:00", "close": "22:00", "closed": false},
--   "tuesday":   {"open": "09:00", "close": "22:00", "closed": false},
--   "wednesday": {"open": "09:00", "close": "22:00", "closed": false},
--   "thursday":  {"open": "09:00", "close": "22:00", "closed": false},
--   "friday":    {"open": "09:00", "close": "23:00", "closed": false},
--   "saturday":  {"open": "10:00", "close": "23:00", "closed": false},
--   "sunday":    {"open": "10:00", "close": "21:00", "closed": true}
-- }
