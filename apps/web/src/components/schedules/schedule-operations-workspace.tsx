'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Layers3,
  Stethoscope,
  UserMinus2,
  UserPlus2,
  Users2,
} from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn, formatCurrency, formatDate, getInitials } from '@/lib/utils'
import type { ProfessionalProfile } from '@/store/professionals.store'
import type { ManagerSchedule } from '@/store/schedules.store'

type ScheduleShift = NonNullable<ManagerSchedule['shifts']>[number]
type ScheduleConfirmation = NonNullable<ScheduleShift['confirmations']>[number]

type WorkspaceFeedback =
  | {
      tone: 'success' | 'error'
      message: string
    }
  | null

type ScheduleOperationsWorkspaceProps = {
  schedule: ManagerSchedule
  professionals: ProfessionalProfile[]
  locationNameById: Map<string, string>
  highlightOnboarding?: boolean
  onAssignProfessional: (shiftId: string, userId: string) => Promise<void>
  onUnassignProfessional: (confirmationId: string) => Promise<void>
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

function dateKey(value: string) {
  return value.slice(0, 10)
}

function getShiftConfirmations(shift: ScheduleShift) {
  return (shift.confirmations ?? []).filter((confirmation) => confirmation.status === 'ACCEPTED')
}

function toCalendarDate(value: string) {
  return parseISO(`${dateKey(value)}T00:00:00`)
}

function getShiftFillRatio(shift: ScheduleShift) {
  const confirmed = getShiftConfirmations(shift).length
  if (!shift.requiredCount) return 0
  return Math.min(1, confirmed / shift.requiredCount)
}

export function ScheduleOperationsWorkspace({
  schedule,
  professionals,
  locationNameById,
  highlightOnboarding = false,
  onAssignProfessional,
  onUnassignProfessional,
}: ScheduleOperationsWorkspaceProps) {
  const [currentMonth, setCurrentMonth] = useState(() => toCalendarDate(schedule.startDate))
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null)
  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null)
  const [professionalSearch, setProfessionalSearch] = useState('')
  const [feedback, setFeedback] = useState<WorkspaceFeedback>(null)
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null)

  const shifts = useMemo(
    () =>
      [...(schedule.shifts ?? [])].sort((a, b) =>
        `${a.date}-${a.startTime}`.localeCompare(`${b.date}-${b.startTime}`),
      ),
    [schedule.shifts],
  )

  const firstPriorityShift = useMemo(() => {
    return (
      shifts.find((shift) => getShiftConfirmations(shift).length < shift.requiredCount) ?? shifts[0] ?? null
    )
  }, [shifts])

  useEffect(() => {
    setCurrentMonth(toCalendarDate(schedule.startDate))
    setSelectedDateKey(null)
    setSelectedShiftId(null)
    setProfessionalSearch('')
    setFeedback(null)
  }, [schedule.id, schedule.startDate])

  useEffect(() => {
    if (!firstPriorityShift) {
      setSelectedDateKey(null)
      setSelectedShiftId(null)
      return
    }

    setSelectedDateKey((current) => current ?? firstPriorityShift.date)
    setSelectedShiftId((current) => current ?? firstPriorityShift.id)
  }, [firstPriorityShift])

  const shiftsByDay = useMemo(() => {
    const map = new Map<string, ScheduleShift[]>()
    shifts.forEach((shift) => {
      const key = dateKey(shift.date)
      const bucket = map.get(key) ?? []
      bucket.push(shift)
      map.set(key, bucket)
    })
    return map
  }, [shifts])

  const totalSlots = useMemo(
    () => shifts.reduce((acc, shift) => acc + shift.requiredCount, 0),
    [shifts],
  )
  const filledSlots = useMemo(
    () => shifts.reduce((acc, shift) => acc + getShiftConfirmations(shift).length, 0),
    [shifts],
  )
  const pendingSlots = Math.max(0, totalSlots - filledSlots)
  const assignedDoctorsCount = useMemo(
    () =>
      new Set(
        shifts.flatMap((shift) => getShiftConfirmations(shift).map((confirmation) => confirmation.userId)),
      ).size,
    [shifts],
  )

  const selectedDate = selectedDateKey ? toCalendarDate(selectedDateKey) : null
  const selectedDayShifts = selectedDateKey ? shiftsByDay.get(selectedDateKey) ?? [] : []
  const selectedShift =
    (selectedShiftId ? shifts.find((shift) => shift.id === selectedShiftId) : null) ??
    selectedDayShifts[0] ??
    null

  useEffect(() => {
    if (!selectedDayShifts.length) {
      setSelectedShiftId(null)
      return
    }

    if (selectedShiftId && selectedDayShifts.some((shift) => shift.id === selectedShiftId)) {
      return
    }

    const nextPriorityShift =
      selectedDayShifts.find((shift) => getShiftConfirmations(shift).length < shift.requiredCount) ??
      selectedDayShifts[0]

    setSelectedShiftId(nextPriorityShift?.id ?? null)
  }, [selectedDayShifts, selectedShiftId])

  const monthStart = startOfMonth(currentMonth)
  const monthEnd = endOfMonth(currentMonth)
  const calendarGridDays = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 0 }),
    end: endOfWeek(monthEnd, { weekStartsOn: 0 }),
  })

  const professionalRows = useMemo(() => {
    const normalizedSearch = professionalSearch.trim().toLowerCase()
    const activeProfessionals = professionals.filter(
      (professional) => professional.hospitalStatus === 'ATIVO',
    )
    const selectedConfirmations = selectedShift ? getShiftConfirmations(selectedShift) : []

    return activeProfessionals
      .filter((professional) => {
        if (!normalizedSearch) return true
        return [professional.name, professional.specialty, professional.crm, professional.email]
          .join(' ')
          .toLowerCase()
          .includes(normalizedSearch)
      })
      .map((professional) => {
        const confirmation = selectedConfirmations.find(
          (item) => item.userId === professional.userId || item.userId === professional.id,
        )

        return {
          professional,
          confirmation,
          isAssigned: Boolean(confirmation),
        }
      })
      .sort((a, b) => Number(b.isAssigned) - Number(a.isAssigned) || a.professional.name.localeCompare(b.professional.name))
  }, [professionalSearch, professionals, selectedShift])

  const handlePickPriorityShift = () => {
    if (!firstPriorityShift) return
    setCurrentMonth(toCalendarDate(firstPriorityShift.date))
    setSelectedDateKey(firstPriorityShift.date)
    setSelectedShiftId(firstPriorityShift.id)
  }

  const runAssign = async (shift: ScheduleShift, professional: ProfessionalProfile) => {
    const actionKey = `assign-${shift.id}-${professional.userId}`
    setPendingActionKey(actionKey)
    setFeedback(null)

    try {
      await onAssignProfessional(shift.id, professional.userId)
      setFeedback({
        tone: 'success',
        message: `${professional.name} foi designado para ${formatDate(shift.date)} às ${shift.startTime}.`,
      })
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Não foi possível designar o profissional.',
      })
    } finally {
      setPendingActionKey(null)
    }
  }

  const runUnassign = async (shift: ScheduleShift, confirmation: ScheduleConfirmation) => {
    const actionKey = `remove-${confirmation.id}`
    setPendingActionKey(actionKey)
    setFeedback(null)

    try {
      await onUnassignProfessional(confirmation.id)
      setFeedback({
        tone: 'success',
        message: `${confirmation.user?.name ?? 'O profissional'} foi removido do plantão de ${formatDate(shift.date)}.`,
      })
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Não foi possível remover a designação.',
      })
    } finally {
      setPendingActionKey(null)
    }
  }

  if (shifts.length === 0) {
    return (
      <section className="rounded-[28px] border border-dashed border-border bg-card p-6 shadow-card">
        <div className="max-w-2xl space-y-2">
          <Badge variant="outline" className="border-brand-200 bg-brand-50 text-brand-700">
            Operação da escala
          </Badge>
          <h2 className="font-display text-2xl font-bold text-foreground">
            Ainda não existem plantões materializados para esta escala.
          </h2>
          <p className="text-sm text-muted-foreground">
            Revise datas, cobertura e duração dos plantões. A partir dessas informações o sistema
            gera automaticamente os períodos que depois recebem médicos.
          </p>
        </div>
      </section>
    )
  }

  return (
    <section className="space-y-5">
      {highlightOnboarding ? (
        <div className="overflow-hidden rounded-[30px] border border-emerald-200/80 bg-[linear-gradient(135deg,rgba(236,253,245,0.98),rgba(255,247,237,0.92),rgba(239,246,255,0.96))] p-6 shadow-[0_18px_60px_rgba(15,23,42,0.12)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-3">
              <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
                Próximo passo da criação
              </Badge>
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  Escala salva. Agora distribua os médicos por período de plantão.
                </h2>
                <p className="text-sm leading-6 text-slate-600">
                  O painel abaixo já mostra todos os plantões gerados para a escala. Clique em um dia,
                  abra o plantão desejado e faça a designação sem sair da mesma tela.
                </p>
              </div>
            </div>

            <Button
              type="button"
              className="h-11 gap-2 bg-slate-900 text-white hover:bg-slate-800"
              onClick={handlePickPriorityShift}
            >
              <UserPlus2 className="h-4 w-4" />
              Começar alocação
            </Button>
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-[32px] border border-slate-200/80 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(248,250,252,0.96))] shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
        <div className="border-b border-slate-200/80 px-6 py-5">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="space-y-3">
              <Badge className="border-slate-200 bg-slate-100 text-slate-700">
                Calendário operacional
              </Badge>
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-950">
                  Escala vista como operação real
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                  Veja o mês inteiro, identifique lacunas em segundos e entre em cada dia para
                  designar ou remover médicos por plantão.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <article className="min-w-[140px] rounded-2xl border border-slate-200 bg-white/80 px-4 py-3">
                <p className="text-[11px] uppercase tracking-[0.22em] text-slate-500">Plantões</p>
                <p className="mt-2 text-2xl font-semibold text-slate-950">{shifts.length}</p>
              </article>
              <article className="min-w-[140px] rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3">
                <p className="text-[11px] uppercase tracking-[0.22em] text-emerald-700">Preenchidos</p>
                <p className="mt-2 text-2xl font-semibold text-emerald-900">{filledSlots}</p>
              </article>
              <article className="min-w-[140px] rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3">
                <p className="text-[11px] uppercase tracking-[0.22em] text-amber-700">Faltando</p>
                <p className="mt-2 text-2xl font-semibold text-amber-900">{pendingSlots}</p>
              </article>
              <article className="min-w-[140px] rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3">
                <p className="text-[11px] uppercase tracking-[0.22em] text-sky-700">Médicos</p>
                <p className="mt-2 text-2xl font-semibold text-sky-900">{assignedDoctorsCount}</p>
              </article>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5">
              <Layers3 className="h-3.5 w-3.5 text-slate-500" />
              {schedule.title}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-slate-500" />
              {formatDate(schedule.startDate)} até{' '}
              {schedule.endDate === '9999-12-31' ? 'sem data final' : formatDate(schedule.endDate)}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5">
              <Users2 className="h-3.5 w-3.5 text-slate-500" />
              {filledSlots}/{totalSlots} vagas ocupadas
            </span>
            {schedule.endDate === '9999-12-31' ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-amber-700">
                Escala aberta: exibindo a janela operacional inicial de 90 dias
              </span>
            ) : null}
          </div>
        </div>

        <div className="grid gap-0 xl:grid-cols-[1.45fr_0.95fr]">
          <div className="border-b border-slate-200/80 p-6 xl:border-b-0 xl:border-r">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-950">Visão do mês</p>
                <p className="text-xs text-slate-500">
                  Cada célula mostra volume, ocupação e nomes designados do dia.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => setCurrentMonth((value) => subMonths(value, 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <div className="min-w-[180px] rounded-full border border-slate-200 bg-white px-4 py-2 text-center text-sm font-medium text-slate-800">
                  {format(currentMonth, "MMMM 'de' yyyy", { locale: ptBR })}
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => setCurrentMonth((value) => addMonths(value, 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="mt-5 overflow-hidden rounded-[24px] border border-slate-200 bg-white">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
                {WEEKDAYS.map((weekday) => (
                  <div
                    key={weekday}
                    className="px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500"
                  >
                    {weekday}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7">
                {calendarGridDays.map((day) => {
                  const key = format(day, 'yyyy-MM-dd')
                  const dayShifts = shiftsByDay.get(key) ?? []
                  const dailySlots = dayShifts.reduce((acc, shift) => acc + shift.requiredCount, 0)
                  const dailyFilled = dayShifts.reduce(
                    (acc, shift) => acc + getShiftConfirmations(shift).length,
                    0,
                  )
                  const dailyDoctors = Array.from(
                    new Set(
                      dayShifts.flatMap((shift) =>
                        getShiftConfirmations(shift).map(
                          (confirmation) => confirmation.user?.name ?? confirmation.userId,
                        ),
                      ),
                    ),
                  )
                  const selected = selectedDate ? isSameDay(day, selectedDate) : false

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setSelectedDateKey(key)
                        const nextShift =
                          dayShifts.find(
                            (shift) => getShiftConfirmations(shift).length < shift.requiredCount,
                          ) ?? dayShifts[0]
                        setSelectedShiftId(nextShift?.id ?? null)
                      }}
                      className={cn(
                        'flex min-h-[132px] flex-col justify-between border-b border-r border-slate-200 p-3 text-left transition',
                        !isSameMonth(day, currentMonth) && 'bg-slate-50/70 text-slate-300',
                        selected && 'bg-slate-950 text-white',
                        !selected && 'hover:bg-slate-50',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={cn(
                            'inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold',
                            selected
                              ? 'bg-white/15 text-white'
                              : isToday(day)
                                ? 'bg-brand-50 text-brand-700'
                                : 'bg-slate-100 text-slate-700',
                          )}
                        >
                          {format(day, 'd')}
                        </span>

                        {dayShifts.length > 0 ? (
                          <span
                            className={cn(
                              'rounded-full px-2 py-1 text-[10px] font-semibold',
                              selected
                                ? 'bg-white/15 text-white'
                                : 'bg-slate-900 text-white',
                            )}
                          >
                            {dayShifts.length} plantões
                          </span>
                        ) : null}
                      </div>

                      <div className="space-y-2">
                        {dayShifts.length > 0 ? (
                          <>
                            <div className="flex items-center justify-between text-[11px]">
                              <span className={selected ? 'text-white/75' : 'text-slate-500'}>
                                Ocupação
                              </span>
                              <span className={selected ? 'text-white' : 'text-slate-900'}>
                                {dailyFilled}/{dailySlots}
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200/80">
                              <div
                                className={cn(
                                  'h-full rounded-full',
                                  selected ? 'bg-white' : 'bg-emerald-500',
                                )}
                                style={{
                                  width: `${dailySlots > 0 ? Math.min(100, (dailyFilled / dailySlots) * 100) : 0}%`,
                                }}
                              />
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {dailyDoctors.slice(0, 2).map((doctor) => (
                                <span
                                  key={`${key}-${doctor}`}
                                  className={cn(
                                    'rounded-full px-2 py-1 text-[10px]',
                                    selected
                                      ? 'bg-white/12 text-white'
                                      : 'bg-slate-100 text-slate-700',
                                  )}
                                >
                                  {doctor}
                                </span>
                              ))}
                              {dailyDoctors.length > 2 ? (
                                <span
                                  className={cn(
                                    'rounded-full px-2 py-1 text-[10px]',
                                    selected
                                      ? 'bg-white/12 text-white'
                                      : 'bg-slate-100 text-slate-700',
                                  )}
                                >
                                  +{dailyDoctors.length - 2}
                                </span>
                              ) : null}
                            </div>
                          </>
                        ) : (
                          <p className={cn('text-[11px]', selected ? 'text-white/70' : 'text-slate-400')}>
                            Sem plantões neste dia
                          </p>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="mt-5 rounded-[24px] border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-base font-semibold text-slate-950">
                    {selectedDateKey ? `Plantões de ${formatDate(selectedDateKey)}` : 'Selecione um dia'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Clique em um card para abrir a inspeção completa e designar médicos.
                  </p>
                </div>

                {selectedDateKey ? (
                  <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-700">
                    {selectedDayShifts.length} plantão(ões)
                  </Badge>
                ) : null}
              </div>

              <div className="mt-4 space-y-3">
                {selectedDayShifts.length > 0 ? (
                  selectedDayShifts.map((shift) => {
                    const confirmations = getShiftConfirmations(shift)
                    const slotsLeft = Math.max(0, shift.requiredCount - confirmations.length)
                    const fillRatio = getShiftFillRatio(shift)
                    const selected = selectedShift?.id === shift.id

                    return (
                      <button
                        key={shift.id}
                        type="button"
                        onClick={() => setSelectedShiftId(shift.id)}
                        className={cn(
                          'w-full rounded-[24px] border p-4 text-left transition',
                          selected
                            ? 'border-slate-950 bg-slate-950 text-white shadow-[0_18px_40px_rgba(15,23,42,0.18)]'
                            : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-white',
                        )}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-base font-semibold">
                                {shift.startTime} às {shift.endTime}
                              </p>
                              <Badge
                                className={cn(
                                  selected
                                    ? 'border-white/15 bg-white/10 text-white'
                                    : shift.source === 'EXTRA'
                                      ? 'border-amber-200 bg-amber-50 text-amber-700'
                                      : 'border-slate-200 bg-white text-slate-600',
                                )}
                              >
                                {shift.source === 'EXTRA' ? 'Turno extra' : 'Plantão base'}
                              </Badge>
                            </div>
                            <p className={cn('mt-1 text-xs', selected ? 'text-white/70' : 'text-slate-500')}>
                              {locationNameById.get(shift.locationId) ?? shift.location?.name ?? 'Local não informado'}
                            </p>
                          </div>

                          <div className="text-right">
                            <p className={cn('text-sm font-semibold', selected ? 'text-white' : 'text-slate-900')}>
                              {confirmations.length}/{shift.requiredCount} médicos
                            </p>
                            <p className={cn('text-xs', selected ? 'text-white/70' : 'text-slate-500')}>
                              {slotsLeft > 0 ? `${slotsLeft} vaga(s) abertas` : 'Escala completa'}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 h-2 overflow-hidden rounded-full bg-black/10">
                          <div
                            className={cn(
                              'h-full rounded-full',
                              selected ? 'bg-white' : fillRatio >= 1 ? 'bg-emerald-500' : 'bg-brand-600',
                            )}
                            style={{ width: `${fillRatio * 100}%` }}
                          />
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2">
                          {confirmations.length > 0 ? (
                            confirmations.map((confirmation) => (
                              <span
                                key={confirmation.id}
                                className={cn(
                                  'rounded-full px-2.5 py-1 text-[11px]',
                                  selected ? 'bg-white/12 text-white' : 'bg-white text-slate-700',
                                )}
                              >
                                {confirmation.user?.name ?? confirmation.userId}
                              </span>
                            ))
                          ) : (
                            <span
                              className={cn(
                                'rounded-full px-2.5 py-1 text-[11px]',
                                selected ? 'bg-white/10 text-white/75' : 'bg-white text-slate-500',
                              )}
                            >
                              Nenhum médico designado ainda
                            </span>
                          )}
                        </div>
                      </button>
                    )
                  })
                ) : (
                  <div className="rounded-[22px] border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500">
                    Selecione um dia do calendário para visualizar os plantões daquele período.
                  </div>
                )}
              </div>
            </div>
          </div>

          <aside className="p-6">
            <div className="rounded-[28px] border border-slate-200 bg-[linear-gradient(180deg,rgba(248,250,252,0.96),rgba(255,255,255,0.98))] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-950">Inspeção do plantão</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Selecione os profissionais que cobrem esse período.
                  </p>
                </div>
                <Badge variant="outline" className="border-slate-200 bg-white text-slate-700">
                  {selectedShift ? 'Ativo' : 'Aguardando seleção'}
                </Badge>
              </div>

              {feedback ? (
                <div
                  className={cn(
                    'mt-4 flex items-start gap-2 rounded-2xl border px-3 py-3 text-sm',
                    feedback.tone === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-red-200 bg-red-50 text-red-700',
                  )}
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{feedback.message}</span>
                </div>
              ) : null}

              {selectedShift ? (
                <>
                  <div className="mt-4 rounded-[24px] border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-lg font-semibold text-slate-950">
                          {formatDate(selectedShift.date)} · {selectedShift.startTime} às {selectedShift.endTime}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {locationNameById.get(selectedShift.locationId) ??
                            selectedShift.location?.name ??
                            'Local não informado'}
                        </p>
                      </div>
                      <Badge
                        className={cn(
                          selectedShift.source === 'EXTRA'
                            ? 'border-amber-200 bg-amber-50 text-amber-700'
                            : 'border-slate-200 bg-slate-100 text-slate-700',
                        )}
                      >
                        {selectedShift.source === 'EXTRA' ? 'Extra' : 'Base'}
                      </Badge>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3">
                        <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">Cobertura</p>
                        <p className="mt-2 text-lg font-semibold text-slate-950">{selectedShift.requiredCount}</p>
                        <p className="text-xs text-slate-500">vagas totais</p>
                      </div>
                      <div className="rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3">
                        <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">Preenchido</p>
                        <p className="mt-2 text-lg font-semibold text-slate-950">
                          {getShiftConfirmations(selectedShift).length}
                        </p>
                        <p className="text-xs text-slate-500">médico(s)</p>
                      </div>
                      <div className="rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3">
                        <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">Valor</p>
                        <p className="mt-2 text-lg font-semibold text-slate-950">
                          {formatCurrency(selectedShift.valuePerShift)}
                        </p>
                        <p className="text-xs text-slate-500">por plantão</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 rounded-[24px] border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-950">Médicos designados</p>
                        <p className="mt-1 text-xs text-slate-500">
                          Remova daqui se precisar reequilibrar o dia.
                        </p>
                      </div>
                      <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-700">
                        {getShiftConfirmations(selectedShift).length}
                      </Badge>
                    </div>

                    <div className="mt-4 space-y-3">
                      {getShiftConfirmations(selectedShift).length > 0 ? (
                        getShiftConfirmations(selectedShift).map((confirmation) => {
                          const actionKey = `remove-${confirmation.id}`

                          return (
                            <div
                              key={confirmation.id}
                              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-slate-900">
                                  {confirmation.user?.name ?? confirmation.userId}
                                </p>
                                <p className="mt-1 truncate text-xs text-slate-500">
                                  {confirmation.user?.specialty ?? 'Especialidade não informada'}
                                  {confirmation.user?.crm ? ` · ${confirmation.user.crm}` : ''}
                                </p>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="gap-2"
                                disabled={pendingActionKey === actionKey}
                                onClick={() => void runUnassign(selectedShift, confirmation)}
                              >
                                <UserMinus2 className="h-4 w-4" />
                                {pendingActionKey === actionKey ? 'Removendo...' : 'Remover'}
                              </Button>
                            </div>
                          )
                        })
                      ) : (
                        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-500">
                          Este plantão ainda não tem nenhum médico designado.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 rounded-[24px] border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-950">Banco de médicos</p>
                        <p className="mt-1 text-xs text-slate-500">
                          Conflitos de horário em outras escalas continuam sendo validados pela API.
                        </p>
                      </div>
                      <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-700">
                        {professionalRows.length}
                      </Badge>
                    </div>

                    <div className="mt-4">
                      <Input
                        value={professionalSearch}
                        onChange={(event) => setProfessionalSearch(event.target.value)}
                        placeholder="Buscar por nome, especialidade, CRM ou e-mail"
                        className="h-11"
                      />
                    </div>

                    <div className="mt-4 space-y-3">
                      {professionalRows.length > 0 ? (
                        professionalRows.map(({ professional, confirmation, isAssigned }) => {
                          const assignKey = `assign-${selectedShift.id}-${professional.userId}`
                          const shiftIsFull =
                            getShiftConfirmations(selectedShift).length >= selectedShift.requiredCount

                          return (
                            <div
                              key={professional.userId}
                              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3"
                            >
                              <Avatar className="h-11 w-11 border border-slate-200">
                                <AvatarFallback className="bg-slate-900 text-xs font-semibold text-white">
                                  {getInitials(professional.name)}
                                </AvatarFallback>
                              </Avatar>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="truncate text-sm font-medium text-slate-900">
                                    {professional.name}
                                  </p>
                                  {isAssigned ? (
                                    <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
                                      Já designado
                                    </Badge>
                                  ) : null}
                                </div>
                                <p className="mt-1 truncate text-xs text-slate-500">
                                  {professional.specialty} · {professional.crm}
                                </p>
                                <p className="mt-1 truncate text-xs text-slate-400">{professional.email}</p>
                              </div>

                              {isAssigned && confirmation ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="gap-2"
                                  disabled={pendingActionKey === `remove-${confirmation.id}`}
                                  onClick={() => void runUnassign(selectedShift, confirmation)}
                                >
                                  <UserMinus2 className="h-4 w-4" />
                                  Remover
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  className="gap-2 bg-slate-900 text-white hover:bg-slate-800"
                                  disabled={shiftIsFull || pendingActionKey === assignKey}
                                  onClick={() => void runAssign(selectedShift, professional)}
                                >
                                  <UserPlus2 className="h-4 w-4" />
                                  {pendingActionKey === assignKey
                                    ? 'Designando...'
                                    : shiftIsFull
                                      ? 'Plantão completo'
                                      : 'Designar'}
                                </Button>
                              )}
                            </div>
                          )
                        })
                      ) : (
                        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-500">
                          Nenhum profissional encontrado com esse filtro.
                        </div>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="mt-4 rounded-[24px] border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500">
                  Escolha um dia no calendário e depois um plantão para abrir a alocação médica.
                </div>
              )}
            </div>

            <div className="mt-4 rounded-[24px] border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-950">
                <Stethoscope className="h-4 w-4 text-brand-600" />
                Leitura rápida do mês
              </div>
              <div className="mt-3 space-y-2 text-sm text-slate-600">
                <p>
                  Dias clicáveis mostram instantaneamente quem está de plantão sem precisar abrir outra rota.
                </p>
                <p>
                  Plantões extras aparecem marcados para destacar reforços pontuais e sobrecargas operacionais.
                </p>
                <p>
                  O painel foi desenhado para a gestão montar a escala e já sair distribuindo cobertura logo em seguida.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
