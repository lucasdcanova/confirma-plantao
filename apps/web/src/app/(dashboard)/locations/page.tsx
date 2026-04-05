'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  AlertTriangle,
  Gauge,
  Landmark,
  PencilLine,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/layout/header'
import { PageTransition, StaggerItem, StaggerList } from '@/components/shared/page-transition'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { LoadingButton } from '@/components/ui/loading-button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { mapApiLocationToManager } from '@/lib/backend-mappers'
import { getApiClient } from '@/lib/api'
import { useSchedulesStore } from '@/store/schedules.store'
import { useAuthStore } from '@/store/auth.store'
import {
  useLocationsStore,
  type LocationCriticality,
  type LocationEditorInput,
  type ManagerLocation,
} from '@/store/locations.store'
import { useProfessionalsStore } from '@/store/professionals.store'
import { cn, formatCurrency } from '@/lib/utils'

type LocationProfessional = {
  id: string
  userId: string
  user: { id: string; name: string; specialty?: string; crm?: string }
}

type ApiLocation = {
  id: string
  name: string
  isActive?: boolean
  createdAt?: string
  updatedAt?: string
}

const CRITICALITY_OPTIONS: Array<LocationCriticality> = ['Alta', 'Média', 'Baixa']

const criticalityClassName: Record<LocationCriticality, string> = {
  Alta: 'border border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-900/30 dark:text-red-300',
  Média:
    'border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-900/30 dark:text-amber-300',
  Baixa:
    'border border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-900/30 dark:text-green-300',
}

type LocationFormState = {
  name: string
}

function toFormState(location?: ManagerLocation): LocationFormState {
  if (!location) {
    return {
      name: '',
    }
  }

  return {
    name: location.name,
  }
}

