"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const PRIMARY = "hsl(250 90% 66%)";
const SUCCESS = "hsl(142 69% 48%)";
const DANGER = "hsl(0 72% 55%)";
const PIE_COLORS = [DANGER, "hsl(38 92% 55%)", PRIMARY, "hsl(280 85% 68%)", "hsl(200 90% 60%)", SUCCESS];

const tooltipStyle = {
  background: "hsl(240 8% 8%)",
  border: "1px solid hsl(240 5% 18%)",
  borderRadius: 8,
  fontSize: 12,
  color: "#fff",
};

export function RunsAreaChart({
  data,
}: {
  data: { date: string; success: number; failed: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="gSuccess" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={SUCCESS} stopOpacity={0.5} />
            <stop offset="100%" stopColor={SUCCESS} stopOpacity={0} />
          </linearGradient>
          <linearGradient id="gFailed" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={DANGER} stopOpacity={0.5} />
            <stop offset="100%" stopColor={DANGER} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(240 5% 15%)" vertical={false} />
        <XAxis dataKey="date" tick={{ fill: "hsl(240 5% 55%)", fontSize: 11 }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fill: "hsl(240 5% 55%)", fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} />
        <Area type="monotone" dataKey="success" stroke={SUCCESS} fill="url(#gSuccess)" strokeWidth={2} />
        <Area type="monotone" dataKey="failed" stroke={DANGER} fill="url(#gFailed)" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function CategoryPieChart({ data }: { data: { name: string; value: number }[] }) {
  if (!data.length) {
    return <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">No failures recorded 🎉</div>;
  }
  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3}>
          {data.map((_, i) => (
            <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} stroke="transparent" />
          ))}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function SuccessBarChart({ data }: { data: { name: string; rate: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(240 5% 15%)" vertical={false} />
        <XAxis dataKey="name" tick={{ fill: "hsl(240 5% 55%)", fontSize: 11 }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fill: "hsl(240 5% 55%)", fontSize: 11 }} tickLine={false} axisLine={false} domain={[0, 100]} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "hsl(240 5% 12%)" }} />
        <Bar dataKey="rate" fill={PRIMARY} radius={[6, 6, 0, 0]} maxBarSize={48} />
      </BarChart>
    </ResponsiveContainer>
  );
}
