'use client'

/**
 * usePreloadDoctorData
 *
 * Prefetches all shared doctor data into TanStack Query cache on layout mount.
 * This eliminates per-page loading spinners — when the doctor navigates to
 * calendar, available, history, or sectors, the data is already cached.
 *
 * Shared queries:
 * - doctor-available-shifts  → used by overview, available, calendar, sectors
 * - doctor-my-confirmations  → used by overview, available, calendar, history
 * - doctor-finance-summary   → used by overview
 *
 * A ref guards against duplicate fetches within the same session/token.
 */

import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getApiClient } from '@/lib/api'
import { useAuthStore } from '@/store/auth.store'

const DOCTOR_STALE_MS = 5 * 60 * 1000 // 5 min

export function usePreloadDoctorData() {
  const { isAuthenticated, accessToken } = useAuthStore()
  const queryClient = useQueryClient()
  const lastTokenRef = useRef<string | null>(null)

  useEffect(() => {
    if (!isAuthenticated || !accessToken) return
    if (lastTokenRef.current === accessToken) return

    lastTokenRef.current = accessToken

    const api = getApiClient()

    void Promise.allSettled([
      // ── Available shifts (used by 4 doctor pages) ───────────────────────
      queryClient.prefetchQuery({
        queryKey: ['doctor-available-shifts'],
        staleTime: DOCTOR_STALE_MS,
        queryFn: () => api.get('confirmations/available').json(),
      }),

      // ── My confirmations (used by 4 doctor pages) ──────────────────────
      queryClient.prefetchQuery({
        queryKey: ['doctor-my-confirmations'],
        staleTime: DOCTOR_STALE_MS,
        queryFn: () =>
          api
            .get('confirmations/mine', { searchParams: { limit: 250 } })
            .json<{ data: unknown[] }>()
            .then((r) => r.data),
      }),

      // ── Finance summary (used by overview) ──────────────────────────────
      queryClient.prefetchQuery({
        queryKey: ['doctor-finance-summary'],
        staleTime: DOCTOR_STALE_MS,
        queryFn: () => api.get('finances/my-summary').json(),
      }),
    ])
  }, [isAuthenticated, accessToken, queryClient])
}
