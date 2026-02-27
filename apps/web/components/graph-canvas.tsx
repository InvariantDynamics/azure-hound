"use client";

import ReactFlow, { Background, Controls, MiniMap, type Edge, type Node } from "reactflow";
import "reactflow/dist/style.css";

type GraphCanvasProps = {
  nodes: Array<{
    id: string;
    label: string;
    type: string;
  }>;
  edges: Array<{
    id: string;
    from: string;
    to: string;
    type: string;
  }>;
};

export function GraphCanvas({ nodes, edges }: GraphCanvasProps) {
  const flowNodes: Node[] = nodes.map((node, index) => ({
    id: node.id,
    data: {
      label: `${node.label} (${node.type})`,
    },
    position: {
      x: (index % 5) * 250,
      y: Math.floor(index / 5) * 120,
    },
    style: {
      border: "1px solid rgba(32, 32, 36, 0.2)",
      borderRadius: 12,
      background: "#fff9ef",
      padding: 8,
    },
  }));

  const flowEdges: Edge[] = edges.map((edge) => ({
    id: edge.id,
    source: edge.from,
    target: edge.to,
    label: edge.type,
    animated: edge.type === "CONNECTED_TO",
  }));

  return (
    <div style={{ width: "100%", height: 640 }}>
      <ReactFlow nodes={flowNodes} edges={flowEdges} fitView>
        <MiniMap />
        <Controls />
        <Background gap={24} size={1} />
      </ReactFlow>
    </div>
  );
}
