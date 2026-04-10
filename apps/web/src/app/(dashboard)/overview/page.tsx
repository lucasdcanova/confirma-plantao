'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { HTTPError } from 'ky'
import {
  Activity,
  AlertTriangle,
  Bell,
  CalendarCheck2,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { Header } from '@/components/layout/header'
import { KpiCard } from '@/components/dashboard/kpi-card'
import { PageTransition } from '@/components/shared/page-transition'
import { AnimatedTabs, TabContent } from '@/components/ui/animated-tabs'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { getApiClient } from '@/lib/api'
import { useAuthStore } from '@/store/auth.store'
import { formatCurrency, formatDate } from '@/lib/utils'

type TenantStatsResponse = {
  totalProfessionals: number
  totalLocations: number
  activeSchedules: number
  pendingConfirmations: number
  monthlyCost: number
}

type OccupancyResponse = {
  occupancyRate: number
  openSlots: number
  filledSlots: number
  totalSlots: number
}

type NotificationItem = {
  id: string
  title: string
  body: string
  createdAt: string
  readAt?: string | null
}

function useOverviewStats(enabled: boolean) {
  return useQuery({
    queryKey: ['overview-stats'],
    enabled,
    queryFn: async () => {
      const api = getApiClient()
      const [tenantStats, occupancy] = await Promise.all([
        api.get('tenants/me/stats').json<TenantStatsResponse>(),
        api.get('reports/occupancy').json<OccupancyResponse>(),
      ])

      return {
        ...tenantStats,
        occupancyRate: occupancy.occupancyRate,
        openSlots: occupancy.openSlots,
        filledSlots: occupancy.filledSlots,
        totalSlots: occupancy.totalSlots,
      }
    },
  })
}

function useRecentNotifications(enabled: boolean) {
  return useQuery({
    queryKey: ['overview-notifications'],
    enabled,
    queryFn: async () => {
      const api = getApiClient()
      try {
        const response = await api
          .get('notifications', { searchParams: { limit: 8 } })
          .json<{ data: NotificationItem[] }>()
        return response.data
      } catch (error) {
        if (error instanceof HTTPError && error.response.status === 404) {
          return []
        }
        throw error
      }
    },
  })
}

const OVERVIEW_TABS = [
  { id: 'cobertura', label: 'Cobertura', icon: ShieldCheck },
  { id: 'alertas', label: 'Alertas', icon: AlertTriangle },
  { id: 'atividade', label: 'Atividade', icon: Bell },
] as const

export default function OverviewPage() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const accessToken = useAuthStore((state) => state.accessToken)
  const userRole = useAuthStore((state) => state.user?.role)
  const canLoadData =
    isAuthenticated && Boolean(accessToken) && (userRole === 'ADMIN' || userRole === 'MANAGER')

  const [activeTab, setActiveTab] = useState<string>('cobertura')

  const { data: stats, isLoading: statsLoading } = useOverviewStats(canLoadData)
  const { data: notifications, isLoading: notificationsLoading } = useRecentNotifications(canLoadData)

  const alerts = useMemo(() => {
    if (!stats) return []

    const items: string[] = []
    if (stats.pendingConfirmations > 0) {
      items.push(`${stats.pendingConfirmations} confirmação(ões) pendente(s) de validação.`)
    }
    if (stats.occupancyRate < 85) {
      items.push(`Taxa de ocupação em ${stats.occupancyRate}%. Avalie reforços de cobertura.`)
    }
    if (stats.openSlots > 0) {
      items.push(`${stats.openSlots} vaga(s) em aberto nas escalas publicadas.`)
    }

    return items
  }, [stats])

  const unreadCount = (notifications ?? []).filter((n) => !n.readAt).length

  const tabsWithBadges = OVERVIEW_TABS.map((tab) => {
    if (tab.id === 'alertas') {
      return { ...tab, label: alerts.length > 0 ? `Alertas · ${alerts.length}` : 'Alertas' }
    }
    if (tab.id === 'atividade') {
      return { ...tab, label: unreadCount > 0 ? `Atividade · ${unreadCount}` : 'Atividade' }
    }
    return { ...tab }
  })

  const kpis = [
    {
      title: 'Profissionais',
      value: stats?.totalProfessionals ?? 0,
      icon: Users,
      color: 'brand' as const,
      subtitle: 'Corpo clínico ativo',
      tooltip: 'Total de profissionais ativos na organização.',
    },
    {
      title: 'Setores',
      value: stats?.totalLocations ?? 0,
      icon: MapPin,
      color: 'green' as const,
      subtitle: 'Unidades em operação',
      tooltip: 'Locais ativos cadastrados para escalas.',
    },
    {
      title: 'Escalas',
      value: stats?.activeSchedules ?? 0,
      icon: CalendarCheck2,
      color: 'green' as const,
      subtitle: 'Publicadas',
      tooltip: 'Escalas com status publicado.',
    },
    {
      title: 'Custo mensal',
      value: stats ? formatCurrency(stats.monthlyCost) : '—',
      icon: Activity,
      color: 'amber' as const,
      subtitle: 'Assinatura vigente',
      tooltip: 'Valor de assinatura do plano vigente.',
    },
  ]

  return (
    <>
      <Header title="Central Operacional" subtitle={formatDate(new Date(), "EEEE, dd 'de' MMMM")} />

      <PageTransition>
        <div className="flex flex-col gap-4 p-4 sm:gap-5 sm:p-6 lg:h-[calc(100dvh-118px)] lg:overflow-hidden">
          {/* KPIs compactos — sempre visíveis */}
          <section className="grid shrink-0 grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {kpis.map((kpi, index) => (
              <KpiCard
                key={kpi.title}
                title={kpi.title}
                value={statsLoading ? '—' : kpi.value}
                icon={kpi.icon}
                color={kpi.color}
                subtitle={kpi.subtitle}
                tooltip={kpi.tooltip}
                index={index}
              />
            ))}
          </section>

          {/* Card compartimentado com abas */}
          <section className="card-base flex min-h-0 flex-1 flex-col p-4 sm:p-5">
            <div className="shrink-0">
              <AnimatedTabs
                tabs={tabsWithBadges}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                layoutId="overview-tab"
              />
            </div>

            <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
              <TabContent activeTab={activeTab}>
                {activeTab === 'cobertura' && (
                  <CoberturaPanel stats={stats} loading={statsLoading} />
                )}

                {activeTab === 'alertas' && (
                  <AlertasPanel alerts={alerts} loading={statsLoading} />
                )}

                {activeTab === 'atividade' && (
                  <AtividadePanel notifications={notifications ?? []} loading={notificationsLoading} />
                )}
              </TabContent>
            </div>
          </section>
        </div>
      </PageTransition>
    </>
  )
}

