"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { api } from "@/lib/api";
import { exactTime, milliseconds, percent, relativeTime } from "@/lib/format";
import { MAP_COLORS } from "@/lib/service-map";
import type { MapColor, Service, ServiceDetail } from "@/lib/types";
import type { MapStatus } from "./map-status";
import { MapStatusBadge } from "./map-status";

// ServicePanel shows the selected service next to the map
export function ServicePanel({
  service,
  color,
  status,
  now,
  causes,
  dependencies,
  dependents,
  canEdit,
  onColor,
  onSelect,
  onClose,
}: {
  service: Service;
  color: MapColor;
  status: MapStatus;
  now: number;
  causes: Service[]; // services that are down and affect this one
  dependencies: Service[];
  dependents: Service[];
  canEdit: boolean;
  onColor: (color: MapColor) => void;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <aside
      aria-label={`${service.name} details`}
      className="absolute inset-x-3 bottom-3 z-10 max-h-[60%] overflow-y-auto rounded-xl border border-line bg-surface shadow-xl sm:inset-x-auto sm:top-3 sm:right-3 sm:bottom-auto sm:max-h-[calc(100%-1.5rem)] sm:w-80"
    >
      <div className="h-1.5 rounded-t-xl" style={{ backgroundColor: MAP_COLORS[color].hex }} />
      <div className="space-y-5 p-5">
        <div>
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 text-lg font-semibold break-words">{service.name}</h2>
            <button
              type="button"
              aria-label="Close details"
              onClick={onClose}
              className="-mt-1 -mr-1 h-8 w-8 shrink-0 rounded-md text-xl leading-none text-muted hover:bg-canvas"
            >
              ×
            </button>
          </div>
          <div className="mt-1.5">
            <MapStatusBadge status={status} />
          </div>
          <p className={`mt-3 text-sm break-words ${service.description ? "" : "text-muted"}`}>
            {service.description || "No description yet."}
          </p>
          {causes.length > 0 && (
            <p className="mt-3 rounded-md bg-partial-soft px-3 py-2 text-sm text-partial-ink">
              May be affected: {causes.map((s) => s.name).join(", ")} {causes.length === 1 ? "is" : "are"} down.
            </p>
          )}
        </div>

        <dl className="grid grid-cols-3 gap-3 border-y border-line py-4 text-sm">
          <Fact label="Response">{milliseconds(service.last_response_time_ms)}</Fact>
          <Fact label="90-day uptime">
            <Uptime key={service.id} serviceId={service.id} />
          </Fact>
          <Fact label="Last check">
            {service.last_checked_at ? (
              <time dateTime={service.last_checked_at} title={exactTime(service.last_checked_at)}>
                {relativeTime(service.last_checked_at, now)}
              </time>
            ) : (
              "Not yet"
            )}
          </Fact>
        </dl>

        <ServiceList title="Depends on" empty="Nothing" services={dependencies} onSelect={onSelect} />
        <ServiceList title="Used by" empty="Nothing" services={dependents} onSelect={onSelect} />

        {canEdit && (
          <fieldset>
            <legend className="text-xs font-medium text-muted">Colour</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(MAP_COLORS) as MapColor[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-label={MAP_COLORS[key].label}
                  aria-pressed={key === color}
                  title={MAP_COLORS[key].label}
                  onClick={() => onColor(key)}
                  className={`h-6 w-6 rounded-full ${key === color ? "ring-2 ring-ink ring-offset-2" : ""}`}
                  style={{ backgroundColor: MAP_COLORS[key].hex }}
                />
              ))}
            </div>
          </fieldset>
        )}

        <div className="flex gap-2">
          <ButtonLink href={`/services/${service.id}`} variant="soft" size="sm">
            View details
          </ButtonLink>
          {canEdit && (
            <ButtonLink href={`/services/${service.id}/edit`} variant="muted" size="sm">
              Edit
            </ButtonLink>
          )}
        </div>
      </div>
    </aside>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function Uptime({ serviceId }: { serviceId: string }) {
  const [uptime, setUptime] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    api<ServiceDetail>(`/services/${serviceId}`)
      .then((detail) => current && setUptime(detail.uptime_percentage))
      .catch(() => undefined); // the panel is still useful without it, so it stays a dash
    return () => {
      current = false;
    };
  }, [serviceId]);
  return percent(uptime);
}

function ServiceList({
  title,
  empty,
  services,
  onSelect,
}: {
  title: string;
  empty: string;
  services: Service[];
  onSelect: (id: string) => void;
}) {
  return (
    <div>
      <h3 className="text-xs font-medium text-muted">{title}</h3>
      {services.length === 0 ? (
        <p className="mt-1 text-sm">{empty}</p>
      ) : (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {services.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onSelect(s.id)}
                className="rounded-md bg-subtle px-2 py-1 text-left text-sm hover:bg-subtle-hover"
              >
                {s.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
