import { ACCOUNT_TYPES } from '@/lib/labels'

export const OVERVIEW_SORTS = [
  'page_views',
  'unique_users',
  'last_seen',
  'reports',
  'emissions',
  'emissions_with_data_pct',
] as const

export interface OverviewQuery {
  from: string
  to: string
  q: string
  accountTypes: string[]
  organizationIds: string[]
  sort: string
  page: number
}

function listParam(value: string | null): string[] {
  return (value ?? '').split(',').map((item) => item.trim()).filter(Boolean)
}

export function readAccountTypes(value: string | null): string[] {
  const known = new Set<string>(ACCOUNT_TYPES)
  const seen = new Set<string>()
  const types: string[] = []
  for (const item of listParam(value)) {
    if (!known.has(item) || seen.has(item)) continue
    seen.add(item)
    types.push(item)
  }
  return types
}

export function readOverviewSort(value: string | null): string {
  return OVERVIEW_SORTS.includes(value as (typeof OVERVIEW_SORTS)[number]) ? String(value) : 'page_views'
}

export function readOverviewPage(value: string | null): number {
  const page = Number(value)
  return Number.isInteger(page) && page > 0 ? page : 1
}

export function readOverviewQuery(params: { get(name: string): string | null }, fallback: { from: string; to: string }): OverviewQuery {
  return {
    from: params.get('from') || fallback.from,
    to: params.get('to') || fallback.to,
    q: (params.get('q') ?? '').trim(),
    accountTypes: readAccountTypes(params.get('account_types')),
    organizationIds: listParam(params.get('organization_ids')),
    sort: readOverviewSort(params.get('sort')),
    page: readOverviewPage(params.get('page')),
  }
}

export function overviewQueryString(query: OverviewQuery): string {
  const params = new URLSearchParams()
  params.set('from', query.from)
  params.set('to', query.to)
  if (query.q) params.set('q', query.q)
  if (query.accountTypes.length) params.set('account_types', query.accountTypes.join(','))
  if (query.organizationIds.length) params.set('organization_ids', query.organizationIds.join(','))
  if (query.sort !== 'page_views') params.set('sort', query.sort)
  if (query.page > 1) params.set('page', String(query.page))
  return params.toString()
}

export function safeNextPath(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/'
  try {
    const url = new URL(value, 'http://local')
    if (url.origin !== 'http://local') return '/'
    if (url.pathname.startsWith('/login') || url.pathname.startsWith('/api')) return '/'
    return `${url.pathname}${url.search}`
  } catch {
    return '/'
  }
}
