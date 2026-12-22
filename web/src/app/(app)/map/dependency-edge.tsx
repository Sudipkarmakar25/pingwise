"use client";

import { BaseEdge, EdgeLabelRenderer, getBezierPath, useReactFlow } from "@xyflow/react";
import type { Edge, EdgeProps } from "@xyflow/react";

export type DependencyEdgeType = Edge<{ canRemove: boolean }, "dependency">;

// DependencyEdge is an arrow from a service to one it depends on. Selecting it shows a remove button.
export function DependencyEdge({ id, data, selected, markerEnd, style, ...position }: EdgeProps<DependencyEdgeType>) {
  const [path, labelX, labelY] = getBezierPath(position);
  const { deleteElements } = useReactFlow();
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} interactionWidth={24} />
      {selected && data?.canRemove && (
        <EdgeLabelRenderer>
          <button
            type="button"
            aria-label="Remove connection"
            title="Remove connection"
            onClick={() => deleteElements({ edges: [{ id }] })}
            className="nodrag nopan absolute flex h-7 w-7 items-center justify-center rounded-full bg-down-strong text-base leading-none text-white shadow-md hover:bg-down-ink"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "all",
              zIndex: 1001, // React Flow raises a selected arrow to 1000, which would take the click
            }}
          >
            ×
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
