'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  CheckCircle2,
  Clock,
  Plus,
  Search,
  Stethoscope,
  Trash2,
  UserCheck,
  UserPlus,
  X,
  RotateCcw,
  Phone,
  Mail,
} from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/layout/header'
import { PageTransition } from '@/components/shared/page-transition'
import { AnimatedTabs, TabContent } from '@/components/ui/animated-tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { LoadingButton } from '@/components/ui/loading-button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useProfessionalsStore,
  type ProfessionalProfile,
} from '@/store/professionals.store'
import { getApiClient } from '@/lib/api'
import { useAuthStore } from '@/store/auth.store'
import {
  mapApiProfessionalToProfessional,
  type ApiInviteCode,
} from '@/lib/backend-mappers'
import { cn, getInitials } from '@/lib/utils'

const statusConfig: Record<ProfessionalProfile['status'], { color: string; dot: string }> = {
  'Em cobertura': {
    color: 'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-800 dark:bg-cyan-900/20 dark:text-cyan-300',
    dot: 'bg-cyan-500',
  },
  Ativo: {
    color: 'border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-900/20 dark:text-green-300',
    dot: 'bg-green-500',
  },
  Indisponível: {
    color: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
}

const SPECIALTIES = [
  'Anestesiologia','Cardiologia','Cirurgia Geral','Clínica Médica',
  'Emergência','Ginecologia','Intensivista','Neurologia',
  'Ortopedia','Pediatria','Psiquiatria','Radiologia','Outra',
]

type AddProfessionalInput = {
  name: string
  email: string
  crm: string
  specialty: string
  phone?: string
}

function AddProfessionalForm({
  onClose,
  onAddProfessional,
}: {
  onClose: () => void
  onAddProfessional: (input: AddProfessionalInput) => Promise<void>
}) {
  const [form, setForm] = useState({ name: '', email: '', crm: '', specialty: '', phone: '' })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.email.trim() || !form.crm.trim() || !form.specialty.trim()) {
      setError('Preencha nome, e-mail, CRM e especialidade.')
      return
    }

    setError('')
    setIsSubmitting(true)
    try {
      await onAddProfessional(form)
      setSuccess(true)
      setTimeout(() => onClose(), 1000)
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Não foi possível adicionar o profissional.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="card-base border-brand-200/50 p-5"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-brand-600" />
          <h3 className="font-display text-sm font-semibold text-foreground">Adicionar profissional</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-7 w-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-accent"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {success ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <CheckCircle2 className="h-8 w-8 text-status-success" />
          <p className="text-sm font-medium text-foreground">Profissional adicionado!</p>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Nome completo *</Label>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Dra. Maria Silva" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">E-mail *</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="medico@hospital.com.br" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">CRM *</Label>
              <Input value={form.crm} onChange={(e) => setForm((f) => ({ ...f, crm: e.target.value }))} placeholder="CRM-SP 000000" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Especialidade *</Label>
              <select
                value={form.specialty}
                onChange={(e) => setForm((f) => ({ ...f, specialty: e.target.value }))}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Selecione</option>
                {SPECIALTIES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1">
              <Label className="text-xs text-muted-foreground">Telefone (opcional)</Label>
              <Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="(11) 99999-0000" />
            </div>
          </div>
          {error && <p className="mt-2 text-xs text-status-urgent">{error}</p>}
          <div className="mt-4 flex gap-2">
            <LoadingButton size="sm" onClick={() => void handleSubmit()} className="gap-1.5" loading={isSubmitting} loadingText="Salvando...">
              <Plus className="h-3.5 w-3.5" />
              Adicionar à equipe
            </LoadingButton>
            <Button size="sm" variant="ghost" onClick={onClose}>Cancelar</Button>
          </div>
        </>
      )}
    </motion.div>
  )
}

