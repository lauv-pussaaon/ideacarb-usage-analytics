import { NextResponse } from 'next/server'
import { apiErrorResponse, readAnalytics } from '@/lib/fleet'
import type { ClientStructure } from '@/types/analytics'

export async function GET(
  _request: Request,
  context: { params: Promise<{ organizationId: string }> }
) {
  const { organizationId } = await context.params
  try {
    const data = await readAnalytics<ClientStructure>(
      `/v1/usage/clients/${encodeURIComponent(organizationId)}/structure`
    )
    return NextResponse.json(data)
  } catch (error) {
    const { message, status } = apiErrorResponse(error)
    return NextResponse.json({ error: message }, { status })
  }
}
