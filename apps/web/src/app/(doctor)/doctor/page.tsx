'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, isSameDay, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { format } from 'date-fns'
import { Bell, CalendarPlus2, ChevronRight, MapPin } from 'lucide-react'
import { toast } from 'sonner'
import { AnimatedTabs, TabContent } from '@/components/ui/animated-tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { WeeklyDayStrip, toIso } from '@/components/shared/weekly-day-strip'
import { getApiClient } from '@/lib/api'
import { formatCurrency } from '@/lib/utils'

type AvailableShift = {
  id: string
  date: string
  startTime: string
  endTime: string
  location: { id: string; name: string }
  schedule: { title: string }
  specialty?: string | null
  valuePerShift: string | number
  requiredCount: number
  _count: { confirmations: number }
}

type Confirmation = {
  id: string
  status: 'ACCEPTED' | 'CANCELLED' | string
  shift: {
    id: string
    date: string
    startTime: string
    endTime: string
    location?: { id?: string; name: string } | null
    schedule?: { title: string } | null
    valuePerShift: string | number
  }
  user?: { name?: string }
}

type FinanceSummary = {
  total: number
  monthly: number
  pending: number
  paid: number
}

function toNumber(value: number | string) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function shiftDuration(startTime: string, endTime: string) {
  const [sh, sm] = startTime.split(':').map(Number)
  const [eh, em] = endTime.split(':').map(Number)
  let minutes = eh * 60 + em - (sh * 60 + sm)
  if (minutes <= 0) minutes += 24 * 60
  const hours = Math.round(minutes / 60)
  return `${String(hours).padStart(2, '0')}h00`
}

const HOME_TABS = [
  { id: 'todos', label: 'Todos' },
  { id: 'meus', label: 'Meus Plantões' },
  { id: 'anuncios', label: 'Anúncios' },
] as const

