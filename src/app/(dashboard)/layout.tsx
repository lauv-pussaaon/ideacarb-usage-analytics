'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Box, Button, Divider, Typography } from '@mui/material'
import { ShowChart } from '@mui/icons-material'
import { FOREST } from '@/theme/tokens'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const overviewSelected = pathname === '/' || pathname.startsWith('/clients')

  async function logout() {
    await fetch('/api/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Box
        component="header"
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          px: { xs: 2, md: 3 },
          height: 64,
          bgcolor: 'background.paper',
          borderBottom: '1px solid',
          borderColor: 'divider',
          position: 'sticky',
          top: 0,
          zIndex: 10,
        }}
      >
        <Box
          sx={{
            width: 36,
            height: 36,
            borderRadius: 1.25,
            bgcolor: FOREST,
            color: '#fff',
            display: 'grid',
            placeItems: 'center',
            fontWeight: 700,
            fontSize: '0.8rem',
            flexShrink: 0,
          }}
        >
          IC
        </Box>
        <Typography sx={{ fontWeight: 700, fontSize: '1.05rem' }}>IdeaCarb</Typography>
        <Divider orientation="vertical" flexItem sx={{ my: 1.75, mx: 0.5 }} />
        <Button
          component={Link}
          href="/"
          startIcon={<ShowChart sx={{ fontSize: 18 }} />}
          sx={{
            color: overviewSelected ? FOREST : 'text.secondary',
            fontWeight: 700,
            minWidth: 0,
            px: 1,
          }}
        >
          ภาพรวม
        </Button>
        <Box sx={{ flexGrow: 1 }} />
        <Button onClick={logout} sx={{ color: 'text.secondary', fontWeight: 500 }}>
          ออกจากระบบ
        </Button>
      </Box>
      <Box component="main" sx={{ minWidth: 0 }}>
        <Suspense fallback={null}>{children}</Suspense>
      </Box>
    </Box>
  )
}
