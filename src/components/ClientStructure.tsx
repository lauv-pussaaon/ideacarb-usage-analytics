'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { Box, CircularProgress, MenuItem, Pagination, Paper, Select, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { Description } from '@mui/icons-material'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { REPORT_STATUSES, reportStatusLabel } from '@/lib/labels'
import { cardSx } from '@/lib/ui'
import { FOREST } from '@/theme/tokens'
import { formatDateTime } from '@/lib/datetime'
import type { ClientBusinessUnit, ClientReportRow, ClientScopeTotal, ClientStructure } from '@/types/analytics'

const SCOPES = [1, 2, 3, 4] as const
const REPORT_PAGE_SIZE = 5

function reportPage(reports: ClientReportRow[], status: string, page: number) {
  const filtered = status ? reports.filter((report) => report.status === status) : reports
  const pageCount = Math.max(1, Math.ceil(filtered.length / REPORT_PAGE_SIZE))
  const current = Math.min(page, pageCount)
  const start = (current - 1) * REPORT_PAGE_SIZE
  return {
    rows: filtered.slice(start, start + REPORT_PAGE_SIZE),
    total: filtered.length,
    pageCount,
    current,
    start,
  }
}

function formatTonnes(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

function scopeBars(scopes: ClientScopeTotal[], reportId: string) {
  const totals = new Map<number, number>()
  for (const row of scopes) {
    if (reportId && row.report_id !== reportId) continue
    if (!SCOPES.includes(row.scope as (typeof SCOPES)[number])) continue
    totals.set(row.scope, (totals.get(row.scope) ?? 0) + row.tco2e)
  }
  return SCOPES.map((scope) => ({
    scope: `Scope ${scope}`,
    tco2e: totals.get(scope) ?? 0,
  }))
}

type UnitNode = ClientBusinessUnit & { children: UnitNode[] }

function parentChainLoops(nodes: Map<string, UnitNode>, unitId: string, parentId: string): boolean {
  const seen = new Set<string>([unitId])
  let current: string | null | undefined = parentId
  while (current) {
    if (seen.has(current)) return true
    seen.add(current)
    current = nodes.get(current)?.parent_unit_id
  }
  return false
}

function unitTree(units: ClientBusinessUnit[]): UnitNode[] {
  const nodes = new Map<string, UnitNode>(units.map((unit) => [unit.unit_id, { ...unit, children: [] }]))
  const roots: UnitNode[] = []
  for (const node of nodes.values()) {
    const parent = node.parent_unit_id ? nodes.get(node.parent_unit_id) : undefined
    if (parent && parent.unit_id !== node.unit_id && !parentChainLoops(nodes, node.unit_id, parent.unit_id)) {
      parent.children.push(node)
    } else {
      roots.push(node)
    }
  }
  const sortNodes = (list: UnitNode[]) => {
    list.sort((a, b) => a.name.localeCompare(b.name, 'th'))
    list.forEach((item) => sortNodes(item.children))
  }
  sortNodes(roots)
  return roots
}

function UnitBranch({ node, depth }: { node: UnitNode; depth: number }) {
  return (
    <Box>
      <Typography
        variant="body2"
        sx={{ pl: depth * 2.5, py: 0.4, color: node.is_active ? 'text.primary' : 'text.disabled' }}
      >
        {node.name}
      </Typography>
      {node.children.map((child) => (
        <UnitBranch key={child.unit_id} node={child} depth={depth + 1} />
      ))}
    </Box>
  )
}

function CardShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper elevation={0} sx={{ ...cardSx, p: 2.5, minWidth: 0 }}>
      <Typography variant="h6" sx={{ mb: 1.5 }}>{title}</Typography>
      {children}
    </Paper>
  )
}

function EmptyNote({ text }: { text: string }) {
  return <Typography variant="body2" color="text.secondary">{text}</Typography>
}

function CountCard({ label, value, waiting }: { label: string; value: number; waiting: boolean }) {
  return (
    <Paper elevation={0} sx={{ ...cardSx, p: 2.5, minWidth: 0 }}>
      <Typography color="text.secondary">{label}</Typography>
      <Typography sx={{ fontWeight: 700, fontSize: '2.25rem', lineHeight: 1.2, mt: 1, color: FOREST }}>
        {waiting ? '—' : value.toLocaleString('en-US')}
      </Typography>
    </Paper>
  )
}

function FillRing({ withData, total }: { withData: number; total: number }) {
  const percent = total > 0 ? Math.round((withData / total) * 100) : 0
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      <Box sx={{ position: 'relative', width: 88, height: 88, flexShrink: 0 }}>
        <CircularProgress
          variant="determinate"
          value={100}
          size={88}
          thickness={4}
          sx={{ color: 'action.hover', position: 'absolute', left: 0, top: 0 }}
        />
        <CircularProgress variant="determinate" value={percent} size={88} thickness={4} sx={{ color: FOREST }} />
        <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
          <Typography sx={{ fontWeight: 700 }}>{`${percent}%`}</Typography>
        </Box>
      </Box>
      <Typography variant="body2" color="text.secondary">
        {`${withData.toLocaleString('en-US')} จาก ${total.toLocaleString('en-US')}`}
      </Typography>
    </Box>
  )
}

