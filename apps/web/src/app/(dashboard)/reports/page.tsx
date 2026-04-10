'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  CalendarDays,
  CircleDollarSign,
  Download,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { Header } from '@/components/layout/header'
import { PageTransition } from '@/components/shared/page-transition'
import { AnimatedTabs, TabContent } from '@/components/ui/animated-tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { getApiClient } from '@/lib/api'
import { useAuthStore } from '@/store/auth.store'
import { formatCurrency } from '@/lib/utils'

type OccupancyResponse = {
  totalShifts: number
  totalSlots: number
  filledSlots: number
  openSlots: number
  occupancyRate: number
  byLocation: Array<{ location: string; slots: number; filled: number }>
}

type HoursRow = {
  userId: string
  name: string
  specialty?: string
  shifts: number
  hours: number
  earnings: number
}

type HoursResponse = {
  professionals: HoursRow[]
}

type CostsResponse = Array<{ month: string; label: string; total: number }>

function buildCsv(rows: HoursRow[]) {
  const headers = ['Nome', 'Especialidade', 'Plantoes', 'Horas', 'Ganhos (R$)']
  const lines = rows.map((row) =>
    [
      row.name,
      row.specialty ?? 'Não informado',
      String(row.shifts),
      String(row.hours),
      (row.earnings / 100).toFixed(2),
    ]
      .map((value) => `"${value.replaceAll('"', '""')}"`)
      .join(','),
  )

  return [headers.join(','), ...lines].join('\n')
}

const REPORT_TABS = [
  { id: 'cobertura', label: 'Cobertura', icon: ShieldCheck },
  { id: 'produtividade', label: 'Produtividade', icon: Users },
  { id: 'custos', label: 'Custos', icon: CircleDollarSign },
] as const

export default function ReportsPage() {
  const [activeTab, setActiveTab] = useState<string>('cobertura')
  const [search, setSearch] = useState('')
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const accessToken = useAuthStore((state) => state.accessToken)
  const userRole = useAuthStore((state) => state.user?.role)
  const canLoadReports =
    isAuthenticated && Boolean(accessToken) && (userRole === 'ADMIN' || userRole === 'MANAGER')

  const { data: occupancy, isLoading: occupancyLoading } = useQuery({
    queryKey: ['reports-occupancy'],
    enabled: canLoadReports,
    queryFn: async () => {
      const api = getApiClient()
      return api.get('reports/occupancy').json<OccupancyResponse>()
    },
  })

  const { data: hours, isLoading: hoursLoading } = useQuery({
    queryKey: ['reports-hours'],
    enabled: canLoadReports,
    queryFn: async () => {
      const api = getApiClient()
      return api.get('reports/hours').json<HoursResponse>()
    },
  })

  const { data: costs, isLoading: costsLoading } = useQuery({
    queryKey: ['reports-costs'],
    enabled: canLoadReports,
    queryFn: async () => {
      const api = getApiClient()
      return api.get('reports/costs').json<CostsResponse>()
    },
  })

  const professionals = useMemo(() => {
    const rows = hours?.professionals ?? []
    const term = search.trim().toLowerCase()
    if (!term) return rows

    return rows.filter((row) =>
      [row.name, row.specialty ?? ''].join(' ').toLowerCase().includes(term),
    )
  }, [hours?.professionals, search])

  const totalProfessionalHours = (hours?.professionals ?? []).reduce(
    (sum, row) => sum + row.hours,
    0,
  )
  const totalProfessionalEarnings = (hours?.professionals ?? []).reduce(
    (sum, row) => sum + row.earnings,
    0,
  )
  const latestCost = costs && costs.length > 0 ? costs[costs.length - 1].total : 0

  const handleExportCsv = () => {
    if (professionals.length === 0) return
    const csv = buildCsv(professionals)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'relatorio-profissionais.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <Header title="Relatórios" subtitle="Cobertura, horas e custos da operação" />

      <PageTransition>
        <div className="flex flex-col gap-4 p-4 sm:p-6 lg:h-[calc(100dvh-118px)] lg:overflow-hidden">
          <div className="shrink-0">
            <AnimatedTabs
              tabs={[...REPORT_TABS]}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              layoutId="reports-tab"
            />
          </div>

          <div className="min-h-0 flex-1">
            <TabContent activeTab={activeTab} className="h-full">
              {activeTab === 'cobertura' && (
                <CoberturaTab occupancy={occupancy} loading={occupancyLoading} />
              )}

              {activeTab === 'produtividade' && (
                <ProdutividadeTab
                  hoursLoading={hoursLoading}
                  totalHours={totalProfessionalHours}
                  totalEarnings={totalProfessionalEarnings}
                  professionals={professionals}
                  search={search}
                  onSearchChange={setSearch}
                  onExport={handleExportCsv}
                />
              )}

              {activeTab === 'custos' && (
                <CustosTab costs={costs ?? []} loading={costsLoading} latestCost={latestCost} />
              )}
            </TabContent>
          </div>
        </div>
      </PageTransition>
    </>
  )
}

