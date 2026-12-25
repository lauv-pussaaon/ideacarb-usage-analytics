'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  ListSubheader,
  Paper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { Apartment, CalendarMonth, FileDownload, PersonOutline, Search, Visibility } from '@mui/icons-material'
import { DataGrid, type GridColDef, type GridPaginationModel, type GridSortModel } from '@mui/x-data-grid'
import { getUsageOverview } from '@/lib/api'
import { downloadAnalyticsExport } from '@/lib/download'
import { formatDateTime } from '@/lib/datetime'
import { ACCOUNT_TYPES, accountTypeColor, accountTypeLabel } from '@/lib/labels'
import { OVERVIEW_SORTS, overviewQueryString, readOverviewQuery } from '@/lib/overview-query'
import { codeBadgeSx, dataGridPaperSx, dataGridProps, dataGridSx, pageShellSx, pageTitleSx, quietChipSx } from '@/lib/ui'
import { FOREST } from '@/theme/tokens'
import type { UsageOverview } from '@/types/analytics'
import UsageChart from '@/components/UsageChart'
import Sparkline from '@/components/Sparkline'

type Preset = 'today' | '7' | '30' | 'custom'

function localDate(offsetDays = 0): string {
  const date = new Date()
  date.setDate(date.getDate() - offsetDays)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function shareLabel(active: number, total: number): string {
  if (total <= 0) return '0%'
  const rounded = Math.round((active / total) * 10000) / 100
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2)
  return `${text}%`
}

function presetLabel(preset: Preset, from: string, to: string): string {
  if (preset === 'today') return 'วันนี้'
  if (preset === '7') return '7 วัน'
  if (preset === '30') return '30 วัน'
  return `${from} – ${to}`
}

function presetFromRange(from: string, to: string): Preset {
  const today = localDate(0)
  if (from === today && to === today) return 'today'
  if (from === localDate(6) && to === today) return '7'
  if (from === localDate(29) && to === today) return '30'
  return 'custom'
}

function rangeFor(preset: Preset, customFrom: string, customTo: string): { from: string; to: string } {
  const today = localDate(0)
  if (preset === 'today') return { from: today, to: today }
  if (preset === '7') return { from: localDate(6), to: today }
  if (preset === '30') return { from: localDate(29), to: today }
  return { from: customFrom, to: customTo }
}

