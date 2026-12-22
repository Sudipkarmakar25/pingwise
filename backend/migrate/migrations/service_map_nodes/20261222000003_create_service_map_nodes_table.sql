-- migrate:up
-- where a service sits on the service map, and its colour. x and y are null until someone
-- arranges the map; until then the web app picks a spot.
CREATE TABLE IF NOT EXISTS service_map_nodes (
    service_id UUID PRIMARY KEY REFERENCES services (id),
    org_id     UUID        NOT NULL REFERENCES organisations (id),
    x          DOUBLE PRECISION,
    y          DOUBLE PRECISION,
    color      TEXT        NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_map_nodes_org_id ON service_map_nodes (org_id);

-- services added before the map existed get a colour each
INSERT INTO service_map_nodes (service_id, org_id, color)
SELECT id, org_id, (ARRAY['blue', 'pink', 'cyan', 'violet', 'brown', 'indigo', 'fuchsia', 'slate'])
    [(row_number() OVER (PARTITION BY org_id ORDER BY created_at) - 1) % 8 + 1]
FROM services WHERE deleted_at IS NULL
ON CONFLICT DO NOTHING;

-- migrate:down
DROP TABLE IF EXISTS service_map_nodes;