function CoberturaPanel({
  stats,
  loading,
}: {
  stats?: TenantStatsResponse & OccupancyResponse
  loading: boolean
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-foreground text-base font-bold sm:text-lg">
            Cobertura assistencial
          </h2>
          <p className="text-muted-foreground text-xs sm:text-sm">
            Capacidade atual de cobertura da organização.
          </p>
        </div>
        <Badge className="border-brand-200 bg-brand-50 text-brand-700 shrink-0">
          {loading ? '—' : `${stats?.occupancyRate ?? 0}% ocupação`}
        </Badge>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-3 w-full rounded-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : (
        <>
          <div className="bg-muted h-3 overflow-hidden rounded-full">
            <div
              className="bg-brand-500 h-full rounded-full transition-all"
              style={{ width: `${stats?.occupancyRate ?? 0}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <MetricBlock label="Preenchidas" value={stats?.filledSlots ?? 0} tone="brand" />
            <MetricBlock label="Em aberto" value={stats?.openSlots ?? 0} tone="amber" />
            <MetricBlock label="Total de vagas" value={stats?.totalSlots ?? 0} tone="neutral" />
          </div>
        </>
      )}
    </div>
  )
}

function MetricBlock({
  label,
  value,
  tone,
}: {
  label: string
  value: number | string
  tone: 'brand' | 'amber' | 'neutral'
}) {
  const toneClass =
    tone === 'brand'
      ? 'text-brand-700 dark:text-brand-300'
      : tone === 'amber'
        ? 'text-status-warning'
        : 'text-foreground'

  return (
    <div className="bg-background/60 rounded-xl px-3 py-3 shadow-sm">
      <p className={`font-display text-xl font-bold sm:text-2xl ${toneClass}`}>{value}</p>
      <p className="text-muted-foreground mt-0.5 text-[11px] uppercase tracking-wide">{label}</p>
    </div>
  )
}

function AlertasPanel({ alerts, loading }: { alerts: string[]; loading: boolean }) {
  return (
    <div className="space-y-3">
      <div>
        <h2 className="font-display text-foreground text-base font-bold sm:text-lg">
          Alertas operacionais
        </h2>
        <p className="text-muted-foreground text-xs sm:text-sm">
          Pontos que merecem acompanhamento imediato.
        </p>
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : alerts.length === 0 ? (
        <div className="text-muted-foreground bg-background/60 flex items-center gap-2 rounded-xl border border-dashed border-border p-4 text-sm">
          <ShieldCheck className="text-status-success h-4 w-4 shrink-0" />
          Nenhum alerta crítico no momento.
        </div>
      ) : (
        <div className="space-y-2">
          {alerts.map((alert) => (
            <div
              key={alert}
              className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-900/20 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{alert}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function AtividadePanel({
  notifications,
  loading,
}: {
  notifications: NotificationItem[]
  loading: boolean
}) {
  return (
    <div className="space-y-3">
      <div>
        <h2 className="font-display text-foreground text-base font-bold sm:text-lg">
          Atividade recente
        </h2>
        <p className="text-muted-foreground text-xs sm:text-sm">
          Últimas notificações da organização.
        </p>
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : notifications.length === 0 ? (
        <div className="text-muted-foreground bg-background/60 rounded-xl border border-dashed border-border p-4 text-sm">
          Ainda não há atividade registrada para esta organização.
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((item) => (
            <article
              key={item.id}
              className="bg-background/60 rounded-xl px-3 py-2.5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-foreground text-sm font-medium">{item.title}</p>
                {!item.readAt ? (
                  <Badge className="border-brand-200 bg-brand-50 text-brand-700 shrink-0">
                    Nova
                  </Badge>
                ) : null}
              </div>
              <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">{item.body}</p>
              <p className="text-muted-foreground mt-1 text-[11px]">
                {new Date(item.createdAt).toLocaleString('pt-BR')}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