function MiniStat({
  icon: Icon,
  label,
  value,
  loading,
}: {
  icon: typeof CalendarDays
  label: string
  value: string | number
  loading?: boolean
}) {
  return (
    <article className="card-base flex items-center gap-3 p-3 sm:p-4">
      <div className="bg-brand-50 dark:bg-brand-900/20 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
        <Icon className="text-brand-700 dark:text-brand-300 h-4 w-4" />
      </div>
      <div className="min-w-0">
        <p className="text-muted-foreground truncate text-[10px] font-semibold uppercase tracking-wide">
          {label}
        </p>
        <p className="font-display text-foreground text-lg font-bold sm:text-xl">
          {loading ? '—' : value}
        </p>
      </div>
    </article>
  )
}

function CoberturaTab({
  occupancy,
  loading,
}: {
  occupancy?: OccupancyResponse
  loading: boolean
}) {
  return (
    <div className="flex h-full flex-col gap-4">
      <section className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat
          icon={CalendarDays}
          label="Escalas"
          value={occupancy?.totalShifts ?? 0}
          loading={loading}
        />
        <MiniStat
          icon={Activity}
          label="Ocupação"
          value={`${occupancy?.occupancyRate ?? 0}%`}
          loading={loading}
        />
        <MiniStat
          icon={ShieldCheck}
          label="Preenchidas"
          value={occupancy?.filledSlots ?? 0}
          loading={loading}
        />
        <MiniStat
          icon={Users}
          label="Em aberto"
          value={occupancy?.openSlots ?? 0}
          loading={loading}
        />
      </section>

      <section className="card-base flex min-h-0 flex-1 flex-col p-4 sm:p-5">
        <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-foreground text-base font-bold sm:text-lg">
              Cobertura por setor
            </h2>
            <p className="text-muted-foreground text-xs sm:text-sm">
              Vagas totais, preenchidas e em aberto.
            </p>
          </div>
          <Badge className="border-brand-200 bg-brand-50 text-brand-700">
            {occupancy?.openSlots ?? 0} em aberto
          </Badge>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {loading ? (
            <>
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </>
          ) : (occupancy?.byLocation ?? []).length === 0 ? (
            <div className="text-muted-foreground bg-background/60 rounded-xl border border-dashed border-border px-3 py-4 text-sm">
              Sem dados de cobertura para o período atual.
            </div>
          ) : (
            (occupancy?.byLocation ?? []).map((row) => {
              const rate = row.slots > 0 ? Math.round((row.filled / row.slots) * 100) : 0
              return (
                <article key={row.location} className="bg-background/60 rounded-xl p-3 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-foreground truncate text-sm font-medium">{row.location}</p>
                    <span className="text-muted-foreground shrink-0 text-xs">{rate}%</span>
                  </div>
                  <div className="bg-muted mt-2 h-1.5 overflow-hidden rounded-full">
                    <div
                      className="bg-brand-500 h-full rounded-full transition-all"
                      style={{ width: `${rate}%` }}
                    />
                  </div>
                  <p className="text-muted-foreground mt-1.5 text-[11px]">
                    {row.filled} preenchidas · {Math.max(0, row.slots - row.filled)} em aberto ·{' '}
                    {row.slots} totais
                  </p>
                </article>
              )
            })
          )}
        </div>
      </section>
    </div>
  )
}

