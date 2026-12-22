"use client";

import { Handle, Position } from "@xyflow/react";
import type { Node, NodeProps } from "@xyflow/react";
import { memo } from "react";
import { milliseconds } from "@/lib/format";
import { MAP_COLORS, NODE_HEIGHT, NODE_WIDTH } from "@/lib/service-map";
import type { MapColor, Service } from "@/lib/types";
import type { MapStatus } from "./map-status";
import { mapStatusStyles, MapStatusBadge } from "./map-status";

export type ServiceNodeData = { service: Service; color: MapColor; status: MapStatus; connected: boolean };
// a connection can start or end at the dot on any side
const sides = [Position.Left, Position.Right, Position.Top, Position.Bottom];

export type ServiceNodeType = Node<ServiceNodeData, "service">;

// ServiceNode is one service on the map. Its own colour fills the header; the ring around it and
// the badge show status.
export const ServiceNode = memo(function ServiceNode({ data, selected, isConnectable }: NodeProps<ServiceNodeType>) {
  const { service, color, status, connected } = data;
  const handle = {
    width: 14,
    height: 14,
    background: "#ffffff",
    border: `3px solid ${MAP_COLORS[color].hex}`,
    opacity: isConnectable ? 1 : 0,
  };
  return (
    <div
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
      className={`rounded-xl bg-surface shadow-md ring-2 transition-shadow hover:shadow-lg ${mapStatusStyles[status].ring} ${
        selected ? "outline-2 outline-offset-4 outline-ink" : ""
      }`}
    >
      {sides.map((side) => (
        <Handle
          key={side}
          id={side}
          type="source"
          position={side}
          style={handle}
          title={isConnectable ? "Drag to a service this one depends on" : undefined}
        />
      ))}
      <div
        className="flex h-12 items-center rounded-t-xl px-4 text-sm font-semibold text-white"
        style={{ backgroundColor: MAP_COLORS[color].hex }}
      >
        <span className="truncate">{service.name}</span>
      </div>
      <div className="flex h-14 items-center justify-between gap-2 px-4">
        <MapStatusBadge status={status} />
        <span className={connected ? "font-mono text-xs text-muted" : "text-xs text-muted"}>
          {connected ? milliseconds(service.last_response_time_ms) : "Not connected"}
        </span>
      </div>
    </div>
  );
});
