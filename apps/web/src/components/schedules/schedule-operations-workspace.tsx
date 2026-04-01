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
  ChevronLeft,
  ChevronRight,
  UserMinus2,
  UserPlus2,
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
      <section className="rounded-xl border border-dashed border-border bg-card p-5">
        <h2 className="font-display text-base font-semibold text-foreground">
          Nenhum plantão gerado
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Revise datas, cobertura e duração na aba Configuração para gerar os plantões.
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

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
        <div className="border-b border-slate-200/80 px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-lg font-bold text-slate-950">
              Calendário de alocação
            </h2>

            <div className="grid grid-cols-4 gap-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center">
                <p className="text-lg font-semibold text-slate-950">{shifts.length}</p>
                <p className="text-[10px] text-slate-500">Plantões</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-center">
                <p className="text-lg font-semibold text-emerald-900">{filledSlots}</p>
                <p className="text-[10px] text-emerald-700">Preenchidos</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center">
                <p className="text-lg font-semibold text-amber-900">{pendingSlots}</p>
                <p className="text-[10px] text-amber-700">Faltando</p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-center">
                <p className="text-lg font-semibold text-sky-900">{assignedDoctorsCount}</p>
                <p className="text-[10px] text-sky-700">Médicos</p>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1">
              {schedule.title}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1">
              {filledSlots}/{totalSlots} vagas
            </span>
            {schedule.endDate === '9999-12-31' ? (
              <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">
                Escala aberta
              </span>
            ) : null}
          </div>
        </div>

        <div className="grid gap-0 xl:grid-cols-[1.45fr_0.95fr]">
          <div className="border-b border-slate-200/80 p-4 sm:p-6 xl:border-b-0 xl:border-r">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => setCurrentMonth((value) => subMonths(value, 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <p className="min-w-[160px] text-center text-sm font-semibold capitalize text-slate-900">
                  {format(currentMonth, "MMMM 'de' yyyy", { locale: ptBR })}
                </p>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => setCurrentMonth((value) => addMonths(value, 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/60">
                {WEEKDAYS.map((weekday) => (
                  <div
                    key={weekday}
                    className="px-1 py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400"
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
                  const selected = selectedDate ? isSameDay(day, selectedDate) : false
                  const fillPercent = dailySlots > 0 ? Math.min(100, (dailyFilled / dailySlots) * 100) : 0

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
                        'flex min-h-[72px] flex-col justify-between border-b border-r border-slate-100 p-1.5 text-left transition-colors sm:min-h-[88px] sm:p-2',
                        !isSameMonth(day, currentMonth) && 'bg-slate-50/50 text-slate-300',
                        selected && 'bg-slate-900 text-white',
                        !selected && isSameMonth(day, currentMonth) && 'hover:bg-slate-50',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold',
                            selected
                              ? 'bg-white/20 text-white'
                              : isToday(day)
                                ? 'bg-brand-600 text-white'
                                : '',
                          )}
                        >
                          {format(day, 'd')}
                        </span>

                        {dayShifts.length > 0 && (
                          <span
                            className={cn(
                              'text-[10px] font-medium',
                              selected ? 'text-white/80' : 'text-slate-500',
                            )}
                          >
                            {dailyFilled}/{dailySlots}
                          </span>
                        )}
                      </div>

                      {dayShifts.length > 0 && (
                        <div className="mt-auto space-y-1">
                          <div className="h-1 overflow-hidden rounded-full bg-slate-200/60">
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
                          <p className={cn(
                            'truncate text-[10px]',
                            selected ? 'text-white/70' : 'text-slate-400',
                          )}>
                            {dayShifts.length} plantão{dayShifts.length > 1 ? 's' : ''}
                          </p>
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-950">
                  {selectedDateKey ? formatDate(selectedDateKey) : 'Selecione um dia'}
                </p>
                {selectedDateKey && selectedDayShifts.length > 0 ? (
                  <span className="text-xs text-slate-500">
                    {selectedDayShifts.length} plantão{selectedDayShifts.length > 1 ? 's' : ''}
                  </span>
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
                          'w-full rounded-xl border p-3 text-left transition',
                          selected
                            ? 'border-slate-900 bg-slate-900 text-white shadow-md'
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
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-4 text-xs text-slate-400">
                    Selecione um dia no calendário acima.
                  </div>
                )}
              </div>
            </div>
          </div>

          <aside className="p-4 sm:p-6">
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <p className="text-sm font-semibold text-slate-950">Inspeção do plantão</p>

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
                  <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-950">
                          {selectedShift.startTime} às {selectedShift.endTime}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatDate(selectedShift.date)} · {locationNameById.get(selectedShift.locationId) ?? selectedShift.location?.name ?? 'Local não informado'}
                          {selectedShift.source === 'EXTRA' ? ' · Extra' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-3 text-xs">
                      <span className="text-slate-500">
                        {getShiftConfirmations(selectedShift).length}/{selectedShift.requiredCount} médicos
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-medium text-slate-700">
                        {formatCurrency(selectedShift.valuePerShift)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                    <p className="text-xs font-semibold text-slate-700">
                      Designados ({getShiftConfirmations(selectedShift).length})
                    </p>

                    <div className="mt-2 space-y-2">
                      {getShiftConfirmations(selectedShift).length > 0 ? (
                        getShiftConfirmations(selectedShift).map((confirmation) => {
                          const actionKey = `remove-${confirmation.id}`

                          return (
                            <div
                              key={confirmation.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2"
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
                                {pendingActionKey === actionKey ? '...' : 'Remover'}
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

                  <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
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

                    <div className="mt-2 max-h-[360px] space-y-2 overflow-y-auto">
                      {professionalRows.length > 0 ? (
                        professionalRows.map(({ professional, confirmation, isAssigned }) => {
                          const assignKey = `assign-${selectedShift.id}-${professional.userId}`
                          const shiftIsFull =
                            getShiftConfirmations(selectedShift).length >= selectedShift.requiredCount

                          return (
                            <div
                              key={professional.userId}
                              className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2"
                            >
                              <Avatar className="h-9 w-9 border border-slate-200">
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
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 gap-1 bg-slate-900 px-2.5 text-xs text-white hover:bg-slate-800"
                                  disabled={shiftIsFull || pendingActionKey === assignKey}
                                  onClick={() => void runAssign(selectedShift, professional)}
                                >
                                  <UserPlus2 className="h-3.5 w-3.5" />
                                  {pendingActionKey === assignKey
                                    ? '...'
                                    : shiftIsFull
                                      ? 'Cheio'
                                      : 'Designar'}
                                </Button>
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
                </>
              ) : (
                <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-4 text-xs text-slate-400">
                  Selecione um dia e um plantão para alocar médicos.
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
