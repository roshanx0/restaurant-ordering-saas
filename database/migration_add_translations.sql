-- =====================================================
-- MIGRATION: Add translations JSONB column to menu_items
-- Run this in Supabase SQL Editor
-- =====================================================

ALTER TABLE menu_items
ADD COLUMN IF NOT EXISTS translations JSONB DEFAULT '{}'::jsonb;

ALTER TABLE menu_categories
ADD COLUMN IF NOT EXISTS translations JSONB DEFAULT '{}'::jsonb;

-- Example of what the translations column stores:
-- {
--   "zh": { "name": "宫保鸡丁", "description": "经典川菜，鸡肉配花生" }
-- }

COMMENT ON COLUMN menu_items.translations IS 'JSONB containing translations keyed by language code. Each value has name and optional description.';
