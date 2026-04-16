'use client'

import { useMemo } from 'react'
import { format, isSameDay, isToday as isTodayFn } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  UserPlus2,
} from 'lucide-react'
import { cn } from '@/lib/utils'

export type DayShift = {
  id: string
  startTime: string
  endTime: string
  locationName: string
  requiredCount: number
  confirmations: Array<{ id: string; userName: string }>
  source?: 'BASE' | 'EXTRA'
}

export type WeekDay = {
  date: Date
  shifts: DayShift[]
}

type WeeklyAgendaViewProps = {
  days: WeekDay[]
  weekLabel: string
  selectedDate: Date | null
  onSelectDay: (date: Date) => void
  onSelectShift: (shiftId: string) => void
  onPrevWeek: () => void
  onNextWeek: () => void
  selectedShiftId?: string | null
}

const WEEKDAY_ABBR = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

function shortName(name: string) {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0]
  return `${parts[0]} ${parts[parts.length - 1].charAt(0)}.`
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function durationLabel(startTime: string, endTime: string) {
  const [sh, sm] = startTime.split(':').map(Number)
  const [eh, em] = endTime.split(':').map(Number)
  let minutes = eh * 60 + em - (sh * 60 + sm)
  if (minutes <= 0) minutes += 24 * 60
  return `${Math.round(minutes / 60)}h`
}

