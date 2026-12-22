-- migrate:up
-- service_id depends on depends_on_id: when depends_on_id goes down, service_id is affected
CREATE TABLE IF NOT EXISTS service_dependencies (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id        UUID        NOT NULL REFERENCES organisations (id),
    service_id    UUID        NOT NULL REFERENCES services (id),
    depends_on_id UUID        NOT NULL REFERENCES services (id),
    created_by    UUID        NOT NULL REFERENCES users (id),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (service_id, depends_on_id),
    CHECK (service_id <> depends_on_id)
);

CREATE INDEX IF NOT EXISTS idx_service_dependencies_org_id ON service_dependencies (org_id);
CREATE INDEX IF NOT EXISTS idx_service_dependencies_depends_on_id ON service_dependencies (depends_on_id);

-- migrate:down
DROP TABLE IF EXISTS service_dependencies;