function LocationEditorCard({
  mode,
  initialLocation,
  onSubmit,
  onCancel,
}: {
  mode: 'create' | 'edit'
  initialLocation?: ManagerLocation
  onSubmit: (input: LocationEditorInput) => Promise<void>
  onCancel: () => void
}) {
  const [form, setForm] = useState<LocationFormState>(() => toFormState(initialLocation))
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    setForm(toFormState(initialLocation))
    setError(null)
  }, [initialLocation])

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      setError('Informe o nome do setor.')
      return
    }

    setError(null)
    setIsSubmitting(true)
    try {
      await onSubmit({
        name: form.name,
        criticality: initialLocation?.criticality ?? 'Média',
        occupancyRate: initialLocation?.occupancyRate ?? 0,
        pendingShifts: initialLocation?.pendingShifts ?? 0,
        activeProfessionals: initialLocation?.activeProfessionals ?? 0,
        monthlyCost: initialLocation?.monthlyCost ?? 0,
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="card-base border-brand-200/60 p-5"
    >
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-display text-foreground text-base font-semibold">
          {mode === 'create' ? 'Incluir novo setor' : 'Editar setor'}
        </h3>
        <button
          type="button"
          onClick={onCancel}
          className="text-muted-foreground hover:bg-accent hover:text-foreground inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors"
          aria-label="Fechar edição"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor={`location-name-${mode}`}>Nome do setor</Label>
          <Input
            id={`location-name-${mode}`}
            value={form.name}
            onChange={(event) =>
              setForm((prev) => ({
                ...prev,
                name: event.target.value,
              }))
            }
            placeholder="Ex.: UTI Adulto"
          />
        </div>
      </div>

      <p className="mt-3 rounded-md border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
        Criticidade e indicadores operacionais serão calculados automaticamente com base em dados
        reais da operação.
      </p>

      {error && (
        <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <LoadingButton type="button" className="gap-1.5" onClick={() => void handleSubmit()} loading={isSubmitting} loadingText={mode === 'create' ? 'Criando...' : 'Salvando...'}>
          <Plus className="h-4 w-4" />
          {mode === 'create' ? 'Incluir setor' : 'Salvar setor'}
        </LoadingButton>
      </div>
    </motion.div>
  )
}

export default function LocationsPage() {
  const locations = useLocationsStore((state) => state.locations)
  const hasFetched = useLocationsStore((state) => state.hasFetched)
  const setLocations = useLocationsStore((state) => state.setLocations)
  const schedules = useSchedulesStore((state) => state.schedules)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const accessToken = useAuthStore((state) => state.accessToken)

  const [search, setSearch] = useState('')
  const [criticalityFilter, setCriticalityFilter] = useState<LocationCriticality | 'all'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [editingLocationId, setEditingLocationId] = useState<string | null>(null)
  const [isSyncingLocations, setIsSyncingLocations] = useState(false)
  const [togglingLocationId, setTogglingLocationId] = useState<string | null>(null)
  const [deletingLocationId, setDeletingLocationId] = useState<string | null>(null)

  // Professional management state
  const [expandedLocationId, setExpandedLocationId] = useState<string | null>(null)
  const [locationProfessionals, setLocationProfessionals] = useState<Map<string, LocationProfessional[]>>(new Map())
  const [isLoadingProfessionals, setIsLoadingProfessionals] = useState(false)
  const [addingProfessionalToLocationId, setAddingProfessionalToLocationId] = useState<string | null>(null)
  const [removingProfessionalKey, setRemovingProfessionalKey] = useState<string | null>(null)

  const allProfessionals = useProfessionalsStore((state) => state.professionals)

  const syncLocationsFromApi = useCallback(async () => {
    if (!isAuthenticated || !accessToken) return

    setIsSyncingLocations(true)
    try {
      const api = getApiClient()
      const response = await api.get('locations').json<ApiLocation[]>()
      setLocations(response.map((location) => mapApiLocationToManager(location)))
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Falha ao carregar setores da organização.',
      )
    } finally {
      setIsSyncingLocations(false)
    }
  }, [accessToken, isAuthenticated, setLocations])

  useEffect(() => {
    if (hasFetched) return
    void syncLocationsFromApi()
  }, [hasFetched, syncLocationsFromApi])

  const loadLocationProfessionals = useCallback(async (locationId: string) => {
    setIsLoadingProfessionals(true)
    try {
      const api = getApiClient()
      const data = await api.get(`locations/${locationId}/professionals`).json<LocationProfessional[]>()
      setLocationProfessionals((prev) => new Map(prev).set(locationId, data))
    } catch {
      // silently fail – section will show empty
    } finally {
      setIsLoadingProfessionals(false)
    }
  }, [])

  const handleAddProfessionalToLocation = async (locationId: string, userId: string) => {
    setAddingProfessionalToLocationId(locationId)
    try {
      const api = getApiClient()
      await api.post(`locations/${locationId}/professionals`, { json: { userId } })
      await loadLocationProfessionals(locationId)
      toast.success('Médico adicionado ao setor')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao adicionar médico ao setor.')
    } finally {
      setAddingProfessionalToLocationId(null)
    }
  }

  const handleRemoveProfessionalFromLocation = async (locationId: string, userId: string) => {
    setRemovingProfessionalKey(`${locationId}-${userId}`)
    try {
      const api = getApiClient()
      await api.delete(`locations/${locationId}/professionals/${userId}`)
      await loadLocationProfessionals(locationId)
      toast.success('Médico removido do setor')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao remover médico do setor.')
    } finally {
      setRemovingProfessionalKey(null)
    }
  }

  const usageByLocation = useMemo(() => {
    const usage = new Map<string, { schedules: number; extras: number }>()

    schedules.forEach((schedule) => {
      const current = usage.get(schedule.locationId) ?? { schedules: 0, extras: 0 }
      usage.set(schedule.locationId, {
        ...current,
        schedules: current.schedules + 1,
      })

      schedule.extraShifts.forEach((extraShift) => {
        const extraCurrent = usage.get(extraShift.locationId) ?? { schedules: 0, extras: 0 }
        usage.set(extraShift.locationId, {
          ...extraCurrent,
          extras: extraCurrent.extras + 1,
        })
      })
    })

    return usage
  }, [schedules])

  const filteredLocations = useMemo(
    () =>
      locations.filter((location) => {
        const matchesSearch = location.name.toLowerCase().includes(search.toLowerCase())
        const matchesCriticality =
          criticalityFilter === 'all' || location.criticality === criticalityFilter
        const matchesStatus =
          statusFilter === 'all' ||
          (statusFilter === 'active' ? location.isActive : !location.isActive)

        return matchesSearch && matchesCriticality && matchesStatus
      }),
    [locations, search, criticalityFilter, statusFilter],
  )

  const activeLocations = locations.filter((location) => location.isActive)
  const avgOccupancy = activeLocations.length
    ? Math.round(
        activeLocations.reduce((sum, location) => sum + location.occupancyRate, 0) /
          activeLocations.length,
      )
    : 0
  const highCriticalityCount = activeLocations.filter(
    (location) => location.criticality === 'Alta',
  ).length
  const totalMonthlyCost = activeLocations.reduce((sum, location) => sum + location.monthlyCost, 0)

  const handleCreateLocation = async (input: LocationEditorInput) => {
    try {
      const api = getApiClient()
      const created = await api
        .post('locations', {
          json: { name: input.name.trim() },
        })
        .json<ApiLocation>()

      const mapped = mapApiLocationToManager(created)
      const current = useLocationsStore.getState().locations
      setLocations([...current.filter((location) => location.id !== mapped.id), mapped])
      setShowCreateForm(false)
      toast.success('Setor incluído com sucesso.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao incluir setor.')
    }
  }

  const handleUpdateLocation = async (locationId: string, input: LocationEditorInput) => {
    try {
      const api = getApiClient()
      const updated = await api
        .patch(`locations/${locationId}`, {
          json: { name: input.name.trim() },
        })
        .json<ApiLocation>()

      const mapped = mapApiLocationToManager(updated)
      const current = useLocationsStore.getState().locations
      setLocations(
        current.map((location) =>
          location.id === locationId ? { ...location, ...mapped } : location,
        ),
      )

      setEditingLocationId(null)
      toast.success('Setor atualizado com sucesso.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao atualizar setor.')
    }
  }

  const handleDeleteLocation = async (location: ManagerLocation) => {
    const usage = usageByLocation.get(location.id) ?? { schedules: 0, extras: 0 }
    const totalLinks = usage.schedules + usage.extras

    if (totalLinks > 0) {
      toast.error(
        'Não é possível excluir este setor porque ele está vinculado a escalas ou turnos extras.',
      )
      return
    }

    const confirmed = window.confirm(
      `Deseja desativar o setor "${location.name}"? Você poderá reativá-lo depois.`,
    )

    if (!confirmed) return

    setDeletingLocationId(location.id)
    try {
      const api = getApiClient()
      await api.delete(`locations/${location.id}`)

      const current = useLocationsStore.getState().locations
      setLocations(
        current.map((item) =>
          item.id === location.id ? { ...item, isActive: false } : item,
        ),
      )
      if (editingLocationId === location.id) setEditingLocationId(null)
      toast.success('Setor desativado com sucesso.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao desativar setor.')
    } finally {
      setDeletingLocationId(null)
    }
  }

  const handleToggleActive = async (location: ManagerLocation) => {
    setTogglingLocationId(location.id)
    try {
      const api = getApiClient()
      const updated = await api
        .patch(`locations/${location.id}`, {
          json: { isActive: !location.isActive },
        })
        .json<ApiLocation>()
      const mapped = mapApiLocationToManager(updated)

      const current = useLocationsStore.getState().locations
      setLocations(
        current.map((item) =>
          item.id === location.id ? { ...item, ...mapped } : item,
        ),
      )

      toast.success(location.isActive ? 'Setor desativado.' : 'Setor reativado.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao alterar status do setor.')
    } finally {
      setTogglingLocationId(null)
    }
  }

  return (
    <>
      <Header
        title="Setores"
        subtitle="Gestão completa para incluir, editar, desativar e excluir setores assistenciais"
      />

      <PageTransition>
        <div className="space-y-5 p-4 sm:p-6">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                label: 'Setores cadastrados',
                value: locations.length,
                icon: Landmark,
                className: 'text-foreground',
              },
              {
                label: 'Setores ativos',
                value: activeLocations.length,
                icon: Activity,
                className: 'text-brand-700',
              },
              {
                label: 'Criticidade alta',
                value: highCriticalityCount,
                icon: ShieldAlert,
                className: 'text-red-600',
              },
              {
                label: 'Custo mensal ativo',
                value: formatCurrency(totalMonthlyCost),
                icon: Gauge,
                className: 'text-foreground',
              },
            ].map((item) => (
              <article key={item.label} className="card-base p-4">
                <div className="flex items-center justify-between">
                  <item.icon className="text-brand-500 h-4 w-4" />
                  <span className={cn('font-display text-xl font-bold', item.className)}>
                    {item.value}
                  </span>
                </div>
                <p className="text-muted-foreground mt-1.5 text-[11px]">{item.label}</p>
              </article>
            ))}
          </section>

          <section className="card-base space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="text-muted-foreground pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar setor..."
                  className="h-9 pl-9 text-sm"
                />
              </div>

              <Button
                size="sm"
                className="gap-1.5"
                onClick={() => setShowCreateForm((prev) => !prev)}
              >
                <Plus className="h-3.5 w-3.5" />
                Novo setor
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="border-border bg-background inline-flex rounded-full border p-1">
                {(['all', ...CRITICALITY_OPTIONS] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setCriticalityFilter(option)}
                    className={cn(
                      'rounded-full px-3 py-1 text-[11px] font-medium transition-all',
                      criticalityFilter === option
                        ? 'bg-foreground text-background'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {option === 'all' ? 'Todas criticidades' : option}
                  </button>
                ))}
              </div>

              <div className="border-border bg-background inline-flex rounded-full border p-1">
                {[
                  { key: 'all', label: 'Todos' },
                  { key: 'active', label: 'Ativos' },
                  { key: 'inactive', label: 'Inativos' },
                ].map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setStatusFilter(option.key as 'all' | 'active' | 'inactive')}
                    className={cn(
                      'rounded-full px-3 py-1 text-[11px] font-medium transition-all',
                      statusFilter === option.key
                        ? 'bg-brand-600 text-white'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <span className="text-muted-foreground ml-auto text-xs">
                {isSyncingLocations ? 'Sincronizando setores...' : 'Ocupação média ativa:'}{' '}
                <strong className="text-foreground">{avgOccupancy}%</strong>
              </span>
            </div>
          </section>

          <AnimatePresence>
            {showCreateForm && (
              <LocationEditorCard
                mode="create"
                onSubmit={(input) => handleCreateLocation(input)}
                onCancel={() => setShowCreateForm(false)}
              />
            )}
          </AnimatePresence>

          <StaggerList className="grid gap-4 lg:grid-cols-2">
            <AnimatePresence mode="popLayout">
              {filteredLocations.map((location) => {
                const usage = usageByLocation.get(location.id) ?? { schedules: 0, extras: 0 }
                const totalLinks = usage.schedules + usage.extras
                const isEditing = editingLocationId === location.id

                if (isEditing) {
                  return (
                    <motion.div key={location.id} layout>
                      <LocationEditorCard
                        mode="edit"
                        initialLocation={location}
                        onSubmit={(input) => handleUpdateLocation(location.id, input)}
                        onCancel={() => setEditingLocationId(null)}
                      />
                    </motion.div>
                  )
                }

                return (
                  <StaggerItem key={location.id}>
                    <motion.article
                      layout
                      whileHover={{ y: -2 }}
                      className={cn(
                        'card-base border-border/80 p-5 transition-all',
                        !location.isActive && 'opacity-70 grayscale-[0.25]',
                      )}
                    >
                      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-foreground text-lg font-bold">
                              {location.name}
                            </h3>
                            <Badge className={criticalityClassName[location.criticality]}>
                              Criticidade {location.criticality}
                            </Badge>
                            <Badge
                              variant="outline"
                              className={cn(
                                location.isActive
                                  ? 'border-green-200 bg-green-50 text-green-700'
                                  : 'border-zinc-200 bg-zinc-50 text-zinc-700',
                              )}
                            >
                              {location.isActive ? 'Ativo' : 'Inativo'}
                            </Badge>
                          </div>
                          <p className="text-muted-foreground mt-1 text-xs">
                            Vínculos: {usage.schedules} escala(s) · {usage.extras} turno(s) extra(s)
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 gap-1.5 text-xs"
                            onClick={() => {
                              const nextId = expandedLocationId === location.id ? null : location.id
                              setExpandedLocationId(nextId)
                              if (nextId) void loadLocationProfessionals(nextId)
                            }}
                          >
                            <Users className="h-3.5 w-3.5" />
                            Médicos
                          </Button>
                          <LoadingButton
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={() => void handleToggleActive(location)}
                            loading={togglingLocationId === location.id}
                            loadingText={location.isActive ? 'Desativando...' : 'Ativando...'}
                          >
                            {location.isActive ? 'Desativar' : 'Ativar'}
                          </LoadingButton>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 gap-1.5 text-xs"
                            onClick={() => setEditingLocationId(location.id)}
                          >
                            <PencilLine className="h-3.5 w-3.5" />
                            Editar
                          </Button>
                          <LoadingButton
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 gap-1.5 text-xs text-red-600 hover:text-red-700"
                            onClick={() => void handleDeleteLocation(location)}
                            disabled={totalLinks > 0}
                            loading={deletingLocationId === location.id}
                            loadingText="Excluindo..."
                            title={
                              totalLinks > 0
                                ? 'Remova vínculos de escala antes de excluir este setor.'
                                : undefined
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Excluir
                          </LoadingButton>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Ocupação assistencial</span>
                          <span className="text-foreground font-medium">
                            {location.occupancyRate}%
                          </span>
                        </div>
                        <div className="bg-muted h-2 overflow-hidden rounded-full">
                          <div
                            className="bg-brand-500 h-full rounded-full"
                            style={{ width: `${location.occupancyRate}%` }}
                          />
                        </div>

                        <div className="grid gap-3 pt-1 text-sm sm:grid-cols-3">
                          <div className="border-border bg-background rounded-xl border px-3 py-2.5">
                            <p className="text-muted-foreground text-[11px]">
                              Profissionais ativos
                            </p>
                            <p className="text-foreground mt-1 inline-flex items-center gap-1 text-sm font-medium">
                              <UserCheck className="text-brand-500 h-3.5 w-3.5" />
                              {location.activeProfessionals}
                            </p>
                          </div>
                          <div className="border-border bg-background rounded-xl border px-3 py-2.5">
                            <p className="text-muted-foreground text-[11px]">Plantões pendentes</p>
                            <p className="text-foreground mt-1 inline-flex items-center gap-1 text-sm font-medium">
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                              {location.pendingShifts}
                            </p>
                          </div>
                          <div className="border-border bg-background rounded-xl border px-3 py-2.5">
                            <p className="text-muted-foreground text-[11px]">Custo mensal</p>
                            <p className="text-foreground mt-1 inline-flex items-center gap-1 text-sm font-medium">
                              <Landmark className="h-3.5 w-3.5 text-emerald-600" />
                              {formatCurrency(location.monthlyCost)}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Collapsible professionals section */}
                      <AnimatePresence>
                        {expandedLocationId === location.id && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="mt-4 border-t border-border pt-4">
                              <p className="text-xs font-semibold text-foreground mb-2">
                                Médicos do setor ({locationProfessionals.get(location.id)?.length ?? 0})
                              </p>

                              {isLoadingProfessionals && !locationProfessionals.has(location.id) ? (
                                <div className="space-y-1.5">
                                  {Array.from({ length: 2 }).map((_, i) => (
                                    // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton list
                                    <Skeleton key={i} className="h-10 w-full rounded-lg" />
                                  ))}
                                </div>
                              ) : (locationProfessionals.get(location.id)?.length ?? 0) === 0 ? (
                                <p className="text-xs text-muted-foreground py-2">
                                  Nenhum médico vinculado a este setor.
                                </p>
                              ) : (
                                <div className="space-y-1.5">
                                  {(locationProfessionals.get(location.id) ?? []).map((lp) => (
                                    <div
                                      key={lp.id}
                                      className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-sm font-medium text-foreground truncate">
                                          {lp.user.name}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                          {lp.user.specialty}
                                          {lp.user.crm ? ` · ${lp.user.crm}` : ''}
                                        </p>
                                      </div>
                                      <LoadingButton
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 text-xs text-red-600 hover:text-red-700"
                                        onClick={() =>
                                          void handleRemoveProfessionalFromLocation(location.id, lp.userId)
                                        }
                                        loading={removingProfessionalKey === `${location.id}-${lp.userId}`}
                                        loadingText="Removendo..."
                                      >
                                        Remover
                                      </LoadingButton>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Add professional select */}
                              {(() => {
                                const assignedUserIds = new Set(
                                  (locationProfessionals.get(location.id) ?? []).map((lp) => lp.userId),
                                )
                                const availableProfessionals = allProfessionals.filter(
                                  (p) =>
                                    p.hospitalStatus === 'ATIVO' &&
                                    !assignedUserIds.has(p.userId),
                                )

                                if (availableProfessionals.length === 0) return null

                                return (
                                  <div className="mt-3">
                                    <select
                                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                                      value=""
                                      disabled={addingProfessionalToLocationId === location.id}
                                      onChange={(e) => {
                                        if (e.target.value) {
                                          void handleAddProfessionalToLocation(
                                            location.id,
                                            e.target.value,
                                          )
                                        }
                                      }}
                                    >
                                      <option value="">
                                        {addingProfessionalToLocationId === location.id
                                          ? 'Adicionando...'
                                          : 'Adicionar médico...'}
                                      </option>
                                      {availableProfessionals.map((p) => (
                                        <option key={p.userId} value={p.userId}>
                                          {p.name} — {p.specialty}
                                          {p.crm ? ` (${p.crm})` : ''}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )
                              })()}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.article>
                  </StaggerItem>
                )
              })}
            </AnimatePresence>
          </StaggerList>

          {!hasFetched && filteredLocations.length === 0 ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton list
                <Skeleton key={i} className="h-[160px] w-full rounded-xl" />
              ))}
            </div>
          ) : filteredLocations.length === 0 ? (
            <div className="card-base py-10 text-center">
              <ShieldAlert className="text-muted-foreground/40 mx-auto mb-3 h-9 w-9" />
              <p className="text-foreground text-sm font-medium">Nenhum setor encontrado</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Ajuste os filtros ou inclua um novo setor para iniciar a gestão.
              </p>
            </div>
          ) : null}
        </div>
      </PageTransition>
    </>
  )
}
