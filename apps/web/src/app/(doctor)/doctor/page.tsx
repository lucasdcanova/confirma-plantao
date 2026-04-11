'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import {
  CalendarDays,
  CalendarPlus2,
  ChevronRight,
  Clock3,
  Repeat2,
  TrendingUp,
} from 'lucide-react'
import { AnimatedTabs, TabContent } from '@/components/ui/animated-tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getApiClient } from '@/lib/api'
import { formatCurrency, formatDate } from '@/lib/utils'

type AvailableShift = {
  id: string
  date: string
  startTime: string
  endTime: string
  location: { name: string }
  specialty?: string | null
  valuePerShift: string | number
}

type Confirmation = {
  id: string
  status: 'ACCEPTED' | 'CANCELLED' | string
  shift: {
    id: string
    date: string
    startTime: string
    endTime: string
    location?: { name: string } | null
    valuePerShift: string | number
  }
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

const OVERVIEW_TABS = [
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'acoes', label: 'Ações rápidas', icon: TrendingUp },
] as const

export default function DoctorOverviewPage() {
  const [activeTab, setActiveTab] = useState<string>('agenda')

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
        .get('confirmations/mine', { searchParams: { limit: 200 } })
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

  const upcomingShifts = useMemo(() => {
    const now = new Date()
    return acceptedConfirmations
      .filter((item) => {
        const start = new Date(`${item.shift.date.slice(0, 10)}T${item.shift.startTime}:00`)
        return start >= now
      })
      .sort(
        (a, b) =>
          new Date(`${a.shift.date.slice(0, 10)}T${a.shift.startTime}:00`).getTime() -
          new Date(`${b.shift.date.slice(0, 10)}T${b.shift.startTime}:00`).getTime(),
      )
      .slice(0, 5)
  }, [acceptedConfirmations])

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

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100dvh-48px)] lg:overflow-hidden">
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

      {/* Card compartimentado com abas */}
      <section className="card-base flex min-h-0 flex-1 flex-col p-4 sm:p-5">
        <div className="shrink-0">
          <AnimatedTabs
            tabs={[...OVERVIEW_TABS]}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            layoutId="doctor-overview-tab"
          />
        </div>

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
          <TabContent activeTab={activeTab}>
            {activeTab === 'agenda' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-foreground">
                    Próximos plantões
                  </h2>
                  <Button asChild variant="outline" size="sm" className="gap-1.5">
                    <Link href="/doctor/calendar">
                      Calendário
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>

                {loadingMine ? (
                  <div className="space-y-2">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                ) : upcomingShifts.length > 0 ? (
                  <div className="space-y-2">
                    {upcomingShifts.map((item) => (
                      <article
                        key={item.id}
                        className="bg-background/60 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 shadow-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {item.shift.location?.name ?? 'Setor não informado'}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatDate(item.shift.date)} · {item.shift.startTime} -{' '}
                            {item.shift.endTime}
                          </p>
                        </div>
                        <Badge className="border-green-200 bg-green-50 text-green-700 shrink-0">
                          {formatCurrency(toNumber(item.shift.valuePerShift))}
                        </Badge>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="bg-background/60 rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
                    Sem próximos plantões confirmados.
                  </div>
                )}
              </div>
            )}

            {activeTab === 'acoes' && (
              <div className="space-y-3">
                <h2 className="font-display text-base font-bold text-foreground">
                  Ações rápidas
                </h2>
                <p className="text-xs text-muted-foreground">
                  Acesse rapidamente os fluxos principais.
                </p>

                <div className="space-y-2">
                  <Link
                    href="/doctor/available"
                    className="card-base card-hover flex items-center gap-3 p-3.5"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 dark:bg-brand-900/20">
                      <CalendarPlus2 className="h-4 w-4 text-brand-700 dark:text-brand-300" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">Confirmar plantões</p>
                      <p className="text-[11px] text-muted-foreground">
                        {loadingAvailable ? '—' : availableShifts.length} vagas disponíveis
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>

                  <Link
                    href="/doctor/history"
                    className="card-base card-hover flex items-center gap-3 p-3.5"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-green-50 dark:bg-green-900/20">
                      <Clock3 className="h-4 w-4 text-green-700 dark:text-green-300" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">Histórico</p>
                      <p className="text-[11px] text-muted-foreground">
                        Plantões concluídos e cancelados
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>

                  <Link
                    href="/doctor/sectors"
                    className="card-base card-hover flex items-center gap-3 p-3.5"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-900/20">
                      <CalendarDays className="h-4 w-4 text-amber-700 dark:text-amber-300" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">Explorar setores</p>
                      <p className="text-[11px] text-muted-foreground">
                        Visualize setores e vagas por setor
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>

                  <Link
                    href="/doctor/swaps"
                    className="card-base card-hover flex items-center gap-3 p-3.5"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <Repeat2 className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">Trocas</p>
                      <p className="text-[11px] text-muted-foreground">Em implantação</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>
                </div>
              </div>
            )}
          </TabContent>
        </div>
      </section>
    </div>
  )
}
