'use client'

import { Box, Typography } from '@mui/material'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import { FOREST } from '@/theme/tokens'
import type { UsageSeriesPoint } from '@/types/analytics'

const STROKE = '#1c8a68'
const PLOT_LEFT = 48
const RIGHT = 8

function DayDot({
  cx,
  cy,
  value,
  payload,
  peakValue,
}: {
  cx?: number
  cy?: number
  index?: number
  value?: number
  payload?: { page_views?: number }
  peakValue: number
}) {
  if (cx == null || cy == null) return null
  const raw = payload?.page_views ?? (Array.isArray(value) ? value[1] : value) ?? 0
  const views = Number(raw)
  const peak = peakValue > 0 && views === peakValue
  return (
    <g>
      {peak ? (
        <g>
          <rect x={cx - 22} y={cy - 36} width={44} height={24} rx={12} fill="#e7f6ef" />
          <text x={cx} y={cy - 19} textAnchor="middle" fill={FOREST} fontSize={18} fontWeight={700}>
            {views}
          </text>
        </g>
      ) : null}
      <circle cx={cx} cy={cy} r={4} fill="#fff" stroke={STROKE} strokeWidth={2} />
    </g>
  )
}

export default function UsageChart({ series }: { series: UsageSeriesPoint[] }) {
  const peak = Math.max(...series.map((point) => point.page_views), 0)
  const rows = series.map((point, index) => ({
    ...point,
    label: `วันที่ ${index + 1}`,
  }))
  const tickInterval = rows.length > 12 ? Math.ceil(rows.length / 8) - 1 : 0

  return (
    <Box>
      <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary', mb: 0.5 }}>
        เข้าใช้แพลตฟอร์ม (ครั้ง)
      </Typography>
      <Box sx={{ width: '100%', height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 28, right: RIGHT, left: 4, bottom: 0 }}>
            <defs>
              <linearGradient id="usage-views" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={STROKE} stopOpacity={0.35} />
                <stop offset="100%" stopColor={STROKE} stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#e6eee9" vertical={false} />
            <XAxis
              dataKey="label"
              interval={tickInterval}
              tick={{ fill: '#64748b', fontSize: 18 }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              width={PLOT_LEFT - 4}
              tick={{ fill: '#64748b', fontSize: 18 }}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              domain={[0, (max: number) => Math.max(4, Math.ceil(max * 1.2))]}
            />
            <Area
              type="monotone"
              dataKey="page_views"
              stroke={STROKE}
              strokeWidth={2.5}
              fill="url(#usage-views)"
              dot={(props) => <DayDot {...props} peakValue={peak} />}
              activeDot={{ r: 5, fill: '#fff', stroke: STROKE, strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </Box>
      <Box sx={{ mt: 0.5 }}>
        <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary', mb: 0.25 }}>ผู้ใช้ไม่นับซ้ำ (คน)</Typography>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))`,
            pl: `${PLOT_LEFT}px`,
            pr: `${RIGHT}px`,
          }}
        >
          {rows.map((point) => (
            <Typography key={point.date} sx={{ textAlign: 'center', fontSize: '0.75rem', color: 'text.secondary' }}>
              {point.unique_users}
            </Typography>
          ))}
        </Box>
      </Box>
    </Box>
  )
}