export default function AnalyticsPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initial = readOverviewQuery(searchParams, { from: localDate(6), to: localDate(0) })
  const [preset, setPreset] = useState<Preset>(searchParams.get('from') && searchParams.get('to') ? presetFromRange(initial.from, initial.to) : '7')
  const [customFrom, setCustomFrom] = useState(initial.from)
  const [customTo, setCustomTo] = useState(initial.to)
  const [accountTypes, setAccountTypes] = useState<string[]>(initial.accountTypes)
  const [organizationIds, setOrganizationIds] = useState<string[]>(initial.organizationIds)
  const [search, setSearch] = useState(initial.q)
  const [appliedSearch, setAppliedSearch] = useState(initial.q)
  const [page, setPage] = useState(initial.page)
  const [sort, setSort] = useState(initial.sort)
  const [data, setData] = useState<UsageOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const range = rangeFor(preset, customFrom, customTo)
  const appliedSearchRef = useRef(appliedSearch)
  const share = overviewQueryString({
    from: range.from,
    to: range.to,
    q: appliedSearch,
    accountTypes,
    organizationIds,
    sort,
    page,
  })

  useEffect(() => {
    const handle = setTimeout(() => {
      const next = search.trim()
      if (next === appliedSearchRef.current) return
      appliedSearchRef.current = next
      setAppliedSearch(next)
      setPage(1)
    }, 300)
    return () => clearTimeout(handle)
  }, [search])

  useEffect(() => {
    const current = overviewQueryString(readOverviewQuery(searchParams, { from: '', to: '' }))
    if (share !== current) router.replace(`/?${share}`, { scroll: false })
  }, [share, router, searchParams])

  useEffect(() => {
    let cancelled = false
    const query = new URLSearchParams({
      from: range.from,
      to: range.to,
      sort,
      page: String(page),
      page_size: '25',
    })
    if (accountTypes.length) query.set('account_types', accountTypes.join(','))
    if (organizationIds.length) query.set('organization_ids', organizationIds.join(','))
    if (appliedSearch) query.set('q', appliedSearch)

    setLoading(true)
    getUsageOverview(query)
      .then((payload) => {
        if (!cancelled) {
          setData(payload)
          setError(null)
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [range.from, range.to, accountTypes, organizationIds, appliedSearch, page, sort])

  const columns = useMemo<GridColDef[]>(() => [
    {
      field: 'name',
      headerName: 'ลูกค้า',
      flex: 1.6,
      minWidth: 280,
      sortable: false,
      renderCell: (params) => (
        <Typography
          title={params.row.name}
          sx={{
            fontWeight: 600,
            fontSize: '0.8125rem',
            lineHeight: 1.4,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {params.row.name}
        </Typography>
      ),
    },
    {
      field: 'code',
      headerName: 'รหัส',
      flex: 0.7,
      minWidth: 160,
      sortable: false,
      renderCell: (params) => <Chip label={params.row.code} sx={codeBadgeSx} />,
    },
    {
      field: 'account_type',
      headerName: 'ประเภท',
      flex: 0.8,
      minWidth: 170,
      sortable: false,
      renderCell: (params) => {
        const color = accountTypeColor(params.row.account_type)
        return (
          <Chip
            label={accountTypeLabel(params.row.account_type)}
            sx={{ ...quietChipSx, height: 36, color, bgcolor: `${color}22`, border: 'none' }}
          />
        )
      },
    },
    { field: 'unique_users', headerName: 'ผู้ใช้ไม่นับซ้ำ', flex: 0.8, minWidth: 190, type: 'number' },
    { field: 'page_views', headerName: 'เข้าใช้แพลตฟอร์ม', flex: 0.9, minWidth: 230, type: 'number' },
    { field: 'reports', headerName: 'รายงานทั้งหมด', flex: 0.7, minWidth: 160, type: 'number' },
    { field: 'emissions', headerName: 'รายการปล่อยก๊าซ', flex: 0.8, minWidth: 180, type: 'number' },
    {
      field: 'emissions_with_data_pct',
      headerName: 'รายการที่มีข้อมูล',
      flex: 0.8,
      minWidth: 180,
      type: 'number',
      valueFormatter: (value) => `${Number(value ?? 0)}%`,
    },
    {
      field: 'last_seen',
      headerName: 'เห็นล่าสุด',
      flex: 0.9,
      minWidth: 200,
      valueFormatter: (value) => (value ? formatDateTime(String(value)) : '—'),
    },
    {
      field: 'sparkline',
      headerName: '7 วันล่าสุด',
      flex: 0.7,
      minWidth: 160,
      sortable: false,
      renderCell: (params) => <Sparkline values={params.row.sparkline ?? []} />,
    },
    {
      field: 'detail',
      headerName: '',
      flex: 0.7,
      minWidth: 170,
      sortable: false,
      renderCell: (params) => (
        <Button
          size="small"
          startIcon={<Visibility />}
          onClick={(event) => {
            event.stopPropagation()
            router.push(`/clients/${params.row.organization_id}?${share}`)
          }}
          sx={{ color: FOREST, fontWeight: 700 }}
        >
          ดูเพิ่มเติม
        </Button>
      ),
    },
  ], [router, share])

  const selectedClients = (data?.directory ?? []).filter((entry) => organizationIds.includes(entry.organization_id))
  const clientCount = data?.kpis.client_count ?? 0
  const activeClients = data?.kpis.active_clients ?? 0

  async function exportExcel() {
    setExporting(true)
    const query = new URLSearchParams({
      from: range.from,
      to: range.to,
      sort,
    })
    if (accountTypes.length) query.set('account_types', accountTypes.join(','))
    if (organizationIds.length) query.set('organization_ids', organizationIds.join(','))
    if (appliedSearch) query.set('q', appliedSearch)
    try {
      await downloadAnalyticsExport(`/api/analytics/export?${query.toString()}`)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งออก Excel ไม่สำเร็จ')
    } finally {
      setExporting(false)
    }
  }

  const fieldSx = {
    bgcolor: '#fff',
    borderRadius: 2,
    '& .MuiOutlinedInput-root': { borderRadius: 2, bgcolor: '#fff' },
  }

  return (
    <Box sx={pageShellSx}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2.5 }}>
        <Typography variant="h4" sx={{ ...pageTitleSx, color: FOREST }}>วิเคราะห์การใช้งานลูกค้า</Typography>
        <Button
          variant="contained"
          startIcon={exporting ? <CircularProgress size={16} color="inherit" /> : <FileDownload />}
          disabled={loading || exporting}
          onClick={() => { void exportExcel() }}
          sx={{ flexShrink: 0, bgcolor: FOREST, borderRadius: 2, px: 2, boxShadow: 'none', '&:hover': { bgcolor: '#0e4d3c' } }}
        >
          ส่งออก Excel
        </Button>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Paper elevation={0} sx={{ p: 2, mb: 2.5, width: '100%', bgcolor: '#f3f6f4', border: '1px solid #e6eee9', borderRadius: 3 }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, alignItems: 'center' }}>
            <CalendarMonth sx={{ fontSize: 18, color: 'text.secondary' }} />
            <Typography sx={{ color: 'text.secondary', fontWeight: 600 }}>ช่วงเวลา</Typography>
            <ToggleButtonGroup
              exclusive
              value={preset}
              onChange={(_event, value: Preset | null) => {
                if (!value) return
                setPreset(value)
                setPage(1)
              }}
              sx={{
                gap: 0.5,
                '& .MuiToggleButtonGroup-grouped': {
                  border: 0,
                  borderRadius: '999px !important',
                  px: 1.5,
                  py: 0.4,
                  textTransform: 'none',
                  color: 'text.secondary',
                },
                '& .MuiToggleButton-root.Mui-selected': {
                  bgcolor: '#fff',
                  color: FOREST,
                  fontWeight: 700,
                  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
                  '&:hover': { bgcolor: '#fff' },
                },
              }}
            >
              <ToggleButton value="today">วันนี้</ToggleButton>
              <ToggleButton value="7">7 วัน</ToggleButton>
              <ToggleButton value="30">30 วัน</ToggleButton>
              <ToggleButton value="custom">กำหนดเอง</ToggleButton>
            </ToggleButtonGroup>
            {preset === 'custom' && (
              <>
                <TextField type="date" size="small" value={customFrom} onChange={(event) => { setCustomFrom(event.target.value); setPage(1) }} sx={fieldSx} />
                <TextField type="date" size="small" value={customTo} onChange={(event) => { setCustomTo(event.target.value); setPage(1) }} sx={fieldSx} />
              </>
            )}
          </Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, alignItems: 'center', flex: '1 1 420px', maxWidth: '100%', justifyContent: 'flex-end' }}>
          <Autocomplete
            multiple
            options={data?.directory ?? []}
            value={selectedClients}
            getOptionLabel={(option) => `${option.name} (${option.code})`}
            isOptionEqualToValue={(option, value) => option.organization_id === value.organization_id}
            groupBy={(option) => option.page_views > 0 ? 'มีการใช้งานในช่วงที่เลือก' : 'ไม่มีการใช้งานในช่วงที่เลือก'}
            componentsProps={{
              popper: {
                placement: 'bottom-start',
                sx: { width: 'auto !important', minWidth: 'min(760px, calc(100vw - 32px))' },
              },
            }}
            renderGroup={(params) => {
              const active = params.group === 'มีการใช้งานในช่วงที่เลือก'
              return (
                <li key={params.key}>
                  <ListSubheader
                    component="div"
                    sx={{
                      fontSize: '0.8125rem',
                      fontWeight: 700,
                      lineHeight: 1.4,
                      whiteSpace: 'nowrap',
                      color: active ? '#047857' : '#475569',
                      bgcolor: active ? '#d1fae5' : '#e2e8f0',
                    }}
                  >
                    {params.group}
                  </ListSubheader>
                  <ul style={{ padding: 0 }}>{params.children}</ul>
                </li>
              )
            }}
            renderOption={(props, option) => (
              <li {...props}>
                <Box sx={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: 2, minWidth: 0 }}>
                  <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {option.name} ({option.code})
                  </Box>
                  <Typography component="span" color="text.secondary" sx={{ flexShrink: 0 }}>
                    {option.page_views.toLocaleString('en-US')}
                  </Typography>
                </Box>
              </li>
            )}
            onChange={(_event, value) => {
              setOrganizationIds(value.map((entry) => entry.organization_id))
              setPage(1)
            }}
            sx={{
              minWidth: 220,
              flex: '1 1 220px',
              ...fieldSx,
              '& .MuiChip-root': {
                height: 24,
                fontSize: '0.75rem',
                fontWeight: 600,
              },
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                size="small"
                placeholder={selectedClients.length === 0 ? 'ลูกค้าทั้งหมด' : ''}
                InputProps={{
                  ...params.InputProps,
                  startAdornment: (
                    <>
                      <Apartment sx={{ color: 'text.secondary', fontSize: 18, mr: 0.5 }} />
                      {params.InputProps.startAdornment}
                    </>
                  ),
                }}
              />
            )}
          />
          <TextField
            size="small"
            placeholder="ค้นหา"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            sx={{ ...fieldSx, minWidth: 180, flex: '1 1 180px' }}
            InputProps={{
              startAdornment: <Search sx={{ color: 'text.secondary', fontSize: 18, mr: 0.75 }} />,
            }}
          />
          </Box>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
          <Typography sx={{ color: 'text.secondary', fontWeight: 600, mr: 0.5 }}>กลุ่มประเภท</Typography>
          <Chip
            label="ทั้งหมด"
            variant="outlined"
            onClick={() => { setAccountTypes([]); setPage(1) }}
            sx={{
              ...quietChipSx,
              bgcolor: '#fff',
              borderColor: accountTypes.length === 0 ? FOREST : '#e2e8f0',
              color: accountTypes.length === 0 ? FOREST : '#475569',
            }}
          />
          {ACCOUNT_TYPES.map((value) => {
            const selected = accountTypes.includes(value)
            return (
              <Chip
                key={value}
                label={accountTypeLabel(value)}
                variant="outlined"
                onClick={() => {
                  setAccountTypes((current) => selected ? current.filter((item) => item !== value) : [...current, value])
                  setPage(1)
                }}
                sx={{
                  ...quietChipSx,
                  bgcolor: '#fff',
                  borderColor: selected ? FOREST : '#e2e8f0',
                  color: selected ? FOREST : '#475569',
                }}
              />
            )
          })}
        </Box>
      </Paper>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2, mb: 2.5 }}>
        <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, bgcolor: FOREST, color: '#fff', display: 'flex', justifyContent: 'space-between', gap: 2, minHeight: 148 }}>
          <Box>
            <Typography sx={{ fontWeight: 600, opacity: 0.9 }}>เข้าใช้แพลตฟอร์ม</Typography>
            <Typography sx={{ fontWeight: 700, fontSize: '2.5rem', lineHeight: 1.1, my: 1 }}>
              {loading && !data ? '—' : Number(data?.kpis.page_views ?? 0).toLocaleString('en-US')}
              <Box component="span" sx={{ fontSize: '1rem', fontWeight: 600, ml: 0.75 }}>ครั้ง</Box>
            </Typography>
            <Typography sx={{ fontSize: '0.8125rem', opacity: 0.85 }}>รวมทุกหน้าของลูกค้าในกลุ่ม</Typography>
          </Box>
          <EyeMark />
        </Paper>
        <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid #e6eee9', display: 'flex', justifyContent: 'space-between', gap: 2 }}>
          <Box>
            <Typography sx={{ fontWeight: 700, color: FOREST }}>ลูกค้าที่ใช้งาน</Typography>
            <Typography sx={{ fontWeight: 700, fontSize: '2.5rem', lineHeight: 1.1, my: 1, color: '#0f172a' }}>
              {loading && !data ? '—' : activeClients.toLocaleString('en-US')}
              <Box component="span" sx={{ fontSize: '1rem', fontWeight: 600, color: 'text.secondary', ml: 0.75 }}>
                จาก {clientCount.toLocaleString('en-US')} ลูกค้า
              </Box>
            </Typography>
            <Typography sx={{ fontSize: '0.8125rem', color: 'text.secondary' }}>
              คิดเป็น {shareLabel(activeClients, clientCount)} ของลูกค้าในกลุ่ม
            </Typography>
          </Box>
          <DotField />
        </Paper>
        <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid #e6eee9', display: 'flex', justifyContent: 'space-between', gap: 2 }}>
          <Box>
            <Typography sx={{ fontWeight: 700, color: FOREST }}>ผู้ใช้ไม่นับซ้ำ</Typography>
            <Typography sx={{ fontWeight: 700, fontSize: '2.5rem', lineHeight: 1.1, my: 1, color: '#0f172a' }}>
              {loading && !data ? '—' : Number(data?.kpis.unique_users ?? 0).toLocaleString('en-US')}
              <Box component="span" sx={{ fontSize: '1rem', fontWeight: 600, color: 'text.secondary', ml: 0.75 }}>คน</Box>
            </Typography>
            <Typography sx={{ fontSize: '0.8125rem', color: 'text.secondary' }}>ผู้ใช้ที่เข้าสู่ระบบ</Typography>
          </Box>
          <Box sx={{ width: 56, height: 56, borderRadius: '50%', bgcolor: '#f3f6f4', display: 'grid', placeItems: 'center', alignSelf: 'center', flexShrink: 0 }}>
            <PersonOutline sx={{ color: '#94a3b8', fontSize: 30 }} />
          </Box>
        </Paper>
      </Box>

      <Paper elevation={0} sx={{ p: 2.5, mb: 2.5, width: '100%', borderRadius: 3, border: '1px solid #e6eee9' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
          <Typography variant="h6" sx={{ color: FOREST }}>การใช้งานรายวัน</Typography>
          <Typography sx={{ color: 'text.secondary', fontSize: '0.8125rem' }}>{presetLabel(preset, range.from, range.to)}</Typography>
        </Box>
        {loading && !data ? <CircularProgress size={28} /> : data?.series.length ? <UsageChart series={data.series} /> : <Alert severity="info">ไม่มีข้อมูลในช่วงนี้</Alert>}
      </Paper>

      <Paper elevation={0} sx={dataGridPaperSx}>
        <DataGrid
          {...dataGridProps}
          rows={data?.clients.rows ?? []}
          columns={columns}
          getRowId={(row) => row.organization_id}
          loading={loading}
          rowCount={data?.clients.total ?? 0}
          paginationMode="server"
          sortingMode="server"
          paginationModel={{ page: page - 1, pageSize: 25 }}
          onPaginationModelChange={(model: GridPaginationModel) => setPage(model.page + 1)}
          sortModel={[{ field: sort, sort: 'desc' }]}
          onSortModelChange={(model: GridSortModel) => {
            const field = model[0]?.field
            if (field && OVERVIEW_SORTS.includes(field as (typeof OVERVIEW_SORTS)[number])) {
              setSort(field)
              setPage(1)
            }
          }}
          pageSizeOptions={[25]}
          disableRowSelectionOnClick
          onRowClick={(params) => {
            router.push(`/clients/${params.row.organization_id}?${share}`)
          }}
          getRowClassName={(params) => (params.row.page_views === 0 ? 'quiet-row' : '')}
          sx={{ ...dataGridSx, '& .MuiDataGrid-row': { cursor: 'pointer' } }}
          localeText={{
            noRowsLabel: 'ไม่มีข้อมูลในช่วงนี้',
            paginationDisplayedRows: ({ from, to, count }) => `แสดง ${from}–${to} จาก ${count}`,
          }}
        />
      </Paper>
    </Box>
  )
}

function EyeMark() {
  return (
    <Box component="svg" viewBox="0 0 140 80" sx={{ width: 132, height: 76, alignSelf: 'center', flexShrink: 0 }}>
      <ellipse cx="70" cy="40" rx="52" ry="28" fill="none" stroke="#b7dccb" strokeWidth="3" />
      <circle cx="70" cy="40" r="16" fill="none" stroke="#d5efe4" strokeWidth="3" />
      <circle cx="70" cy="40" r="7" fill="#d5efe4" />
    </Box>
  )
}

function DotField() {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(8, 6px)', gap: '7px', alignSelf: 'center', flexShrink: 0 }}>
      {Array.from({ length: 40 }, (_, index) => (
        <Box
          key={index}
          sx={{
            width: 5,
            height: 5,
            borderRadius: '50%',
            bgcolor: index === 10 ? FOREST : '#d7dfdb',
          }}
        />
      ))}
    </Box>
  )
}
