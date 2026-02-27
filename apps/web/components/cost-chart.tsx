"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type CostChartProps = {
  data: Array<{
    date: string;
    actualCost: number;
    amortizedCost: number;
    groupValue: string;
  }>;
};

export function CostChart({ data }: CostChartProps) {
  return (
    <div style={{ width: "100%", height: 420 }}>
      <ResponsiveContainer>
        <AreaChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" />
          <YAxis />
          <Tooltip />
          <Area type="monotone" dataKey="actualCost" stroke="#ad1457" fill="#f8bbd0" name="Actual" />
          <Area
            type="monotone"
            dataKey="amortizedCost"
            stroke="#1565c0"
            fill="#bbdefb"
            name="Amortized"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
