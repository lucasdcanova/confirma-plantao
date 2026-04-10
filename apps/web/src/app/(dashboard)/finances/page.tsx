'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronDown, DollarSign } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { PageTransition } from '@/components/shared/page-transition'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { getApiClient } from '@/lib/api'
import { cn, formatCurrency } from '@/lib/utils'

type FinanceRecord = {
  id: string
  amount: number | string
  status: 'PENDING' | 'PAID' | 'CANCELLED'
  createdAt: string
}

type MonthSummary = {
  id: string
  month: string
  projectedCost: number
  confirmedCost: number
  paidCost: number
  variance: number
  status: 'Em fechamento' | 'Fechado' | 'Em análise'
}

const statusClassName: Record<MonthSummary['status'], string> = {
  'Em fechamento':
    'border border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-900 dark:bg-brand-900/30 dark:text-brand-300',
  Fechado:
    'border border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-900/30 dark:text-green-300',
  'Em análise':
    'border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-900/30 dark:text-amber-300',
}

function toNumber(value: number | string) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function monthKeyLabel(dateString: string) {
  const date = new Date(dateString)
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  const month = date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return { key, month }
}

function computeMonthSummaries(records: FinanceRecord[]): MonthSummary[] {
  const byMonth = new Map<string, MonthSummary>()

  records.forEach((record) => {
    const { key, month } = monthKeyLabel(record.createdAt)
    const current =
      byMonth.get(key) ??
      {
        id: key,
        month,
        projectedCost: 0,
        confirmedCost: 0,
        paidCost: 0,
        variance: 0,
        status: 'Em análise' as const,
      }

    const amount = toNumber(record.amount)
    if (record.status !== 'CANCELLED') {
      current.projectedCost += amount
      current.confirmedCost += amount
    }

    if (record.status === 'PAID') {
      current.paidCost += amount
    }

    byMonth.set(key, current)
  })

  const result = Array.from(byMonth.values())
    .map((month) => {
      const pending = Math.max(0, month.confirmedCost - month.paidCost)
      const variance = month.projectedCost - month.paidCost
      const status: MonthSummary['status'] =
        pending <= 0 ? 'Fechado' : pending < month.confirmedCost ? 'Em fechamento' : 'Em análise'

      return {
        ...month,
        variance,
        status,
      }
    })
    .sort((a, b) => b.id.localeCompare(a.id))

  return result
}

export default function FinancesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['finances-records'],
    queryFn: async () => {
      const api = getApiClient()
      return api.get('finances').json<FinanceRecord[]>()
    },
  })

  const months = useMemo(() => computeMonthSummaries(data ?? []), [data])
  const projected = months.reduce((sum, m) => sum + m.projectedCost, 0)
  const confirmed = months.reduce((sum, m) => sum + m.confirmedCost, 0)
  const paid = months.reduce((sum, m) => sum + m.paidCost, 0)
  const variance = months.reduce((sum, m) => sum + m.variance, 0)

  const [expandedMonthId, setExpandedMonthId] = useState<string | null>(null)

  return (
    <>
      <Header title="Financeiro" subtitle="Custos de cobertura com contexto assistencial" />

      <PageTransition>
        <div className="flex flex-col gap-4 p-4 sm:p-6 lg:h-[calc(100dvh-118px)] lg:overflow-hidden">
          {/* KPIs totais — resumo compacto */}
          <section className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            <SummaryStat label="Projetado" value={projected} loading={isLoading} />
            <SummaryStat label="Confirmado" value={confirmed} loading={isLoading} />
            <SummaryStat label="Pago" value={paid} loading={isLoading} />
            <SummaryStat
              label="Variação"
              value={variance}
              loading={isLoading}
              tone={variance <= 0 ? 'success' : 'warning'}
            />
          </section>

          {/* Lista de meses — accordion */}
          <section className="card-base flex min-h-0 flex-1 flex-col p-4 sm:p-5">
            <div className="mb-3 flex shrink-0 items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-foreground text-base font-bold sm:text-lg">
                  Meses financeiros
                </h2>
                <p className="text-muted-foreground text-xs sm:text-sm">
                  Toque em um mês para ver previsão, confirmado, pago e desvio.
                </p>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {isLoading ? (
                <>
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </>
              ) : months.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                  <div className="bg-muted flex h-10 w-10 items-center justify-center rounded-full">
                    <DollarSign className="text-muted-foreground h-4 w-4" />
                  </div>
                  <p className="text-foreground text-sm font-medium">
                    Nenhum registro financeiro ainda
                  </p>
                  <p className="text-muted-foreground max-w-xs text-xs">
                    Os dados aparecem conforme escalas são publicadas e plantões confirmados.
                  </p>
                </div>
              ) : (
                months.map((month) => {
                  const isExpanded = expandedMonthId === month.id
                  return (
                    <article
                      key={month.id}
                      className="bg-background/60 overflow-hidden rounded-xl shadow-sm"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMonthId((prev) => (prev === month.id ? null : month.id))
                        }
                        className="hover:bg-accent/30 flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-foreground truncate text-sm font-medium capitalize">
                              {month.month}
                            </p>
                            <Badge className={statusClassName[month.status]}>{month.status}</Badge>
                          </div>
                          <p className="text-muted-foreground mt-0.5 text-[11px]">
                            Pago: {formatCurrency(month.paidCost)} ·{' '}
                            <span
                              className={
                                month.variance <= 0
                                  ? 'text-green-600 dark:text-green-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              {formatCurrency(month.variance)} variação
                            </span>
                          </p>
                        </div>
                        <ChevronDown
                          className={cn(
                            'text-muted-foreground h-4 w-4 shrink-0 transition-transform',
                            isExpanded && 'rotate-180',
                          )}
                        />
                      </button>

                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="border-border/40 grid grid-cols-2 gap-3 border-t px-3 py-3 text-sm sm:grid-cols-4">
                              <DetailCell label="Projetado" value={formatCurrency(month.projectedCost)} />
                              <DetailCell label="Confirmado" value={formatCurrency(month.confirmedCost)} />
                              <DetailCell label="Pago" value={formatCurrency(month.paidCost)} />
                              <DetailCell
                                label="Variação"
                                value={formatCurrency(month.variance)}
                                tone={month.variance <= 0 ? 'success' : 'warning'}
                              />
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </article>
                  )
                })
              )}
            </div>
          </section>
        </div>
      </PageTransition>
    </>
  )
}

function SummaryStat({
  label,
  value,
  loading,
  tone,
}: {
  label: string
  value: number
  loading: boolean
  tone?: 'success' | 'warning'
}) {
  const toneClass =
    tone === 'success'
      ? 'text-green-600 dark:text-green-400'
      : tone === 'warning'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-foreground'

  return (
    <div className="card-base px-3 py-2.5 sm:px-4 sm:py-3">
      <p className="text-muted-foreground text-[10px] uppercase tracking-wide">{label}</p>
      <p className={cn('font-display mt-1 text-sm font-bold sm:text-base', toneClass)}>
        {loading ? '—' : formatCurrency(value)}
      </p>
    </div>
  )
}

function DetailCell({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'success' | 'warning'
}) {
  const toneClass =
    tone === 'success'
      ? 'text-green-600 dark:text-green-400'
      : tone === 'warning'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-foreground'

  return (
    <div>
      <p className="text-muted-foreground text-[10px] uppercase tracking-wide">{label}</p>
      <p className={cn('mt-0.5 text-sm font-semibold', toneClass)}>{value}</p>
    </div>
  )
}