function ProdutividadeTab({
  hoursLoading,
  totalHours,
  totalEarnings,
  professionals,
  search,
  onSearchChange,
  onExport,
}: {
  hoursLoading: boolean
  totalHours: number
  totalEarnings: number
  professionals: HoursRow[]
  search: string
  onSearchChange: (value: string) => void
  onExport: () => void
}) {
  return (
    <div className="flex h-full flex-col gap-4">
      <section className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3">
        <MiniStat
          icon={Users}
          label="Horas totais"
          value={`${totalHours.toFixed(1)}h`}
          loading={hoursLoading}
        />
        <MiniStat
          icon={CircleDollarSign}
          label="Total ganhos"
          value={formatCurrency(totalEarnings)}
          loading={hoursLoading}
        />
        <MiniStat
          icon={ShieldCheck}
          label="Médicos"
          value={professionals.length}
          loading={hoursLoading}
        />
      </section>

      <section className="card-base flex min-h-0 flex-1 flex-col p-4 sm:p-5">
        <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-foreground text-base font-bold sm:text-lg">
              Produtividade médica
            </h2>
            <p className="text-muted-foreground text-xs sm:text-sm">Horas e ganhos por profissional.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder="Buscar"
                className="h-9 w-44 pl-9 sm:w-56"
              />
            </div>
            <Button variant="outline" size="sm" className="gap-2" onClick={onExport}>
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">CSV</span>
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {hoursLoading ? (
            <>
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </>
          ) : professionals.length === 0 ? (
            <div className="text-muted-foreground bg-background/60 rounded-xl border border-dashed border-border px-3 py-4 text-sm">
              Nenhum profissional encontrado para os filtros atuais.
            </div>
          ) : (
            professionals.map((row) => (
              <article key={row.userId} className="bg-background/60 rounded-xl p-3 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-foreground truncate text-sm font-medium">{row.name}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {row.specialty ?? 'Especialidade não informada'}
                    </p>
                  </div>
                  <Badge className="border-green-200 bg-green-50 text-green-700">
                    {formatCurrency(row.earnings)}
                  </Badge>
                </div>
                <div className="text-muted-foreground mt-2 flex flex-wrap gap-4 text-xs">
                  <span>{row.shifts} plantão(ões)</span>
                  <span>{row.hours.toFixed(1)}h</span>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  )
}

function CustosTab({
  costs,
  loading,
  latestCost,
}: {
  costs: Array<{ month: string; label: string; total: number }>
  loading: boolean
  latestCost: number
}) {
  const max = costs.reduce((acc, c) => Math.max(acc, c.total), 0) || 1

  return (
    <div className="flex h-full flex-col gap-4">
      <section className="grid shrink-0 grid-cols-2 gap-3">
        <MiniStat
          icon={CircleDollarSign}
          label="Custo recente"
          value={formatCurrency(latestCost)}
          loading={loading}
        />
        <MiniStat
          icon={Activity}
          label="Meses analisados"
          value={costs.length}
          loading={loading}
        />
      </section>

      <section className="card-base flex min-h-0 flex-1 flex-col p-4 sm:p-5">
        <div className="mb-3 flex shrink-0 items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-foreground text-base font-bold sm:text-lg">
              Histórico de custos
            </h2>
            <p className="text-muted-foreground text-xs sm:text-sm">
              Evolução mês a mês das despesas com plantões.
            </p>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {loading ? (
            <>
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </>
          ) : costs.length === 0 ? (
            <div className="text-muted-foreground bg-background/60 rounded-xl border border-dashed border-border px-3 py-4 text-sm">
              Nenhum dado de custo disponível.
            </div>
          ) : (
            costs.map((cost) => {
              const percent = Math.round((cost.total / max) * 100)
              return (
                <article key={cost.month} className="bg-background/60 rounded-xl p-3 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-foreground text-sm font-medium">{cost.label}</p>
                    <span className="text-foreground text-sm font-semibold">
                      {formatCurrency(cost.total)}
                    </span>
                  </div>
                  <div className="bg-muted mt-2 h-1.5 overflow-hidden rounded-full">
                    <div
                      className="bg-brand-500 h-full rounded-full transition-all"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </article>
              )
            })
          )}
        </div>
      </section>
    </div>
  )
}
