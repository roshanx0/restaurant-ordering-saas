-- =====================================================
-- MIGRATION: Add theme JSONB column to restaurants
-- Run this in Supabase SQL Editor
-- =====================================================

ALTER TABLE restaurants
ADD COLUMN IF NOT EXISTS theme JSONB DEFAULT '{"preset": "default"}'::jsonb;

-- Theme presets available:
-- "default"   - Black (#000000)
-- "rose"      - Rose red (#E11D48)
-- "orange"    - Warm orange (#EA580C)
-- "amber"     - Golden amber (#D97706)
-- "emerald"   - Fresh green (#059669)
-- "teal"      - Teal (#0D9488)
-- "blue"      - Classic blue (#2563EB)
-- "indigo"    - Indigo (#4F46E5)
-- "purple"    - Purple (#7C3AED)
-- "pink"      - Pink (#DB2777)
--
-- Example value: {"preset": "emerald"}
