'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import { AnimatedTabs, TabContent } from '@/components/ui/animated-tabs'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { getApiClient } from '@/lib/api'
import { formatCurrency, formatDate } from '@/lib/utils'

type HistoryFilter = 'TODOS' | 'CONCLUIDO' | 'CONFIRMADO' | 'CANCELADO'

type ConfirmationRow = {
  id: string
  status: 'ACCEPTED' | 'CANCELLED' | string
  shift: {
    id: string
    date: string
    startTime: string
    endTime: string
    specialty?: string | null
    valuePerShift: string | number
    location?: { name: string } | null
  }
}

const statusClassName: Record<string, string> = {
  CONCLUIDO:
    'border border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-900/30 dark:text-green-300',
  CONFIRMADO:
    'border border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-900 dark:bg-brand-900/30 dark:text-brand-300',
  CANCELADO:
    'border border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-900/30 dark:text-red-300',
}

function toNumber(value: number | string) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function normalizeStatus(row: ConfirmationRow): 'CONCLUIDO' | 'CONFIRMADO' | 'CANCELADO' {
  if (row.status === 'CANCELLED') return 'CANCELADO'
  const endDate = new Date(`${row.shift.date.slice(0, 10)}T${row.shift.endTime}:00`)
  const startDate = new Date(`${row.shift.date.slice(0, 10)}T${row.shift.startTime}:00`)
  if (endDate <= startDate) endDate.setDate(endDate.getDate() + 1)
  return endDate < new Date() ? 'CONCLUIDO' : 'CONFIRMADO'
}

const HISTORY_TABS = [
  { id: 'TODOS', label: 'Todos', icon: Clock },
  { id: 'CONCLUIDO', label: 'Concluídos', icon: CheckCircle2 },
  { id: 'CONFIRMADO', label: 'Confirmados', icon: Clock },
  { id: 'CANCELADO', label: 'Cancelados', icon: XCircle },
] as const

export default function DoctorHistoryPage() {
  const [filter, setFilter] = useState<string>('TODOS')

  const { data: confirmations = [], isLoading } = useQuery({
    queryKey: ['doctor-my-confirmations'],
    queryFn: async () => {
      const api = getApiClient()
      const response = await api
        .get('confirmations/mine', { searchParams: { limit: 200 } })
        .json<{ data: ConfirmationRow[] }>()
      return response.data
    },
  })

  const allShifts = useMemo(() => {
    return confirmations.map((c) => ({
      id: c.id,
      status: normalizeStatus(c),
      sectorName: c.shift.location?.name ?? 'Setor não informado',
      specialty: c.shift.specialty ?? 'Especialidade não informada',
      date: c.shift.date,
      startTime: c.shift.startTime,
      endTime: c.shift.endTime,
      value: toNumber(c.shift.valuePerShift),
    }))
  }, [confirmations])

  const filteredShifts = useMemo(() => {
    if (filter === 'TODOS') return allShifts
    return allShifts.filter((s) => s.status === filter)
  }, [allShifts, filter])

  const counts = useMemo(() => {
    const c = { TODOS: allShifts.length, CONCLUIDO: 0, CONFIRMADO: 0, CANCELADO: 0 }
    allShifts.forEach((s) => { c[s.status]++ })
    return c
  }, [allShifts])

  const tabsWithCounts = HISTORY_TABS.map((t) => ({
    ...t,
    label: counts[t.id as keyof typeof counts] > 0
      ? `${t.label} · ${counts[t.id as keyof typeof counts]}`
      : t.label,
  }))

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100dvh-48px)] lg:overflow-hidden">
      <div className="shrink-0">
        <h2 className="font-display text-base font-bold text-foreground sm:text-lg">
          Histórico do médico
        </h2>
        <p className="text-xs text-muted-foreground">
          Plantões concluídos, confirmados e cancelados.
        </p>
      </div>

      <div className="shrink-0">
        <AnimatedTabs
          tabs={tabsWithCounts}
          activeTab={filter}
          onTabChange={setFilter}
          layoutId="doctor-history-tab"
        />
      </div>

      <div className="min-h-0 flex-1">
        <TabContent activeTab={filter} className="h-full">
          <div className="h-full space-y-2 overflow-y-auto pr-1">
            {isLoading ? (
              <>
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </>
            ) : filteredShifts.length > 0 ? (
              filteredShifts.map((shift) => (
                <article key={shift.id} className="card-base p-3 sm:p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {shift.sectorName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {formatDate(shift.date)} · {shift.startTime} - {shift.endTime}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
                        <span>{shift.specialty}</span>
                        <span className="font-semibold text-foreground">
                          {formatCurrency(shift.value)}
                        </span>
                      </div>
                    </div>
                    <Badge className={`shrink-0 ${statusClassName[shift.status]}`}>
                      {shift.status === 'CONCLUIDO'
                        ? 'Concluído'
                        : shift.status === 'CONFIRMADO'
                          ? 'Confirmado'
                          : 'Cancelado'}
                    </Badge>
                  </div>
                </article>
              ))
            ) : (
              <div className="card-base border-dashed p-8 text-center text-sm text-muted-foreground">
                Nenhum plantão encontrado para este filtro.
              </div>
            )}
          </div>
        </TabContent>
      </div>
    </div>
  )
}
