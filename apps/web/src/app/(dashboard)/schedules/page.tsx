'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Archive, CalendarDays, CheckCircle2, ChevronRight, Edit3, MapPin, Plus, Radio, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/layout/header'
import { PageTransition, StaggerItem, StaggerList } from '@/components/shared/page-transition'
import { AnimatedTabs, TabContent } from '@/components/ui/animated-tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { getApiClient } from '@/lib/api'
import { mapApiScheduleToManager } from '@/lib/backend-mappers'
import { isOpenEndedSchedule } from '@/lib/schedule-range'
import { SHIFT_STATUS_CONFIG, cn, formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/auth.store'
import { useLocationsStore } from '@/store/locations.store'
import { useSchedulesStore } from '@/store/schedules.store'

const STATUS_DOT: Record<string, string> = {
  DRAFT: 'bg-amber-400',
  PUBLISHED: 'bg-brand-500',
  CLOSED: 'bg-emerald-500',
  ARCHIVED: 'bg-zinc-400',
}

const SCHEDULE_TABS = [
  { id: 'todas', label: 'Todas', icon: CalendarDays },
  { id: 'PUBLISHED', label: 'Publicadas', icon: Radio },
  { id: 'DRAFT', label: 'Rascunhos', icon: Edit3 },
  { id: 'CLOSED', label: 'Encerradas', icon: CheckCircle2 },
  { id: 'ARCHIVED', label: 'Arquivadas', icon: Archive },
] as const

export default function SchedulesPage() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const accessToken = useAuthStore((state) => state.accessToken)
  const schedules = useSchedulesStore((state) => state.schedules)
  const hasFetched = useSchedulesStore((state) => state.hasFetched)
  const setSchedules = useSchedulesStore((state) => state.setSchedules)
  const locations = useLocationsStore((state) => state.locations)

  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<string>('todas')

  useEffect(() => {
    if (!isAuthenticated || !accessToken) return
    if (hasFetched) return

    let cancelled = false

    const loadSchedules = async () => {
      try {
        const api = getApiClient()
        const response = await api
          .get('schedules', { searchParams: { limit: 100 } })
          .json<{ data: unknown[] }>()

        if (cancelled) return

        const mapped = response.data.map((item) =>
          mapApiScheduleToManager(item as Parameters<typeof mapApiScheduleToManager>[0]),
        )
        setSchedules(mapped)
      } catch (error) {
        if (cancelled) return
        toast.error(
          error instanceof Error ? error.message : 'Falha ao carregar escalas da organização.',
        )
      }
    }

    void loadSchedules()

    return () => {
      cancelled = true
    }
  }, [accessToken, hasFetched, isAuthenticated, setSchedules])

  const locationNameById = useMemo(
    () => new Map(locations.map((location) => [location.id, location.name])),
    [locations],
  )

  const statusCounts = useMemo(() => {
    return schedules.reduce(
      (acc, schedule) => {
        acc[schedule.status] = (acc[schedule.status] ?? 0) + 1
        return acc
      },
      {} as Record<string, number>,
    )
  }, [schedules])

  const filteredSchedules = useMemo(() => {
    const term = search.trim().toLowerCase()
    return schedules.filter((schedule) => {
      if (activeTab !== 'todas' && schedule.status !== activeTab) return false
      if (!term) return true
      const locationName = locationNameById.get(schedule.locationId) ?? schedule.location?.name ?? ''
      return [schedule.title, schedule.description ?? '', locationName]
        .join(' ')
        .toLowerCase()
        .includes(term)
    })
  }, [activeTab, locationNameById, schedules, search])

  const tabsWithBadges = SCHEDULE_TABS.map((tab) => {
    if (tab.id === 'todas') {
      return { ...tab, label: `Todas · ${schedules.length}` }
    }
    const count = statusCounts[tab.id] ?? 0
    return { ...tab, label: count > 0 ? `${tab.label} · ${count}` : tab.label }
  })

  return (
    <>
      <Header title="Escalas" subtitle="Gerencie suas escalas de plantão" />

      <PageTransition>
        <div className="flex flex-col gap-4 p-4 sm:p-6 lg:h-[calc(100dvh-118px)] lg:overflow-hidden">
          <div className="flex shrink-0 items-center gap-3">
            <div className="relative flex-1">
              <Search className="text-muted-foreground absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
              <Input
                placeholder="Buscar escalas..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-9"
              />
            </div>

            <Button asChild className="bg-brand-600 shadow-brand hover:bg-brand-700 gap-2 text-white shrink-0">
              <Link href="/schedules/new">
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Nova Escala</span>
                <span className="sm:hidden">Nova</span>
              </Link>
            </Button>
          </div>

          <div className="shrink-0">
            <AnimatedTabs
              tabs={tabsWithBadges}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              layoutId="schedules-tab"
            />
          </div>

          <div className="min-h-0 flex-1">
            <TabContent activeTab={activeTab} className="h-full">
              <div className="h-full overflow-y-auto pr-1">
                {!hasFetched ? (
                  <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton list
                      <Skeleton key={i} className="h-[72px] w-full rounded-2xl" />
                    ))}
                  </div>
                ) : filteredSchedules.length === 0 ? (
                  <div className="bg-card shadow-card text-muted-foreground rounded-2xl px-6 py-12 text-center text-sm">
                    Nenhuma escala encontrada nesta categoria.
                  </div>
                ) : (
                  <StaggerList className="space-y-2.5">
                    {filteredSchedules.map((schedule) => {
                      const statusConfig = SHIFT_STATUS_CONFIG[schedule.status]
                      const dotColor = STATUS_DOT[schedule.status] ?? 'bg-zinc-400'
                      const locationLabel =
                        locationNameById.get(schedule.locationId) ?? schedule.location?.name ?? 'Sem local'
                      const dateRange = `${formatDate(schedule.startDate)} – ${
                        isOpenEndedSchedule(schedule.endDate)
                          ? 'Contínua'
                          : formatDate(schedule.endDate)
                      }`
                      const coverageBlocks = schedule.coverageBlocks ?? []
                      const coverage =
                        coverageBlocks.length === 0
                          ? '—'
                          : coverageBlocks.length > 1
                            ? `${coverageBlocks.length} coberturas`
                            : coverageBlocks[0].coverageMode === 'FULL_DAY'
                              ? '24h'
                              : 'Parcial'

                      return (
                        <StaggerItem key={schedule.id}>
                          <Link href={`/schedules/${schedule.id}`} className="group block">
                            <article className="bg-card shadow-card flex items-center gap-4 rounded-2xl px-5 py-4 transition-shadow hover:shadow-lg">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2.5">
                                  <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', dotColor)} />
                                  <h3 className="font-display text-foreground min-w-0 flex-1 truncate text-[15px] font-semibold">
                                    {schedule.title}
                                  </h3>
                                  <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium', statusConfig.color)}>
                                    {statusConfig.label}
                                  </span>
                                </div>
                                <div className="text-muted-foreground mt-1.5 flex items-center gap-2 pl-[22px] text-xs">
                                  <MapPin className="h-3 w-3 shrink-0 opacity-60" />
                                  <span className="truncate">{locationLabel}</span>
                                  <span className="shrink-0 opacity-30">·</span>
                                  <span className="shrink-0">{dateRange}</span>
                                  <span className="shrink-0 opacity-30">·</span>
                                  <span className="shrink-0">{coverage}</span>
                                </div>
                              </div>
                              <ChevronRight className="text-muted-foreground h-5 w-5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100" />
                            </article>
                          </Link>
                        </StaggerItem>
                      )
                    })}
                  </StaggerList>
                )}
              </div>
            </TabContent>
          </div>
        </div>
      </PageTransition>
    </>
  )
}
