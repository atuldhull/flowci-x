"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  GitBranch, Package, Hammer, FlaskConical, SearchCheck, ShieldCheck,
  Rocket, Bell, Terminal,
} from "lucide-react";
import { NODE_META, type NodeType } from "@/lib/constants";

const ICONS: Record<string, React.ElementType> = {
  GitBranch, Package, Hammer, FlaskConical, SearchCheck, ShieldCheck, Rocket, Bell, Terminal,
};

export function FlowNodeComponent({ data, selected }: NodeProps) {
  const type = (data as { type: NodeType }).type;
  const label = (data as { label: string }).label;
  const meta = NODE_META[type] ?? NODE_META.custom;
  const Icon = ICONS[meta.icon] ?? Terminal;

  return (
    <div
      className="rounded-xl border bg-card px-4 py-3 shadow-lg transition-all"
      style={{
        borderColor: selected ? meta.color : "hsl(240 5% 18%)",
        boxShadow: selected ? `0 0 0 2px ${meta.color}55` : undefined,
        minWidth: 150,
      }}
    >
      {type !== "trigger" && (
        <Handle type="target" position={Position.Left} style={{ background: meta.color, width: 8, height: 8 }} />
      )}
      <div className="flex items-center gap-2">
        <div
          className="flex size-7 items-center justify-center rounded-md"
          style={{ background: `${meta.color}22`, color: meta.color }}
        >
          <Icon className="size-4" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-medium">{label}</div>
          <div className="text-[10px] text-muted-foreground">{meta.description}</div>
        </div>
      </div>
      <Handle type="source" position={Position.Right} style={{ background: meta.color, width: 8, height: 8 }} />
    </div>
  );
}