function ProfessionalCard({
  professional,
  onRemove,
  onRestore,
  canRestore = true,
}: {
  professional: ProfessionalProfile
  onRemove: () => Promise<void>
  onRestore: () => Promise<void>
  canRestore?: boolean
}) {
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)
  const [isRestoring, setIsRestoring] = useState(false)
  const isRemoved = professional.hospitalStatus === 'REMOVIDO'
  const status = statusConfig[professional.status]

  const handleRemove = async () => {
    setIsRemoving(true)
    try {
      await onRemove()
      setConfirmRemove(false)
    } finally {
      setIsRemoving(false)
    }
  }

  const handleRestore = async () => {
    setIsRestoring(true)
    try {
      await onRestore()
    } finally {
      setIsRestoring(false)
    }
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: isRemoved ? 0.5 : 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className={cn('card-base p-4', isRemoved && 'grayscale')}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 text-xs font-semibold border border-brand-100 dark:bg-brand-900/20 dark:border-brand-800">
          {getInitials(professional.name)}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-foreground">{professional.name}</p>
            {isRemoved ? (
              <Badge variant="outline" className="text-[10px] border-border text-muted-foreground">Removido</Badge>
            ) : (
              <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium', status.color)}>
                <span className={cn('h-1.5 w-1.5 rounded-full', status.dot)} />
                {professional.status}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">{professional.specialty} · {professional.crm}</p>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            {professional.email && (
              <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" />{professional.email}</span>
            )}
            {professional.phone && (
              <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{professional.phone}</span>
            )}
          </div>
          {!isRemoved && (
            <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <UserCheck className="h-3 w-3 text-green-600" />{professional.acceptanceRate}% aceite
              </span>
              <span className="inline-flex items-center gap-1">
                <Stethoscope className="h-3 w-3 text-brand-500" />{professional.completedShifts} plantões
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />Disp. {professional.nextAvailability}
              </span>
            </div>
          )}
        </div>

        <div className="shrink-0">
          {isRemoved && canRestore ? (
            <LoadingButton
              variant="outline"
              size="sm"
              onClick={() => void handleRestore()}
              loading={isRestoring}
              loadingText="Restaurando..."
              className="h-auto rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" />Restaurar
            </LoadingButton>
          ) : isRemoved ? null : confirmRemove ? (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">Confirmar?</span>
              <LoadingButton
                variant="ghost"
                size="sm"
                onClick={() => void handleRemove()}
                loading={isRemoving}
                loadingText="Removendo..."
                className="h-auto rounded-md bg-red-50 px-2 py-1 text-[11px] font-medium text-status-urgent hover:bg-red-100"
              >
                Sim
              </LoadingButton>
              <button
                type="button"
                onClick={() => setConfirmRemove(false)}
                className="rounded-md px-1.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                Não
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmRemove(true)}
              className="h-8 w-8 flex items-center justify-center rounded-lg text-muted-foreground/40 hover:text-status-urgent hover:bg-red-50 transition-colors"
              aria-label={`Remover ${professional.name}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  )
}

const PROFESSIONALS_TABS = [
  { id: 'equipe', label: 'Equipe', icon: UserCheck },
  { id: 'convites', label: 'Convites', icon: UserPlus },
] as const

export default function ProfessionalsPage() {
  const { professionals, setProfessionals, hasFetched } = useProfessionalsStore()
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const accessToken = useAuthStore((state) => state.accessToken)
  const [activeTab, setActiveTab] = useState<string>('equipe')
  const [apiInviteCodes, setApiInviteCodes] = useState<ApiInviteCode[]>([])
  const [isLoadingRemote, setIsLoadingRemote] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'ativos' | 'todos' | 'removidos'>('ativos')
  const [showAddForm, setShowAddForm] = useState(false)
  const [inviteSectorName, setInviteSectorName] = useState('')
  const [latestInviteCode, setLatestInviteCode] = useState('')
  const [isGeneratingInvite, setIsGeneratingInvite] = useState(false)

  const inviteCodes = useMemo(() => {
    return apiInviteCodes.map((invite) => ({
      id: invite.id,
      code: invite.code,
      sectorName: invite.sectorName,
      issuedBy: invite.issuedByName,
      expiresAt: invite.expiresAt.slice(0, 10),
      status: invite.status === 'ACTIVE' ? 'ATIVO' : invite.status === 'USED' ? 'UTILIZADO' : 'EXPIRADO',
    }))
  }, [apiInviteCodes])

  const loadRemoteData = useCallback(async () => {
    if (!isAuthenticated || !accessToken) return
    setIsLoadingRemote(true)
    try {
      const api = getApiClient()
      const [usersResponse, invitesResponse] = await Promise.all([
        api
          .get('users', { searchParams: { role: 'PROFESSIONAL', limit: 100 } })
          .json<{ data: Array<{ id: string; name: string; email: string; crm?: string | null; specialty?: string | null; phone?: string | null; isActive?: boolean }> }>(),
        api.get('users/invite-codes').json<ApiInviteCode[]>(),
      ])

      const mappedProfessionals = usersResponse.data.map((professional) =>
        mapApiProfessionalToProfessional(professional),
      )
      setProfessionals(mappedProfessionals)
      setApiInviteCodes(invitesResponse)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao carregar equipe da organização.')
    } finally {
      setIsLoadingRemote(false)
    }
  }, [accessToken, isAuthenticated, setProfessionals])

  useEffect(() => {
    if (hasFetched) return
    void loadRemoteData()
  }, [hasFetched, loadRemoteData])

  const handleAddProfessional = async (input: AddProfessionalInput) => {
    const api = getApiClient()
    await api.post('users/invite', {
      json: {
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        role: 'PROFESSIONAL',
        specialty: input.specialty.trim(),
        crm: input.crm.trim(),
        phone: input.phone?.trim() || undefined,
      },
    })
    await loadRemoteData()
  }

  const handleRemoveProfessional = async (professionalId: string) => {
    try {
      const api = getApiClient()
      await api.delete(`users/${professionalId}`)
      await loadRemoteData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao remover profissional.')
    }
  }

  const handleRestoreProfessional = async (professionalId: string) => {
    try {
      const api = getApiClient()
      await api.post(`users/${professionalId}/reactivate`)
      await loadRemoteData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao restaurar profissional.')
    }
  }

  const filtered = professionals.filter((p) => {
    const q = search.toLowerCase()
    const matchesSearch = !q || p.name.toLowerCase().includes(q) || p.specialty.toLowerCase().includes(q) || p.crm.toLowerCase().includes(q)
    if (filter === 'ativos') return matchesSearch && p.hospitalStatus === 'ATIVO'
    if (filter === 'removidos') return matchesSearch && p.hospitalStatus === 'REMOVIDO'
    return matchesSearch
  })

  const activeCount = professionals.filter((p) => p.hospitalStatus === 'ATIVO').length
  const onDutyCount = professionals.filter((p) => p.status === 'Em cobertura' && p.hospitalStatus === 'ATIVO').length
  const avgAcceptance = activeCount > 0
    ? Math.round(professionals.filter((p) => p.hospitalStatus === 'ATIVO').reduce((s, p) => s + p.acceptanceRate, 0) / activeCount)
    : 0
  const removedCount = professionals.filter((p) => p.hospitalStatus === 'REMOVIDO').length
  const inviteSectorSuggestions = Array.from(
    new Set(
      [
        ...inviteCodes.map((invite) => invite.sectorName),
        ...professionals
          .map((professional) => professional.specialty.trim())
          .filter((specialty) => specialty.length > 0),
      ].filter((name) => name.trim().length > 0),
    ),
  )

  const handleGenerateInviteCode = async () => {
    setIsGeneratingInvite(true)
    try {
      const fallbackSectorName = inviteSectorName.trim() || inviteSectorSuggestions[0] || 'Equipe Geral'
      const api = getApiClient()
      const invite = await api
        .post('users/invite-codes', {
          json: {
            sectorName: fallbackSectorName,
            expirationDays: 14,
          },
        })
        .json<ApiInviteCode>()

      setLatestInviteCode(invite.code)
      setInviteSectorName('')
      await loadRemoteData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao gerar código de convite.')
    } finally {
      setIsGeneratingInvite(false)
    }
  }

  return (
    <>
      <Header title="Equipe Médica" subtitle="Adicione, remova e acompanhe os profissionais da escala" />

      <PageTransition>
        <div className="flex h-[calc(100dvh-190px)] flex-col gap-4 overflow-hidden p-4 sm:p-6 lg:h-[calc(100dvh-118px)]">
          {/* Stats compactos */}
          <section className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {[
              { label: 'Ativos', value: activeCount, color: 'text-foreground' },
              { label: 'Em cobertura', value: onDutyCount, color: 'text-cyan-600' },
              { label: 'Aceite médio', value: `${avgAcceptance}%`, color: 'text-green-600' },
              { label: 'Removidos', value: removedCount, color: 'text-muted-foreground' },
            ].map((stat) => (
              <div key={stat.label} className="card-base px-3 py-2.5 sm:px-4 sm:py-3">
                <p className={cn('font-display text-xl font-bold sm:text-2xl', stat.color)}>{stat.value}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5 uppercase tracking-wide">{stat.label}</p>
              </div>
            ))}
          </section>

          <div className="shrink-0">
            <AnimatedTabs
              tabs={[...PROFESSIONALS_TABS]}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              layoutId="professionals-tab"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-hidden">
            <TabContent activeTab={activeTab} className="h-full overflow-hidden">
              {activeTab === 'equipe' && (
                <div className="flex h-full flex-col gap-3">
                  {/* Toolbar */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                      <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Nome, CRM ou especialidade..."
                        className="pl-9 h-9 text-sm"
                      />
                    </div>
                    <div className="inline-flex rounded-full border border-border bg-background p-1">
                      {(['ativos', 'todos', 'removidos'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setFilter(f)}
                          className={cn(
                            'rounded-full px-3 py-1 text-[11px] font-medium capitalize transition-all',
                            filter === f ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {f === 'ativos' ? 'Ativos' : f === 'removidos' ? 'Removidos' : 'Todos'}
                        </button>
                      ))}
                    </div>
                    <Button size="sm" onClick={() => setShowAddForm((v) => !v)} className="gap-1.5 shrink-0">
                      <Plus className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Adicionar médico</span>
                      <span className="sm:hidden">Adicionar</span>
                    </Button>
                  </div>

                  {/* Add form — aparece como expansão controlada */}
                  <AnimatePresence>
                    {showAddForm && (
                      <AddProfessionalForm
                        onClose={() => setShowAddForm(false)}
                        onAddProfessional={handleAddProfessional}
                      />
                    )}
                  </AnimatePresence>

                  {/* Professional list — scroll interno */}
                  <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                    {!hasFetched ? (
                      <>
                        {Array.from({ length: 3 }).map((_, i) => (
                          // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton list
                          <Skeleton key={i} className="h-[88px] w-full rounded-xl" />
                        ))}
                      </>
                    ) : (
                      <AnimatePresence mode="popLayout">
                        {filtered.map((p) => (
                          <ProfessionalCard
                            key={p.id}
                            professional={p}
                            onRemove={() => handleRemoveProfessional(p.id)}
                            onRestore={() => handleRestoreProfessional(p.id)}
                            canRestore
                          />
                        ))}
                      </AnimatePresence>
                    )}
                    {hasFetched && filtered.length === 0 && (
                      <div className="card-base p-10 text-center text-muted-foreground text-sm">
                        {search ? 'Nenhum profissional encontrado.' : 'Nenhum profissional nesta categoria.'}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'convites' && (
                <div className="flex h-full flex-col gap-3">
                  <section className="card-base shrink-0 p-4 sm:p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <h2 className="font-display text-base font-semibold text-foreground">Convites para cadastro médico</h2>
                        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                          Compartilhe os códigos com médicos para auto-cadastro via <code className="text-xs bg-muted px-1 py-0.5 rounded">/invite</code>.
                        </p>
                      </div>
                      <div className="w-full space-y-2 sm:max-w-xs">
                        <div className="space-y-1">
                          <Label htmlFor="inviteSectorName" className="text-xs text-muted-foreground">
                            Setor / especialidade
                          </Label>
                          <Input
                            id="inviteSectorName"
                            value={inviteSectorName}
                            onChange={(event) => setInviteSectorName(event.target.value)}
                            placeholder="Ex.: UTI Adulto"
                            list="invite-sector-suggestions"
                            className="h-9"
                          />
                          {inviteSectorSuggestions.length > 0 ? (
                            <datalist id="invite-sector-suggestions">
                              {inviteSectorSuggestions.map((sector) => (
                                <option key={sector} value={sector} />
                              ))}
                            </datalist>
                          ) : null}
                        </div>
                        <LoadingButton size="sm" className="gap-1.5 w-full sm:w-auto" onClick={() => void handleGenerateInviteCode()} loading={isGeneratingInvite} loadingText="Gerando...">
                          <Plus className="h-3.5 w-3.5" />
                          Gerar código
                        </LoadingButton>
                      </div>
                    </div>
                    {latestInviteCode ? (
                      <p className="mt-3 text-xs text-muted-foreground">
                        Último código gerado: <code className="bg-muted px-1 py-0.5 rounded font-mono">{latestInviteCode}</code>
                      </p>
                    ) : null}
                  </section>

                  {/* Lista de convites — scroll interno */}
                  <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                    {inviteCodes.length === 0 ? (
                      <div className="text-muted-foreground bg-background/60 rounded-xl border border-dashed border-border p-6 text-center text-sm">
                        Nenhum código de convite gerado ainda.
                      </div>
                    ) : (
                      <div className="grid gap-2 md:grid-cols-2">
                        {inviteCodes.map((invite) => (
                          <article key={invite.id} className="rounded-xl bg-background p-3 shadow-sm">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{invite.sectorName}</p>
                                <p className="text-xs text-muted-foreground font-mono mt-0.5 truncate">{invite.code}</p>
                              </div>
                              <Badge className={invite.status === 'ATIVO'
                                ? 'border border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-900/30 dark:text-green-300'
                                : 'border border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400'
                              }>
                                {invite.status}
                              </Badge>
                            </div>
                            <p className="mt-2 text-[11px] text-muted-foreground">
                              Emitido por {invite.issuedBy} · expira em {invite.expiresAt}
                            </p>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </TabContent>
          </div>
        </div>
      </PageTransition>
    </>
  )
}
