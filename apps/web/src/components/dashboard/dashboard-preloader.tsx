'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { usePreloadDashboardData } from '@/hooks/use-preload-dashboard'
import { useSchedulesStore } from '@/store/schedules.store'
import { useLocationsStore } from '@/store/locations.store'
import { useProfessionalsStore } from '@/store/professionals.store'
import { ProductLogo } from '@/components/brand/product-logo'

/**
 * Full-screen loading overlay that shows until all critical Zustand stores
 * have been hydrated from the backend.  Placed once inside the dashboard
 * layout so every API call starts immediately on auth, and the user sees
 * a single branded loading screen instead of per-page skeletons.
 */
export function DashboardPreloader() {
  usePreloadDashboardData()

  const schedulesReady = useSchedulesStore((s) => s.hasFetched)
  const locationsReady = useLocationsStore((s) => s.hasFetched)
  const professionalsReady = useProfessionalsStore((s) => s.hasFetched)

  const allReady = schedulesReady && locationsReady && professionalsReady

  return (
    <AnimatePresence>
      {!allReady && (
        <motion.div
          key="dashboard-preloader"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="bg-background fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5"
        >
          <motion.div
            animate={{ scale: [1, 1.06, 1] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ProductLogo variant="mark" className="h-14 w-14" imageClassName="h-full w-full" />
          </motion.div>

          <div className="flex flex-col items-center gap-2">
            <div className="bg-muted h-1 w-40 overflow-hidden rounded-full">
              <motion.div
                className="bg-brand-500 h-full rounded-full"
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{ duration: 2.5, ease: 'easeInOut' }}
              />
            </div>
            <p className="text-muted-foreground text-xs">Carregando dados...</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