export function WeeklyAgendaView({
  days,
  weekLabel,
  selectedDate,
  onSelectDay,
  onSelectShift,
  onPrevWeek,
  onNextWeek,
  selectedShiftId = null,
}: WeeklyAgendaViewProps) {
  const weekTotals = useMemo(() => {
    let required = 0
    let filled = 0
    for (const day of days) {
      for (const shift of day.shifts) {
        required += shift.requiredCount
        filled += shift.confirmations.length
      }
    }
    return { required, filled, pending: Math.max(0, required - filled) }
  }, [days])

  const progressPct = weekTotals.required
    ? Math.min(100, (weekTotals.filled / weekTotals.required) * 100)
    : 0

  return (
    <section className="w-full">
      {/* Week navigator */}
      <header className="flex items-center justify-between gap-3 px-1">
        <button
          type="button"
          onClick={onPrevWeek}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition-all hover:bg-slate-200 active:scale-95"
          aria-label="Semana anterior"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
        </button>
        <div className="flex flex-col items-center">
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
            Semana
          </span>
          <h3 className="font-display text-base font-bold capitalize text-slate-900">
            {weekLabel}
          </h3>
        </div>
        <button
          type="button"
          onClick={onNextWeek}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition-all hover:bg-slate-200 active:scale-95"
          aria-label="Próxima semana"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
        </button>
      </header>

      {/* Weekly progress */}
      {weekTotals.required > 0 && (
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-gradient-to-r from-teal-50 via-white to-slate-50 px-3 py-2 ring-1 ring-teal-100/40">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-100">
            <CheckCircle2 className="h-4 w-4 text-teal-700" strokeWidth={2.5} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1">
              <span className="font-display text-sm font-bold tabular-nums text-slate-900">
                {weekTotals.filled}
              </span>
              <span className="text-xs text-slate-400">/</span>
              <span className="text-xs font-medium tabular-nums text-slate-500">
                {weekTotals.required}
              </span>
              <span className="ml-0.5 text-[10px] text-slate-400">preenchidos</span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-200/60">
              <div
                className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          {weekTotals.pending > 0 && (
            <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 ring-1 ring-amber-200/60">
              {weekTotals.pending} vaga
              {weekTotals.pending > 1 ? 's' : ''}
            </span>
          )}
        </div>
      )}

      {/* Agenda timeline */}
      <ol className="mt-3 overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04),0_8px_28px_-12px_rgba(15,23,42,0.1)] ring-1 ring-slate-100">
        {days.map((day, index) => {
          const dateIso = format(day.date, 'yyyy-MM-dd')
          const isSelected = selectedDate ? isSameDay(day.date, selectedDate) : false
          const today = isTodayFn(day.date)
          const hasShifts = day.shifts.length > 0
          const weekdayAbbr = WEEKDAY_ABBR[day.date.getDay()]
          const dayNumber = format(day.date, 'd')
          const dailyRequired = day.shifts.reduce((acc, s) => acc + s.requiredCount, 0)
          const dailyFilled = day.shifts.reduce(
            (acc, s) => acc + s.confirmations.length,
            0,
          )
          const isFirst = index === 0

          return (
            <li
              key={dateIso}
              className={cn(
                'relative flex gap-3 px-3 transition-colors',
                !isFirst && 'border-t border-slate-100',
                isSelected && 'bg-teal-50/30',
                hasShifts ? 'py-3' : 'py-2',
              )}
            >
              {/* Date chip */}
              <button
                type="button"
                onClick={() => onSelectDay(day.date)}
                className={cn(
                  'relative flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl transition-all active:scale-95',
                  isSelected
                    ? 'bg-teal-600 text-white shadow-[0_6px_16px_-4px_rgba(13,148,136,0.4)]'
                    : today
                      ? 'bg-teal-50 text-teal-800 ring-1 ring-teal-200'
                      : hasShifts
                        ? 'bg-slate-50 text-slate-800 hover:bg-slate-100'
                        : 'bg-transparent text-slate-400 hover:bg-slate-50',
                )}
                aria-label={format(day.date, "EEEE, d 'de' MMMM", { locale: ptBR })}
              >
                <span
                  className={cn(
                    'text-[10px] font-semibold uppercase tracking-[0.14em]',
                    isSelected
                      ? 'text-white/80'
                      : today
                        ? 'text-teal-600'
                        : 'text-slate-400',
                  )}
                >
                  {weekdayAbbr}
                </span>
                <span
                  className={cn(
                    'font-display text-xl font-bold leading-none tabular-nums',
                    !hasShifts && !isSelected && 'font-medium text-slate-400',
                  )}
                >
                  {dayNumber}
                </span>
                {today && !isSelected && (
                  <span className="absolute bottom-1 h-1 w-1 rounded-full bg-teal-600" />
                )}
              </button>

              {/* Shifts column */}
              <div className="min-w-0 flex-1">
                {hasShifts ? (
                  <>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="truncate text-[11px] font-semibold capitalize text-slate-600">
                        {format(day.date, 'EEEE', { locale: ptBR })}
                        <span className="ml-1 font-normal text-slate-400">
                          · {day.shifts.length} plantão
                          {day.shifts.length > 1 ? 'es' : ''}
                        </span>
                      </p>
                      <span
                        className={cn(
                          'shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                          dailyFilled >= dailyRequired
                            ? 'bg-emerald-100 text-emerald-800'
                            : dailyFilled > 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-500',
                        )}
                      >
                        {dailyFilled}/{dailyRequired}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {day.shifts.map((shift) => {
                        const slotsLeft = Math.max(
                          0,
                          shift.requiredCount - shift.confirmations.length,
                        )
                        const fullyFilled =
                          shift.confirmations.length >= shift.requiredCount
                        const partiallyFilled = !fullyFilled && shift.confirmations.length > 0
                        const isShiftSelected = selectedShiftId === shift.id
                        const duration = durationLabel(shift.startTime, shift.endTime)

                        return (
                          <button
                            key={shift.id}
                            type="button"
                            onClick={() => onSelectShift(shift.id)}
                            className={cn(
                              'relative w-full overflow-hidden rounded-xl text-left transition-all active:scale-[0.995]',
                              isShiftSelected
                                ? 'bg-slate-900 text-white shadow-[0_10px_28px_-10px_rgba(15,23,42,0.4)] ring-2 ring-teal-400'
                                : fullyFilled
                                  ? 'bg-gradient-to-br from-emerald-50/90 to-white ring-1 ring-emerald-200/70 hover:ring-emerald-300'
                                  : partiallyFilled
                                    ? 'bg-gradient-to-br from-amber-50/60 to-white ring-1 ring-amber-200/60 hover:ring-amber-300'
                                    : 'bg-white ring-1 ring-dashed ring-slate-300 hover:bg-slate-50/70 hover:ring-slate-400',
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                'absolute inset-y-0 left-0 w-1',
                                isShiftSelected
                                  ? 'bg-teal-400'
                                  : fullyFilled
                                    ? 'bg-emerald-500'
                                    : partiallyFilled
                                      ? 'bg-amber-500'
                                      : 'bg-slate-300',
                              )}
                            />

                            <div className="relative py-2.5 pl-4 pr-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <Clock3
                                      className={cn(
                                        'h-3 w-3 shrink-0',
                                        isShiftSelected ? 'text-teal-300' : 'text-slate-400',
                                      )}
                                      strokeWidth={2.5}
                                    />
                                    <p
                                      className={cn(
                                        'font-display text-sm font-bold tabular-nums tracking-tight',
                                        isShiftSelected ? 'text-white' : 'text-slate-900',
                                      )}
                                    >
                                      {shift.startTime}
                                      <span
                                        className={cn(
                                          'mx-1 font-normal',
                                          isShiftSelected ? 'text-teal-200' : 'text-slate-300',
                                        )}
                                      >
                                        –
                                      </span>
                                      {shift.endTime}
                                    </p>
                                    <span
                                      className={cn(
                                        'rounded px-1 py-px text-[9px] font-semibold uppercase tracking-wide',
                                        isShiftSelected
                                          ? 'bg-white/10 text-teal-100'
                                          : 'bg-slate-100 text-slate-500',
                                      )}
                                    >
                                      {duration}
                                    </span>
                                    {shift.source === 'EXTRA' && (
                                      <span
                                        className={cn(
                                          'rounded px-1 py-px text-[9px] font-bold uppercase tracking-wide',
                                          isShiftSelected
                                            ? 'bg-amber-400/20 text-amber-200'
                                            : 'bg-amber-100 text-amber-700',
                                        )}
                                      >
                                        Extra
                                      </span>
                                    )}
                                  </div>

                                  <p
                                    className={cn(
                                      'mt-0.5 truncate text-[11px] font-medium',
                                      isShiftSelected ? 'text-slate-300' : 'text-slate-500',
                                    )}
                                  >
                                    {shift.locationName}
                                  </p>
                                </div>

                                <div
                                  className={cn(
                                    'shrink-0 rounded-lg px-2 py-1',
                                    isShiftSelected
                                      ? 'bg-white/10'
                                      : fullyFilled
                                        ? 'bg-emerald-500/10'
                                        : partiallyFilled
                                          ? 'bg-amber-500/10'
                                          : 'bg-slate-100',
                                  )}
                                >
                                  <p
                                    className={cn(
                                      'font-display text-sm font-black tabular-nums leading-none',
                                      isShiftSelected
                                        ? 'text-white'
                                        : fullyFilled
                                          ? 'text-emerald-700'
                                          : partiallyFilled
                                            ? 'text-amber-700'
                                            : 'text-slate-500',
                                    )}
                                  >
                                    {shift.confirmations.length}
                                    <span
                                      className={cn(
                                        'mx-0.5 font-normal',
                                        isShiftSelected ? 'text-teal-200' : 'text-slate-400',
                                      )}
                                    >
                                      /
                                    </span>
                                    {shift.requiredCount}
                                  </p>
                                </div>
                              </div>

                              {shift.confirmations.length > 0 ? (
                                <div className="mt-2 flex flex-wrap items-center gap-1">
                                  {shift.confirmations.map((conf) => (
                                    <span
                                      key={conf.id}
                                      className={cn(
                                        'inline-flex items-center gap-1 rounded-full py-0.5 pl-0.5 pr-2 text-[11px] font-medium',
                                        isShiftSelected
                                          ? 'bg-white/10 text-white'
                                          : fullyFilled
                                            ? 'bg-white text-emerald-900 ring-1 ring-emerald-200/80'
                                            : 'bg-white text-slate-800 ring-1 ring-slate-200',
                                      )}
                                    >
                                      <span
                                        className={cn(
                                          'flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold',
                                          isShiftSelected
                                            ? 'bg-teal-400 text-slate-900'
                                            : fullyFilled
                                              ? 'bg-emerald-500 text-white'
                                              : 'bg-slate-900 text-white',
                                        )}
                                      >
                                        {initials(conf.userName)}
                                      </span>
                                      <span className="max-w-[130px] truncate">
                                        {shortName(conf.userName)}
                                      </span>
                                    </span>
                                  ))}
                                  {slotsLeft > 0 && (
                                    <span
                                      className={cn(
                                        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                        isShiftSelected
                                          ? 'bg-amber-400/15 text-amber-200 ring-1 ring-amber-400/20'
                                          : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80',
                                      )}
                                    >
                                      <UserPlus2 className="h-3 w-3" strokeWidth={2.5} />+
                                      {slotsLeft} vaga{slotsLeft > 1 ? 's' : ''}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="mt-2 flex items-center gap-1.5">
                                  <span
                                    className={cn(
                                      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                      isShiftSelected
                                        ? 'bg-amber-400/15 text-amber-200'
                                        : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80',
                                    )}
                                  >
                                    <AlertCircle className="h-3 w-3" strokeWidth={2.5} />
                                    {shift.requiredCount} vaga
                                    {shift.requiredCount > 1 ? 's' : ''} aberta
                                    {shift.requiredCount > 1 ? 's' : ''}
                                  </span>
                                  <span
                                    className={cn(
                                      'text-[10px] font-medium',
                                      isShiftSelected ? 'text-teal-200' : 'text-slate-400',
                                    )}
                                  >
                                    toque para alocar
                                  </span>
                                </div>
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectDay(day.date)}
                    className="flex h-10 w-full items-center gap-2 rounded-xl text-left transition-colors hover:bg-slate-50/80"
                  >
                    <div className="h-px flex-1 bg-gradient-to-r from-slate-200 to-transparent" />
                    <span className="text-[11px] font-medium italic text-slate-400">
                      sem plantão
                    </span>
                    <div className="h-px flex-1 bg-gradient-to-l from-slate-200 to-transparent" />
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
