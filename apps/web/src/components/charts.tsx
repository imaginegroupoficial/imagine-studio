import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { compacto, numero } from '@/lib/utils'

const eixo = { stroke: '#5A6078', fontSize: 11, tickLine: false, axisLine: false }

function Dica({ active, payload, label, formatLabel }: { active?: boolean; payload?: { value: number; name: string; color: string }[]; label?: string; formatLabel?: (l: string) => string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-xs shadow-xl">
      <div className="mb-1 text-ink-muted">{formatLabel ? formatLabel(label!) : label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: p.color }} /><span className="font-semibold">{numero(p.value)}</span><span className="text-ink-muted">{p.name}</span></div>
      ))}
    </div>
  )
}

export function GraficoArea({ data, x, y, nome, formatX, altura = 260 }: { data: Record<string, unknown>[]; x: string; y: string; nome: string; formatX?: (v: string) => string; altura?: number }) {
  return (
    <ResponsiveContainer width="100%" height={altura}>
      <AreaChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id={`g-${y}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B9FFE" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#7861FE" stopOpacity={0} />
          </linearGradient>
          <linearGradient id={`s-${y}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#00D4FF" /><stop offset="100%" stopColor="#7861FE" />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#1E2233" vertical={false} />
        <XAxis dataKey={x} {...eixo} tickFormatter={formatX} minTickGap={24} />
        <YAxis {...eixo} tickFormatter={(v) => compacto(v)} width={48} domain={['auto', 'auto']} />
        <Tooltip content={<Dica formatLabel={formatX} />} cursor={{ stroke: '#2A2F45' }} />
        <Area type="monotone" dataKey={y} name={nome} stroke={`url(#s-${y})`} strokeWidth={2.5} fill={`url(#g-${y})`} dot={false} activeDot={{ r: 4, fill: '#3B9FFE' }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function GraficoBarras({ data, x, series, formatX, altura = 260, horizontal }: {
  data: Record<string, unknown>[]; x: string; series: { key: string; nome: string; cor: string }[]; formatX?: (v: string) => string; altura?: number; horizontal?: boolean
}) {
  return (
    <ResponsiveContainer width="100%" height={altura}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 10, right: 8, left: horizontal ? 8 : -12, bottom: 0 }} barGap={2}>
        <CartesianGrid stroke="#1E2233" vertical={!!horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" {...eixo} tickFormatter={(v) => compacto(v)} />
            <YAxis type="category" dataKey={x} {...eixo} width={90} />
          </>
        ) : (
          <>
            <XAxis dataKey={x} {...eixo} tickFormatter={formatX} minTickGap={16} />
            <YAxis {...eixo} tickFormatter={(v) => compacto(v)} width={48} />
          </>
        )}
        <Tooltip content={<Dica formatLabel={formatX} />} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
        {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.nome} fill={s.cor} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={28} />)}
      </BarChart>
    </ResponsiveContainer>
  )
}
