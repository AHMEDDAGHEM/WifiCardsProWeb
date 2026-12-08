'use client'

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const PALETTE = ['#0e5e52', '#d9a21b', '#5ec4b0', '#0ea5e9', '#8b5cf6', '#f43f5e']

export function TrafficAreaChart({
  data,
  dataKeyA = 'downloadMbps',
  nameA = 'التحميل (Mbps)',
  dataKeyB = 'uploadMbps',
  nameB = 'الرفع (Mbps)',
}: {
  data: Array<Record<string, unknown>>
  dataKeyA?: string
  nameA?: string
  dataKeyB?: string
  nameB?: string
}) {
  return (
    <div className="h-64 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="gradPrimary" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0e5e52" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#0e5e52" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="gradAccent" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#d9a21b" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#d9a21b" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(14,94,82,0.1)" />
          <XAxis dataKey="timeLabel" tick={{ fontSize: 11, fill: '#4a635d' }} />
          <YAxis tick={{ fontSize: 11, fill: '#4a635d' }} />
          <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid rgba(14,94,82,0.15)', fontSize: 12 }} />
          <Area type="monotone" dataKey={dataKeyA} name={nameA} stroke="#0e5e52" strokeWidth={2.2} fill="url(#gradPrimary)" />
          <Area type="monotone" dataKey={dataKeyB} name={nameB} stroke="#d9a21b" strokeWidth={2} fill="url(#gradAccent)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function SimpleBarChart({
  data,
  xKey,
  yKey,
  yName,
  color = '#0e5e52',
}: {
  data: Array<Record<string, unknown>>
  xKey: string
  yKey: string
  yName: string
  color?: string
}) {
  return (
    <div className="h-64 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(14,94,82,0.1)" />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#4a635d' }} />
          <YAxis tick={{ fontSize: 11, fill: '#4a635d' }} />
          <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid rgba(14,94,82,0.15)', fontSize: 12 }} />
          <Bar dataKey={yKey} name={yName} fill={color} radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ShareDonutChart({ data }: { data: Array<{ name: string; value: number }> }) {
  return (
    <div className="h-60 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={84} paddingAngle={3}>
            {data.map((_, idx) => (
              <Cell key={idx} fill={PALETTE[idx % PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid rgba(14,94,82,0.15)', fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}
