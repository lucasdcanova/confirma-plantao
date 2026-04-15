'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  addDays,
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
  subDays,
  subMonths,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  AlertCircle,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Loader2,
  UserMinus2,
  UserPlus2,
} from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { LoadingButton } from '@/components/ui/loading-button'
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
  onAssignRecurring: (scheduleId: string, userId: string, dayOfWeek: number, startTime?: string) => Promise<{ assigned: number; message: string }>
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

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
  onAssignRecurring,
}: ScheduleOperationsWorkspaceProps) {
  const [currentMonth, setCurrentMonth] = useState(() => toCalendarDate(schedule.startDate))
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null)
  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null)
  const [professionalSearch, setProfessionalSearch] = useState('')
  const [feedback, setFeedback] = useState<WorkspaceFeedback>(null)
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null)
  const [recurringActionKey, setRecurringActionKey] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'week' | 'month'>('week')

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

  const runRecurringAssign = async (shift: ScheduleShift, professional: ProfessionalProfile) => {
    const actionKey = `recurring-${professional.userId}`
    setRecurringActionKey(actionKey)
    setFeedback(null)

    try {
      const shiftDate = new Date(shift.date)
      const dayOfWeek = shiftDate.getUTCDay()
      const result = await onAssignRecurring(schedule.id, professional.userId, dayOfWeek, shift.startTime)
      setFeedback({
        tone: 'success',
        message: result.message || `${professional.name} designado para ${result.assigned} plantão(ões).`,
      })
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Falha ao designar recorrente.',
      })
    } finally {
      setRecurringActionKey(null)
    }
  }

  if (shifts.length === 0) {
    return (
      <section className="bg-card shadow-card rounded-2xl p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-amber-400" />
        <h2 className="font-display mt-3 text-base font-semibold text-foreground">
          Nenhum plantão gerado
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Verifique as datas, modo de cobertura e duração na aba <strong>Configuração</strong> e salve a escala para gerar os plantões automaticamente.
        </p>
      </section>
    )
  }

  return (
    <section className="space-y-5">
      {highlightOnboarding ? (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <div>
            <p className="text-sm font-semibold text-emerald-900">
              Escala salva — distribua os médicos nos plantões abaixo.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            className="shrink-0 gap-2 bg-slate-900 text-white hover:bg-slate-800"
            onClick={handlePickPriorityShift}
          >
            <UserPlus2 className="h-4 w-4" />
            Começar
          </Button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl bg-card shadow-card">
        <div className="border-b border-border px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-lg font-bold text-foreground">
              Calendário de alocação
            </h2>

            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <span className="tabular-nums font-semibold">{shifts.length}</span> plantões
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400">
                <span className="tabular-nums font-semibold">{filledSlots}</span> preenchidos
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
                <span className="tabular-nums font-semibold">{pendingSlots}</span> pendentes
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-400">
                <span className="tabular-nums font-semibold">{assignedDoctorsCount}</span> médicos
              </span>
            </div>
          </div>
        </div>

        {/* Calendar — full width */}
        <div className="p-4 sm:p-6">
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-9 w-9"
                onClick={() => {
                  if (viewMode === 'month') {
                    setCurrentMonth((value) => subMonths(value, 1))
                  } else {
                    setCurrentMonth((value) => subDays(value, 7))
                  }
                }}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <p className="min-w-[180px] text-center text-base font-bold capitalize text-slate-900">
                {viewMode === 'month'
                  ? format(currentMonth, "MMMM 'de' yyyy", { locale: ptBR })
                  : (() => {
                      const start = startOfWeek(currentMonth, { weekStartsOn: 1 })
                      const end = addDays(start, 6)
                      return start.getMonth() === end.getMonth()
                        ? `${format(start, 'd')}–${format(end, "d 'de' MMM", { locale: ptBR })}`
                        : `${format(start, "d 'de' MMM", { locale: ptBR })} – ${format(end, "d 'de' MMM", { locale: ptBR })}`
                    })()}
              </p>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-9 w-9"
                onClick={() => {
                  if (viewMode === 'month') {
                    setCurrentMonth((value) => addMonths(value, 1))
                  } else {
                    setCurrentMonth((value) => addDays(value, 7))
                  }
                }}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            {/* Toggle Semana/Mês */}
            <div className="bg-slate-100 inline-flex rounded-lg p-0.5">
              {[
                { id: 'week' as const, label: 'Semana', icon: CalendarRange },
                { id: 'month' as const, label: 'Mês', icon: CalendarDays },
              ].map((mode) => {
                const Icon = mode.icon
                const isActive = viewMode === mode.id
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setViewMode(mode.id)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                      isActive
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500 hover:text-slate-900',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {mode.label}
                  </button>
                )
              })}
            </div>
          </div>

          {viewMode === 'week' ? (
            <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
                {WEEKDAYS.map((weekday) => (
                  <div
                    key={weekday}
                    className="px-1 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                  >
                    {weekday}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {Array.from({ length: 7 }, (_, i) =>
                  addDays(startOfWeek(currentMonth, { weekStartsOn: 1 }), i),
                ).map((day) => {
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
                  const fillPercent =
                    dailySlots > 0 ? Math.min(100, (dailyFilled / dailySlots) * 100) : 0
                  const hasGap = dailySlots > 0 && dailyFilled < dailySlots

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setSelectedDateKey(key)
                        setCurrentMonth(day)
                        const nextShift =
                          dayShifts.find(
                            (shift) =>
                              getShiftConfirmations(shift).length < shift.requiredCount,
                          ) ?? dayShifts[0]
                        setSelectedShiftId(nextShift?.id ?? null)
                      }}
                      className={cn(
                        'group relative flex min-h-[140px] flex-col border-b border-r border-slate-100 p-2 text-left transition-colors sm:min-h-[170px] sm:p-3',
                        selected && 'bg-brand-600 text-white',
                        !selected && 'hover:bg-brand-50/50',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            'inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold',
                            selected
                              ? 'bg-white text-brand-700'
                              : isToday(day)
                                ? 'bg-brand-600 text-white'
                                : 'text-slate-800',
                          )}
                        >
                          {format(day, 'd')}
                        </span>
                        {dayShifts.length > 0 && (
                          <span
                            className={cn(
                              'rounded-md px-1.5 py-0.5 text-[10px] font-semibold',
                              selected
                                ? 'bg-white/20 text-white'
                                : hasGap
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800',
                            )}
                          >
                            {dailyFilled}/{dailySlots}
                          </span>
                        )}
                      </div>

                      {dayShifts.length > 0 ? (
                        <div className="mt-2 space-y-1.5">
                          <div
                            className={cn(
                              'h-1.5 overflow-hidden rounded-full',
                              selected ? 'bg-white/20' : 'bg-slate-200',
                            )}
                          >
                            <div
                              className={cn(
                                'h-full rounded-full transition-all',
                                selected
                                  ? 'bg-white'
                                  : fillPercent >= 100
                                    ? 'bg-emerald-500'
                                    : fillPercent > 0
                                      ? 'bg-brand-500'
                                      : 'bg-slate-300',
                              )}
                              style={{ width: `${fillPercent}%` }}
                            />
                          </div>
                          {/* Lista detalhada de shifts (vista semanal mostra mais) */}
                          <div className="space-y-1">
                            {dayShifts.slice(0, 3).map((shift) => (
                              <div
                                key={shift.id}
                                className={cn(
                                  'rounded px-1.5 py-0.5 text-[9px] font-medium leading-tight sm:text-[10px]',
                                  selected
                                    ? 'bg-white/15 text-white'
                                    : 'bg-slate-100 text-slate-700',
                                )}
                              >
                                {shift.startTime}-{shift.endTime}
                              </div>
                            ))}
                            {dayShifts.length > 3 && (
                              <span
                                className={cn(
                                  'text-[9px] font-medium sm:text-[10px]',
                                  selected ? 'text-white/70' : 'text-slate-400',
                                )}
                              >
                                +{dayShifts.length - 3}
                              </span>
                            )}
                          </div>
                          {dailyDoctors.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {dailyDoctors.slice(0, 2).map((doctor) => (
                                <span
                                  key={`${key}-${doctor}`}
                                  className={cn(
                                    'truncate rounded px-1 py-0.5 text-[9px] font-medium leading-tight',
                                    selected
                                      ? 'bg-white/15 text-white'
                                      : 'bg-emerald-50 text-emerald-700',
                                  )}
                                >
                                  {doctor.split(' ')[0]}
                                </span>
                              ))}
                              {dailyDoctors.length > 2 && (
                                <span
                                  className={cn(
                                    'text-[9px] font-medium',
                                    selected ? 'text-white/70' : 'text-slate-400',
                                  )}
                                >
                                  +{dailyDoctors.length - 2}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <p
                          className={cn(
                            'mt-auto text-[10px]',
                            selected ? 'text-white/50' : 'text-slate-300',
                          )}
                        >
                          Sem plantão
                        </p>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : (
          <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
              {WEEKDAYS.map((weekday) => (
                <div
                  key={weekday}
                  className="px-1 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500"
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
                const fillPercent = dailySlots > 0 ? Math.min(100, (dailyFilled / dailySlots) * 100) : 0
                const hasGap = dailySlots > 0 && dailyFilled < dailySlots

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
                      'group relative flex min-h-[96px] flex-col border-b border-r border-slate-100 p-2 text-left transition-colors sm:min-h-[110px] sm:p-2.5',
                      !isSameMonth(day, currentMonth) && 'bg-slate-50/40 opacity-40',
                      selected && 'bg-brand-600 text-white',
                      !selected && isSameMonth(day, currentMonth) && 'hover:bg-brand-50/50',
                    )}
                  >
                    {/* Day number */}
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          'inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold',
                          selected
                            ? 'bg-white text-brand-700'
                            : isToday(day)
                              ? 'bg-brand-600 text-white'
                              : 'text-slate-800',
                        )}
                      >
                        {format(day, 'd')}
                      </span>

                      {dayShifts.length > 0 && (
                        <span
                          className={cn(
                            'rounded-md px-1.5 py-0.5 text-[10px] font-semibold',
                            selected
                              ? 'bg-white/20 text-white'
                              : hasGap
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800',
                          )}
                        >
                          {dailyFilled}/{dailySlots}
                        </span>
                      )}
                    </div>

                    {/* Shift info */}
                    {dayShifts.length > 0 ? (
                      <div className="mt-auto space-y-1.5">
                        {/* Progress bar */}
                        <div className={cn(
                          'h-1.5 overflow-hidden rounded-full',
                          selected ? 'bg-white/20' : 'bg-slate-200',
                        )}>
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              selected
                                ? 'bg-white'
                                : fillPercent >= 100
                                  ? 'bg-emerald-500'
                                  : fillPercent > 0
                                    ? 'bg-brand-500'
                                    : 'bg-slate-300',
                            )}
                            style={{ width: `${fillPercent}%` }}
                          />
                        </div>

                        {/* Doctor names */}
                        <div className="flex flex-wrap gap-1">
                          {dailyDoctors.slice(0, 2).map((doctor) => (
                            <span
                              key={`${key}-${doctor}`}
                              className={cn(
                                'truncate rounded px-1 py-0.5 text-[9px] font-medium leading-tight sm:text-[10px]',
                                selected
                                  ? 'bg-white/15 text-white'
                                  : 'bg-slate-100 text-slate-600',
                              )}
                            >
                              {doctor.split(' ')[0]}
                            </span>
                          ))}
                          {dailyDoctors.length > 2 && (
                            <span
                              className={cn(
                                'rounded px-1 py-0.5 text-[9px] font-medium sm:text-[10px]',
                                selected ? 'text-white/70' : 'text-slate-400',
                              )}
                            >
                              +{dailyDoctors.length - 2}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : isSameMonth(day, currentMonth) ? (
                      <p className={cn(
                        'mt-auto text-[10px]',
                        selected ? 'text-white/50' : 'text-slate-300',
                      )}>
                        —
                      </p>
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>
          )}
        </div>

        {/* Shift details + Inspection — below calendar */}
        <div className="grid gap-0 border-t border-border lg:grid-cols-[1.1fr_1fr]">
          {/* Left: selected day shifts */}
          <div className="border-b border-border p-4 sm:p-6 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-foreground">
                {selectedDateKey ? formatDate(selectedDateKey) : 'Selecione um dia'}
              </p>
              {selectedDateKey && selectedDayShifts.length > 0 ? (
                <span className="text-xs text-slate-500">
                  {selectedDayShifts.length} plantão{selectedDayShifts.length > 1 ? 's' : ''}
                </span>
              ) : null}
            </div>

            <div className="mt-3 space-y-2">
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
                        'w-full rounded-xl border p-3 text-left transition',
                        selected
                          ? 'border-brand-600 bg-brand-600 text-white shadow-brand'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm',
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-base font-bold">
                            {shift.startTime} – {shift.endTime}
                          </p>
                          <p className={cn('mt-0.5 text-xs', selected ? 'text-white/75' : 'text-slate-500')}>
                            {locationNameById.get(shift.locationId) ?? shift.location?.name ?? '—'}
                            {shift.source === 'EXTRA' ? ' · Extra' : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className={cn('text-sm font-bold', selected ? 'text-white' : 'text-slate-900')}>
                            {confirmations.length}/{shift.requiredCount}
                          </p>
                          <p className={cn('text-[11px]', selected ? 'text-white/70' : 'text-slate-500')}>
                            {slotsLeft > 0 ? `${slotsLeft} vaga${slotsLeft > 1 ? 's' : ''}` : 'Completo'}
                          </p>
                        </div>
                      </div>

                      <div className={cn('mt-3 h-1.5 overflow-hidden rounded-full', selected ? 'bg-white/20' : 'bg-slate-100')}>
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            selected ? 'bg-white' : fillRatio >= 1 ? 'bg-emerald-500' : 'bg-brand-500',
                          )}
                          style={{ width: `${fillRatio * 100}%` }}
                        />
                      </div>

                      {confirmations.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {confirmations.map((confirmation) => (
                            <span
                              key={confirmation.id}
                              className={cn(
                                'rounded-md px-2 py-0.5 text-[11px] font-medium',
                                selected ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-700',
                              )}
                            >
                              {confirmation.user?.name ?? confirmation.userId}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  )
                })
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-400">
                  Selecione um dia no calendário acima.
                </div>
              )}
            </div>
          </div>

          {/* Right: inspection + allocation */}
          <div className="p-4 sm:p-6">
            {feedback ? (
              <div
                className={cn(
                  'mb-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm',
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
              <div className="space-y-4">
                {/* Shift summary */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-slate-900">
                      {selectedShift.startTime} – {selectedShift.endTime}
                    </p>
                    <span className="text-xs font-medium text-slate-600">
                      {formatCurrency(selectedShift.valuePerShift)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDate(selectedShift.date)} · {getShiftConfirmations(selectedShift).length}/{selectedShift.requiredCount} médicos
                    {selectedShift.source === 'EXTRA' ? ' · Extra' : ''}
                  </p>
                </div>

                {/* Assigned doctors */}
                <div>
                  <p className="text-xs font-semibold text-slate-700">
                    Designados ({getShiftConfirmations(selectedShift).length})
                  </p>

                  <div className="mt-2 space-y-1.5">
                    {getShiftConfirmations(selectedShift).length > 0 ? (
                      getShiftConfirmations(selectedShift).map((confirmation) => {
                        const actionKey = `remove-${confirmation.id}`

                        return (
                          <div
                            key={confirmation.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-white px-2.5 py-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-slate-900">
                                {confirmation.user?.name ?? confirmation.userId}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {confirmation.user?.specialty ?? ''}
                                {confirmation.user?.crm ? ` · ${confirmation.user.crm}` : ''}
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 gap-1.5 px-2 text-xs text-slate-500 hover:text-red-600"
                              disabled={pendingActionKey === actionKey}
                              onClick={() => void runUnassign(selectedShift, confirmation)}
                            >
                              <UserMinus2 className="h-3.5 w-3.5" />
                              {pendingActionKey === actionKey ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Remover'}
                            </Button>
                          </div>
                        )
                      })
                    ) : (
                      <p className="py-2 text-xs text-slate-400">
                        Nenhum médico designado.
                      </p>
                    )}
                  </div>
                </div>

                {/* Doctor pool */}
                <div>
                  <p className="text-xs font-semibold text-slate-700">
                    Banco de médicos ({professionalRows.length})
                  </p>

                  <div className="mt-2">
                    <Input
                      value={professionalSearch}
                      onChange={(event) => setProfessionalSearch(event.target.value)}
                      placeholder="Buscar nome, CRM ou especialidade"
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="mt-2 max-h-[400px] space-y-1.5 overflow-y-auto">
                    {professionalRows.length > 0 ? (
                      professionalRows.map(({ professional, confirmation, isAssigned }) => {
                        const assignKey = `assign-${selectedShift.id}-${professional.userId}`
                        const shiftIsFull =
                          getShiftConfirmations(selectedShift).length >= selectedShift.requiredCount

                        return (
                          <div
                            key={professional.userId}
                            className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-white px-2.5 py-2"
                          >
                            <Avatar className="h-9 w-9 shrink-0 border border-slate-200">
                              <AvatarFallback className="bg-slate-900 text-[10px] font-semibold text-white">
                                {getInitials(professional.name)}
                              </AvatarFallback>
                            </Avatar>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-sm font-medium text-slate-900">
                                  {professional.name}
                                </p>
                                {isAssigned && (
                                  <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                                    Alocado
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-[11px] text-slate-500">
                                {professional.specialty} · {professional.crm}
                              </p>
                            </div>

                            {isAssigned && confirmation ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 gap-1 px-2 text-xs text-slate-500 hover:text-red-600"
                                disabled={pendingActionKey === `remove-${confirmation.id}`}
                                onClick={() => void runUnassign(selectedShift, confirmation)}
                              >
                                <UserMinus2 className="h-3.5 w-3.5" />
                              </Button>
                            ) : (
                              <div className="flex flex-col gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 gap-1 bg-slate-900 px-2.5 text-xs text-white hover:bg-slate-800"
                                  disabled={shiftIsFull || pendingActionKey === assignKey}
                                  onClick={() => void runAssign(selectedShift, professional)}
                                >
                                  <UserPlus2 className="h-3.5 w-3.5" />
                                  {pendingActionKey === assignKey
                                    ? <Loader2 className="h-3 w-3 animate-spin" />
                                    : shiftIsFull
                                      ? 'Cheio'
                                      : 'Designar'}
                                </Button>
                                {!shiftIsFull && selectedShift && (
                                  <LoadingButton
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 gap-1 px-2 text-[10px]"
                                    loading={recurringActionKey === `recurring-${professional.userId}`}
                                    loadingText="..."
                                    disabled={shiftIsFull}
                                    onClick={() => void runRecurringAssign(selectedShift, professional)}
                                  >
                                    <CalendarCheck className="h-3 w-3" />
                                    Todas {WEEKDAY_NAMES[new Date(selectedShift.date).getUTCDay()]}s
                                  </LoadingButton>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })
                    ) : (
                      <p className="py-2 text-xs text-slate-400">
                        Nenhum profissional encontrado.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-400">
                Selecione um dia e um plantão para alocar médicos.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
