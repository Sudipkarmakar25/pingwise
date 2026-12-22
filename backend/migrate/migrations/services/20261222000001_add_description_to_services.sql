-- migrate:up
ALTER TABLE services ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';

-- migrate:down
ALTER TABLE services DROP COLUMN IF EXISTS description;