export default function ClientStructureCards({
  structure,
  loading,
}: {
  structure: ClientStructure | null
  loading: boolean
}) {
  const [reportId, setReportId] = useState('')
  const [reportStatus, setReportStatus] = useState('')
  const [reportPageIndex, setReportPageIndex] = useState(1)
  const reports = structure?.reports ?? []
  const counts = structure?.counts ?? { reports: 0, emissions: 0, emissions_with_data: 0 }
  const bars = useMemo(() => scopeBars(structure?.scopes ?? [], reportId), [structure, reportId])
  const tree = useMemo(() => unitTree(structure?.units ?? []), [structure])
  const listed = useMemo(
    () => reportPage(reports, reportStatus, reportPageIndex),
    [reports, reportStatus, reportPageIndex],
  )
  const waiting = loading && !structure
  const known = new Set<string>(REPORT_STATUSES)
  const statusOptions = [
    ...REPORT_STATUSES.filter((status) => reports.some((report) => report.status === status)),
    ...Array.from(new Set(reports.map((report) => report.status))).filter((status) => !known.has(status)),
  ]

  return (
    <Box sx={{ mb: 3 }}>
      {structure?.synced_at && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          {`ข้อมูลรายงานอัปเดต ${formatDateTime(structure.synced_at)}`}
        </Typography>
      )}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 2, mb: 2 }}>
        <CountCard label="รายงานทั้งหมด" value={counts.reports} waiting={waiting} />
        <CountCard label="รายการปล่อยก๊าซ" value={counts.emissions} waiting={waiting} />
        <Paper elevation={0} sx={{ ...cardSx, p: 2.5, minWidth: 0 }}>
          <Typography color="text.secondary" sx={{ mb: 1.5 }}>รายการที่มีข้อมูล</Typography>
          {waiting ? <CircularProgress size={28} /> : (
            <FillRing withData={counts.emissions_with_data} total={counts.emissions} />
          )}
        </Paper>
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <CardShell title="รายงานตามปี">
          {waiting ? <CircularProgress size={28} /> : reports.length === 0 ? <EmptyNote text="ยังไม่มีรายงาน" /> : (
            <>
              <Select
                size="small"
                value={reportStatus}
                onChange={(event) => {
                  setReportStatus(event.target.value)
                  setReportPageIndex(1)
                }}
                displayEmpty
                sx={{ mb: 2, minWidth: 220 }}
              >
                <MenuItem value="">ทุกสถานะ</MenuItem>
                {statusOptions.map((status) => (
                  <MenuItem key={status} value={status}>{reportStatusLabel(status)}</MenuItem>
                ))}
              </Select>
              {listed.total === 0 ? <EmptyNote text="ไม่มีรายงานในสถานะนี้" /> : (
                <Table size="small" sx={{ width: '100%' }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>ปี</TableCell>
                      <TableCell>รายงาน</TableCell>
                      <TableCell>หน่วยงาน</TableCell>
                      <TableCell>สถานะ</TableCell>
                      <TableCell>สร้างเมื่อ</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {listed.rows.map((report) => (
                      <TableRow key={report.report_id}>
                        <TableCell>{report.year}</TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Description fontSize="small" sx={{ color: FOREST, flexShrink: 0 }} />
                            <Typography variant="body2">{report.name}</Typography>
                          </Box>
                        </TableCell>
                        <TableCell>{report.business_unit_name}</TableCell>
                        <TableCell>{reportStatusLabel(report.status)}</TableCell>
                        <TableCell>{report.created_at ? formatDateTime(report.created_at) : '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mt: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  {listed.total === 0 ? '0 รายงาน' : `แสดง ${listed.start + 1}–${listed.start + listed.rows.length} จาก ${listed.total}`}
                </Typography>
                <Pagination
                  count={listed.pageCount}
                  page={listed.current}
                  onChange={(_event, next) => setReportPageIndex(next)}
                  shape="rounded"
                  color="primary"
                />
              </Box>
            </>
          )}
        </CardShell>
        <CardShell title="การปล่อยก๊าซตาม Scope">
          {waiting ? <CircularProgress size={28} /> : reports.length === 0 && (structure?.scopes.length ?? 0) === 0 ? <EmptyNote text="ยังไม่มีข้อมูลการปล่อยก๊าซ" /> : (
            <>
              <Select
                size="small"
                value={reportId}
                onChange={(event) => setReportId(event.target.value)}
                displayEmpty
                fullWidth
                sx={{ mb: 2 }}
              >
                <MenuItem value="">รายงานทั้งหมด</MenuItem>
                {reports.map((report) => (
                  <MenuItem key={report.report_id} value={report.report_id}>
                    {`${report.year} ${report.name}`}
                  </MenuItem>
                ))}
              </Select>
              <Box sx={{ width: '100%', height: 360 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bars} margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="scope" tick={{ fontSize: 14 }} />
                    <YAxis tick={{ fontSize: 14 }} width={72} />
                    <Tooltip formatter={(value) => [`${formatTonnes(Number(value))} tCO2e`, 'การปล่อยก๊าซ']} />
                    <Bar dataKey="tco2e" fill={FOREST} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </>
          )}
        </CardShell>
        <CardShell title="โครงสร้างหน่วยงาน">
          {waiting ? <CircularProgress size={28} /> : tree.length === 0 ? <EmptyNote text="ยังไม่มีหน่วยงาน" /> : (
            tree.map((node) => (
              <UnitBranch key={node.unit_id} node={node} depth={0} />
            ))
          )}
        </CardShell>
      </Box>
    </Box>
  )
}