export default function DoctorOverviewPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<string>('todos')
  const today = useMemo(() => new Date(), [])
  const [anchorDate, setAnchorDate] = useState<Date>(today)
  const [selectedDate, setSelectedDate] = useState<Date>(today)

  const { data: availableShifts = [], isLoading: loadingAvailable } = useQuery({
    queryKey: ['doctor-available-shifts'],
    queryFn: async () => {
      const api = getApiClient()
      return api.get('confirmations/available').json<AvailableShift[]>()
    },
  })

  const { data: myConfirmations = [], isLoading: loadingMine } = useQuery({
    queryKey: ['doctor-my-confirmations'],
    queryFn: async () => {
      const api = getApiClient()
      const response = await api
        .get('confirmations/mine', { searchParams: { limit: 250 } })
        .json<{ data: Confirmation[] }>()
      return response.data
    },
  })

  const { data: financeSummary } = useQuery({
    queryKey: ['doctor-finance-summary'],
    queryFn: async () => {
      const api = getApiClient()
      return api.get('finances/my-summary').json<FinanceSummary>()
    },
  })

  const acceptedConfirmations = useMemo(
    () => myConfirmations.filter((item) => item.status === 'ACCEPTED'),
    [myConfirmations],
  )

  const monthProjection = useMemo(() => {
    const now = new Date()
    const start = new Date(now.getFullYear(), now.getMonth(), 1)
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1)

    return acceptedConfirmations.reduce((sum, item) => {
      const shiftDate = new Date(item.shift.date)
      if (shiftDate < start || shiftDate >= end) return sum
      return sum + toNumber(item.shift.valuePerShift)
    }, 0)
  }, [acceptedConfirmations])

  const markersByIso = useMemo(() => {
    const map = new Map<string, { confirmed: number; available: number }>()
    acceptedConfirmations.forEach((c) => {
      const key = c.shift.date.slice(0, 10)
      const current = map.get(key) ?? { confirmed: 0, available: 0 }
      current.confirmed += 1
      map.set(key, current)
    })
    availableShifts.forEach((s) => {
      const key = s.date.slice(0, 10)
      const current = map.get(key) ?? { confirmed: 0, available: 0 }
      current.available += 1
      map.set(key, current)
    })
    return map
  }, [acceptedConfirmations, availableShifts])

  const selectedIso = toIso(selectedDate)

  const myShiftsOnDay = useMemo(
    () => acceptedConfirmations.filter((c) => c.shift.date.slice(0, 10) === selectedIso),
    [acceptedConfirmations, selectedIso],
  )
  const availableOnDay = useMemo(
    () => availableShifts.filter((s) => s.date.slice(0, 10) === selectedIso),
    [availableShifts, selectedIso],
  )

  type GroupedRow = {
    locationName: string
    scheduleTitle: string
    items: Array<{
      id: string
      startTime: string
      endTime: string
      personName?: string
      isAvailable: boolean
      valuePerShift?: number
      slotsLeft?: number
    }>
  }

  const groupedRows: GroupedRow[] = useMemo(() => {
    const groups = new Map<string, GroupedRow>()

    const upsert = (locationName: string, scheduleTitle: string) => {
      const key = `${locationName}__${scheduleTitle}`
      const existing = groups.get(key)
      if (existing) return existing
      const fresh: GroupedRow = { locationName, scheduleTitle, items: [] }
      groups.set(key, fresh)
      return fresh
    }

    if (activeTab === 'todos' || activeTab === 'meus') {
      myShiftsOnDay.forEach((c) => {
        const row = upsert(
          c.shift.location?.name ?? 'Setor',
          c.shift.schedule?.title ?? '',
        )
        row.items.push({
          id: c.id,
          startTime: c.shift.startTime,
          endTime: c.shift.endTime,
          personName: c.user?.name ?? 'Você',
          isAvailable: false,
          valuePerShift: toNumber(c.shift.valuePerShift),
        })
      })
    }

    if (activeTab === 'todos' || activeTab === 'anuncios') {
      availableOnDay.forEach((s) => {
        const row = upsert(s.location.name, s.schedule.title)
        const slotsLeft = Math.max(0, s.requiredCount - (s._count?.confirmations ?? 0))
        row.items.push({
          id: s.id,
          startTime: s.startTime,
          endTime: s.endTime,
          personName: undefined,
          isAvailable: true,
          valuePerShift: toNumber(s.valuePerShift),
          slotsLeft,
        })
      })
    }

    groups.forEach((row) => {
      row.items.sort((a, b) => a.startTime.localeCompare(b.startTime))
    })

    return Array.from(groups.values()).sort((a, b) =>
      a.locationName.localeCompare(b.locationName),
    )
  }, [activeTab, myShiftsOnDay, availableOnDay])

  const handleConfirmShift = async (shiftId: string) => {
    try {
      const api = getApiClient()
      await api.post(`confirmations/confirm/${shiftId}`)
      toast.success('Plantão confirmado.')
      await queryClient.invalidateQueries({ queryKey: ['doctor-available-shifts'] })
      await queryClient.invalidateQueries({ queryKey: ['doctor-my-confirmations'] })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao confirmar plantão.')
    }
  }

  const isToday = isSameDay(selectedDate, today)
  const dayLabel = isToday
    ? `Hoje · ${format(selectedDate, "EEEE, d 'de' MMMM", { locale: ptBR })}`
    : format(selectedDate, "EEEE, d 'de' MMMM", { locale: ptBR })

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100dvh-48px)] lg:overflow-hidden">
      {/* KPIs compactos */}
      <section className="border-brand-200/50 from-brand-50/95 via-card to-brand-100/45 shadow-brand grid shrink-0 grid-cols-2 gap-2 rounded-2xl border bg-gradient-to-br p-3 sm:grid-cols-4 sm:gap-3 sm:p-4">
        {[
          { label: 'Confirmações', value: loadingMine ? '—' : acceptedConfirmations.length },
          { label: 'Disponíveis', value: loadingAvailable ? '—' : availableShifts.length },
          { label: 'Projeção mês', value: formatCurrency(monthProjection) },
          { label: 'A receber', value: financeSummary ? formatCurrency(financeSummary.pending) : '—' },
        ].map((kpi) => (
          <article key={kpi.label} className="bg-background rounded-xl border border-border px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {kpi.label}
            </p>
            <p className="font-display mt-1 text-lg font-bold text-foreground sm:text-xl">
              {kpi.value}
            </p>
          </article>
        ))}
      </section>

      {/* Strip semanal */}
      <section className="card-base shrink-0 px-3 py-3">
        <WeeklyDayStrip
          anchorDate={anchorDate}
          selectedDate={selectedDate}
          onAnchorChange={(d) => setAnchorDate(d)}
          onSelect={(d) => {
            setSelectedDate(d)
            setAnchorDate(d)
          }}
          markersByIso={markersByIso}
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-xs font-medium capitalize text-muted-foreground">{dayLabel}</p>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1 text-xs text-brand-700"
            onClick={() => {
              setAnchorDate(today)
              setSelectedDate(today)
            }}
          >
            Hoje
          </Button>
        </div>
      </section>

      {/* Card principal: abas + lista por setor */}
      <section className="card-base flex min-h-0 flex-1 flex-col p-4 sm:p-5">
        <div className="shrink-0">
          <AnimatedTabs
            tabs={[...HOME_TABS]}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            layoutId="doctor-home-tab"
          />
        </div>

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
          <TabContent activeTab={activeTab}>
            <div className="space-y-3">
              {loadingMine || loadingAvailable ? (
                <div className="space-y-2">
                  <Skeleton className="h-20 w-full" />
                  <Skeleton className="h-20 w-full" />
                </div>
              ) : groupedRows.length === 0 ? (
                <div className="bg-background/60 flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  <Bell className="h-5 w-5 text-muted-foreground/60" />
                  {activeTab === 'meus'
                    ? 'Nenhum plantão confirmado neste dia.'
                    : activeTab === 'anuncios'
                      ? 'Sem anúncios para este dia.'
                      : 'Nada agendado para este dia.'}
                  {activeTab !== 'meus' && availableShifts.length > 0 ? (
                    <Button asChild variant="outline" size="sm" className="mt-1 gap-1.5">
                      <Link href="/doctor/available">
                        Ver todos os anúncios <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  ) : null}
                </div>
              ) : (
                groupedRows.map((row) => (
                  <article key={`${row.locationName}-${row.scheduleTitle}`} className="space-y-1.5">
                    <header className="flex items-center gap-1.5 px-1">
                      <MapPin className="h-3 w-3 text-muted-foreground" />
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {row.locationName}
                        {row.scheduleTitle ? ` · ${row.scheduleTitle}` : ''}
                      </h3>
                    </header>
                    <div className="space-y-1.5">
                      {row.items.map((item) => (
                        <div
                          key={item.id}
                          className="bg-background/60 flex items-center gap-3 rounded-xl px-3 py-2.5 shadow-sm"
                        >
                          <div className="text-right tabular-nums">
                            <p className="text-xs font-semibold text-foreground">{item.startTime}</p>
                            <p className="text-xs text-muted-foreground">{item.endTime}</p>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">
                              {item.personName ?? (
                                <span className="text-muted-foreground italic">Vaga aberta</span>
                              )}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {shiftDuration(item.startTime, item.endTime)}
                              {item.valuePerShift !== undefined
                                ? ` · ${formatCurrency(item.valuePerShift)}`
                                : ''}
                              {item.isAvailable && item.slotsLeft !== undefined
                                ? ` · ${item.slotsLeft} vaga${item.slotsLeft !== 1 ? 's' : ''}`
                                : ''}
                            </p>
                          </div>
                          {item.isAvailable ? (
                            <Button
                              size="sm"
                              className="bg-brand-600 hover:bg-brand-700 h-7 shrink-0 text-xs text-white"
                              disabled={!item.slotsLeft}
                              onClick={() => void handleConfirmShift(item.id)}
                            >
                              Confirmar
                            </Button>
                          ) : (
                            <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 shrink-0">
                              Confirmado
                            </Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  </article>
                ))
              )}

              {/* CTA secundário */}
              {activeTab === 'todos' && availableShifts.length > 0 ? (
                <Link
                  href="/doctor/available"
                  className="card-base card-hover mt-1 flex items-center gap-3 p-3"
                >
                  <div className="bg-brand-50 dark:bg-brand-900/20 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                    <CalendarPlus2 className="text-brand-700 dark:text-brand-300 h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground">Confirmar plantões</p>
                    <p className="text-[11px] text-muted-foreground">
                      {availableShifts.length} vaga{availableShifts.length !== 1 ? 's' : ''}{' '}
                      disponíve{availableShifts.length !== 1 ? 'is' : 'l'} no total
                    </p>
                  </div>
                  <ChevronRight className="text-muted-foreground h-4 w-4 shrink-0" />
                </Link>
              ) : null}
            </div>
          </TabContent>
        </div>
      </section>
    </div>
  )
}
