"use client";

import { useCallback, useMemo, useState } from "react";
import {
  ReactFlow, Background, Controls, MiniMap, addEdge, useNodesState,
  useEdgesState, type Connection, type Edge, type Node, BackgroundVariant,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { FlowNodeComponent } from "@/components/pipeline/flow-node";
import { buildDefaultGraph } from "@/lib/engine/pipeline-compiler";
import { NODE_TYPES, NODE_META, type NodeType } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { CodeBlock } from "@/components/code-block";
import { Badge } from "@/components/ui/badge";
import type { CompileResult } from "@/lib/types";
import { Workflow, Play, AlertTriangle, CheckCircle2, Plus, Loader2 } from "lucide-react";

const DEFAULT_STACK = {
  framework: "Next.js", language: "TypeScript", packageManager: "npm",
  runtime: "node-20", buildCommand: "npm run build", installCommand: "npm ci", testCommand: "npm test",
  deployTarget: "vercel",
};

const initial = buildDefaultGraph(DEFAULT_STACK);

export default function BuilderPage() {
  const nodeTypes = useMemo(() => ({ flowNode: FlowNodeComponent }), []);
  const [nodes, setNodes, onNodesChange] = useNodesState(initial.nodes as unknown as Node[]);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initial.edges as unknown as Edge[]);
  const [result, setResult] = useState<CompileResult | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [counter, setCounter] = useState(100);

  const onConnect = useCallback(
    (c: Connection) => setEdges((eds) => addEdge({ ...c, id: `e${Date.now()}` }, eds)),
    [setEdges],
  );

  const addNode = (type: NodeType) => {
    const id = `n_${type}_${counter}`;
    setCounter((c) => c + 1);
    setNodes((nds) => [
      ...nds,
      {
        id,
        type: "flowNode",
        position: { x: 250 + Math.random() * 300, y: 80 + Math.random() * 240 },
        data: { type, label: NODE_META[type].label },
      } as Node,
    ]);
  };

  const compile = async () => {
    setCompiling(true);
    try {
      const graph = {
        nodes: nodes.map((n) => ({ id: n.id, position: n.position, data: n.data })),
        edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target })),
      };
      const res = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph, stack: DEFAULT_STACK, workflowName: "FlowCI X Pipeline" }),
      });
      setResult(await res.json());
    } finally {
      setCompiling(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-6">
        <div className="flex items-center gap-2">
          <Workflow className="size-5 text-primary" />
          <span className="font-semibold">Pipeline Builder</span>
          <Badge variant="secondary">Next.js · npm</Badge>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-muted-foreground sm:inline">Add node:</span>
          {NODE_TYPES.filter((t) => t !== "trigger").map((t) => (
            <button
              key={t}
              onClick={() => addNode(t)}
              className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs transition-colors hover:border-primary/50 hover:bg-accent"
              style={{ color: NODE_META[t].color }}
            >
              <Plus className="size-3" /> {NODE_META[t].label}
            </button>
          ))}
          <Button size="sm" onClick={compile} disabled={compiling}>
            {compiling ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
            Compile
          </Button>
        </div>
      </div>

      {/* Canvas + output */}
      <div className="flex flex-1 overflow-hidden">
        <div className="relative flex-1">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            fitView
            colorMode="dark"
            defaultEdgeOptions={{ animated: true, style: { stroke: "hsl(250 90% 66%)", strokeWidth: 2 } }}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="hsl(240 5% 20%)" />
            <Controls className="!bg-card !border-border" />
            <MiniMap pannable zoomable className="!bg-card" nodeColor={(n) => NODE_META[(n.data as { type: NodeType }).type]?.color ?? "#888"} />
          </ReactFlow>
        </div>

        {/* Output panel */}
        <div className="w-[42%] max-w-xl shrink-0 overflow-y-auto border-l border-border p-4">
          {!result && (
            <div className="flex h-full flex-col items-center justify-center text-center text-sm text-muted-foreground">
              <Workflow className="mb-3 size-10 text-muted-foreground/40" />
              Drag between node handles to connect steps, then hit <strong className="mx-1 text-foreground">Compile</strong> to generate GitHub Actions YAML.
            </div>
          )}
          {result && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                {result.ok ? (
                  <Badge variant="success"><CheckCircle2 className="size-3" /> Valid pipeline</Badge>
                ) : (
                  <Badge variant="destructive"><AlertTriangle className="size-3" /> {result.errors.length} error(s)</Badge>
                )}
                <span className="text-xs text-muted-foreground">{result.order.length} jobs · topologically sorted</span>
              </div>

              {result.errors.map((e, i) => (
                <div key={i} className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
                  <AlertTriangle className="size-3.5 shrink-0" /> {e}
                </div>
              ))}
              {result.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-2 text-xs text-warning">
                  <AlertTriangle className="size-3.5 shrink-0" /> {w}
                </div>
              ))}

              {result.ok && <CodeBlock code={result.yaml} language="yaml" maxHeight={520} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
