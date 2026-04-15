'use client'

import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, addMonths, isSameDay, startOfWeek, subDays, subMonths } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { format } from 'date-fns'
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, List } from 'lucide-react'
import { toast } from 'sonner'
import { AnimatedTabs, TabContent } from '@/components/ui/animated-tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { WeeklyDayStrip, toIso } from '@/components/shared/weekly-day-strip'
import { cn } from '@/lib/utils'
import { getApiClient } from '@/lib/api'
import { formatCurrency, formatDate } from '@/lib/utils'

const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

type AvailableShift = {
  id: string
  date: string
  startTime: string
  endTime: string
  specialty?: string | null
  valuePerShift: string | number
  location: { id: string; name: string }
  schedule: { title: string }
  requiredCount: number
  _count: { confirmations: number }
}

type Confirmation = {
  id: string
  status: 'ACCEPTED' | 'CANCELLED' | string
  shift: {
    date: string
    startTime: string
    endTime: string
    specialty?: string | null
    valuePerShift: string | number
    location?: { name: string } | null
    schedule?: { title: string } | null
  }
}

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate()
}
function getFirstDayOfMonth(year: number, month: number) {
  return new Date(year, month, 1).getDay()
}
function toISODate(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
function toNumber(value: number | string) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

const CALENDAR_TABS = [
  { id: 'calendario', label: 'Calendário', icon: CalendarDays },
  { id: 'dia', label: 'Detalhes do dia', icon: List },
] as const

const VIEW_MODES = [
  { id: 'week', label: 'Semana', icon: CalendarRange },
  { id: 'month', label: 'Mês', icon: CalendarDays },
] as const

export default function DoctorCalendarPage() {
  const queryClient = useQueryClient()
  const today = useMemo(() => new Date(), [])
  const [currentDate, setCurrentDate] = useState<Date>(today)
  const [selectedDate, setSelectedDate] = useState<Date | null>(today)
  const [activeTab, setActiveTab] = useState<string>('calendario')
  const [viewMode, setViewMode] = useState<'week' | 'month'>('week')

  const { data: availableShifts = [] } = useQuery({
    queryKey: ['doctor-available-shifts'],
    queryFn: async () => {
      const api = getApiClient()
      return api.get('confirmations/available').json<AvailableShift[]>()
    },
  })

  const { data: myConfirmations = [] } = useQuery({
    queryKey: ['doctor-my-confirmations'],
    queryFn: async () => {
      const api = getApiClient()
      const response = await api
        .get('confirmations/mine', { searchParams: { limit: 250 } })
        .json<{ data: Confirmation[] }>()
      return response.data
    },
  })

  const myShifts = useMemo(
    () => myConfirmations.filter((c) => c.status === 'ACCEPTED'),
    [myConfirmations],
  )

  const myShiftMap = useMemo(() => {
    const map = new Map<string, Confirmation[]>()
    myShifts.forEach((c) => {
      const key = c.shift.date.slice(0, 10)
      const list = map.get(key) ?? []
      list.push(c)
      map.set(key, list)
    })
    return map
  }, [myShifts])

  const availableMap = useMemo(() => {
    const map = new Map<string, AvailableShift[]>()
    availableShifts.forEach((s) => {
      const key = s.date.slice(0, 10)
      const list = map.get(key) ?? []
      list.push(s)
      map.set(key, list)
    })
    return map
  }, [availableShifts])

  const markersByIso = useMemo(() => {
    const map = new Map<string, { confirmed: number; available: number }>()
    myShiftMap.forEach((list, key) => {
      map.set(key, { confirmed: list.length, available: 0 })
    })
    availableMap.forEach((list, key) => {
      const current = map.get(key) ?? { confirmed: 0, available: 0 }
      current.available = list.length
      map.set(key, current)
    })
    return map
  }, [myShiftMap, availableMap])

  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()
  const daysInMonth = getDaysInMonth(year, month)
  const firstDay = getFirstDayOfMonth(year, month)

  const calendarDays: Array<number | null> = []
  for (let i = 0; i < firstDay; i++) calendarDays.push(null)
  for (let d = 1; d <= daysInMonth; d++) calendarDays.push(d)

  const selectedIso = selectedDate ? toIso(selectedDate) : null
  const selectedMyShifts = selectedIso ? myShiftMap.get(selectedIso) ?? [] : []
  const selectedAvailableShifts = selectedIso ? availableMap.get(selectedIso) ?? [] : []

  const handleConfirmShift = async (shiftId: string) => {
    try {
      const api = getApiClient()
      await api.post(`confirmations/confirm/${shiftId}`)
      toast.success('Plantão confirmado com sucesso.')
      await queryClient.invalidateQueries({ queryKey: ['doctor-available-shifts'] })
      await queryClient.invalidateQueries({ queryKey: ['doctor-my-confirmations'] })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao confirmar plantão.')
    }
  }

  const handleDayClick = (date: Date) => {
    setSelectedDate(date)
    setActiveTab('dia')
  }

  const navigatePrev = () => {
    if (viewMode === 'month') {
      setCurrentDate((c) => subMonths(c, 1))
    } else {
      setCurrentDate((c) => subDays(c, 7))
    }
  }
  const navigateNext = () => {
    if (viewMode === 'month') {
      setCurrentDate((c) => addMonths(c, 1))
    } else {
      setCurrentDate((c) => addDays(c, 7))
    }
  }

  const headerLabel =
    viewMode === 'month'
      ? `${MONTHS[month]} ${year}`
      : (() => {
          const start = startOfWeek(currentDate, { weekStartsOn: 1 })
          const end = addDays(start, 6)
          const sameMonth = start.getMonth() === end.getMonth()
          return sameMonth
            ? `${format(start, 'd')}–${format(end, "d 'de' MMM", { locale: ptBR })}`
            : `${format(start, "d 'de' MMM", { locale: ptBR })} – ${format(end, "d 'de' MMM", { locale: ptBR })}`
        })()

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100dvh-48px)] lg:overflow-hidden">
      {/* Cabeçalho */}
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-display text-base font-bold text-foreground sm:text-lg">
          Calendário de plantões
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {/* Toggle Semana/Mês */}
          <div className="bg-muted/60 inline-flex rounded-lg p-0.5">
            {VIEW_MODES.map((mode) => {
              const Icon = mode.icon
              const isActive = viewMode === mode.id
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id as 'week' | 'month')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {mode.label}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={navigatePrev}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Badge variant="outline" className="px-3 py-1 text-xs capitalize">
              {headerLabel}
            </Badge>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={navigateNext}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Card principal */}
      <section className="card-base flex min-h-0 flex-1 flex-col p-4 sm:p-5">
        <div className="shrink-0">
          <AnimatedTabs
            tabs={CALENDAR_TABS.map((t) =>
              t.id === 'dia' && selectedDate
                ? { ...t, label: `Dia ${format(selectedDate, 'd')}` }
                : { ...t },
            )}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            layoutId="doctor-calendar-tab"
          />
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          <TabContent activeTab={activeTab}>
            {activeTab === 'calendario' && (
              <>
                {viewMode === 'week' ? (
                  <div className="space-y-3">
                    <WeeklyDayStrip
                      anchorDate={currentDate}
                      selectedDate={selectedDate}
                      onAnchorChange={setCurrentDate}
                      onSelect={(d) => {
                        setSelectedDate(d)
                        setCurrentDate(d)
                      }}
                      markersByIso={markersByIso}
                      showHeader={false}
                    />
                    {/* Resumo da semana selecionada */}
                    <div className="space-y-2">
                      {Array.from({ length: 7 }, (_, i) =>
                        addDays(startOfWeek(currentDate, { weekStartsOn: 1 }), i),
                      ).map((day) => {
                        const iso = toIso(day)
                        const myList = myShiftMap.get(iso) ?? []
                        const availableList = availableMap.get(iso) ?? []
                        if (!myList.length && !availableList.length) return null
                        return (
                          <button
                            key={iso}
                            type="button"
                            onClick={() => handleDayClick(day)}
                            className={cn(
                              'card-hover flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-3 py-2.5 text-left',
                              selectedDate && isSameDay(day, selectedDate)
                                ? 'border-brand-300 bg-brand-50/40'
                                : '',
                            )}
                          >
                            <div>
                              <p className="text-xs font-semibold capitalize text-foreground">
                                {format(day, "EEE, d 'de' MMM", { locale: ptBR })}
                              </p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {myList.length > 0
                                  ? `${myList.length} confirmado${myList.length > 1 ? 's' : ''}`
                                  : ''}
                                {myList.length > 0 && availableList.length > 0 ? ' · ' : ''}
                                {availableList.length > 0
                                  ? `${availableList.length} disponíve${availableList.length > 1 ? 'is' : 'l'}`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex gap-1">
                              {myList.length > 0 && (
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                              )}
                              {availableList.length > 0 && (
                                <span className="bg-brand-500 h-2 w-2 rounded-full" />
                              )}
                            </div>
                          </button>
                        )
                      })}
                      {!Array.from({ length: 7 }, (_, i) =>
                        addDays(startOfWeek(currentDate, { weekStartsOn: 1 }), i),
                      ).some((d) => myShiftMap.get(toIso(d)) || availableMap.get(toIso(d))) && (
                        <div className="rounded-xl border border-dashed border-border bg-background/60 p-5 text-center text-xs text-muted-foreground">
                          Sem plantões nesta semana.
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="border-border/60 overflow-hidden rounded-lg border">
                    <div className="grid grid-cols-7">
                      {WEEKDAYS.map((wd) => (
                        <div
                          key={wd}
                          className="border-border/60 text-muted-foreground border-b border-r py-1.5 text-center text-[10px] font-medium uppercase tracking-wider"
                        >
                          {wd}
                        </div>
                      ))}
                      {calendarDays.map((day, index) => {
                        if (day === null) {
                          return (
                            <div
                              key={`empty-${index}`}
                              className="aspect-[4/3] border-b border-r border-border/40 bg-muted/20"
                            />
                          )
                        }

                        const dateIso = toISODate(year, month, day)
                        const myCount = myShiftMap.get(dateIso)?.length ?? 0
                        const availableCount = availableMap.get(dateIso)?.length ?? 0
                        const isSelected =
                          selectedDate &&
                          isSameDay(selectedDate, new Date(year, month, day))

                        return (
                          <button
                            key={dateIso}
                            type="button"
                            onClick={() => handleDayClick(new Date(year, month, day))}
                            className={cn(
                              'border-border/40 relative aspect-[4/3] border-b border-r px-1 py-0.5 text-left transition-colors',
                              isSelected
                                ? 'bg-brand-50 ring-brand-300 ring-1'
                                : 'hover:bg-accent/40',
                            )}
                          >
                            <span className="text-[11px] font-medium text-foreground">{day}</span>
                            <div className="absolute bottom-0.5 right-0.5 flex gap-0.5">
                              {myCount > 0 && (
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              )}
                              {availableCount > 0 && (
                                <span className="bg-brand-500 h-1.5 w-1.5 rounded-full" />
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                    <div className="text-muted-foreground flex items-center gap-4 px-3 py-2 text-[10px]">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Confirmados
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="bg-brand-500 h-1.5 w-1.5 rounded-full" /> Disponíveis
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}

            {activeTab === 'dia' && (
              <div className="space-y-4">
                {!selectedDate ? (
                  <div className="bg-background/60 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                    Selecione um dia no calendário para ver os detalhes.
                  </div>
                ) : (
                  <>
                    {/* Meus plantões do dia */}
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-foreground">Meus plantões</h3>
                        <Badge variant="outline" className="text-[10px]">
                          {selectedMyShifts.length}
                        </Badge>
                      </div>
                      {selectedMyShifts.length > 0 ? (
                        <div className="space-y-1.5">
                          {selectedMyShifts.map((item) => (
                            <article
                              key={item.id}
                              className="bg-background/60 rounded-xl px-3 py-2.5 shadow-sm"
                            >
                              <p className="text-sm font-medium text-foreground">
                                {item.shift.location?.name ?? 'Setor não informado'}
                              </p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {item.shift.startTime} - {item.shift.endTime} ·{' '}
                                {formatCurrency(toNumber(item.shift.valuePerShift))}
                              </p>
                            </article>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Nenhum plantão confirmado para este dia.
                        </p>
                      )}
                    </div>

                    {/* Disponíveis no dia */}
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-foreground">Disponíveis</h3>
                        <Badge className="border-brand-200 bg-brand-50 text-brand-700 text-[10px]">
                          {selectedAvailableShifts.length}
                        </Badge>
                      </div>
                      {selectedAvailableShifts.length > 0 ? (
                        <div className="space-y-1.5">
                          {selectedAvailableShifts.map((shift) => {
                            const slotsLeft = Math.max(
                              0,
                              shift.requiredCount - (shift._count?.confirmations ?? 0),
                            )
                            return (
                              <article
                                key={shift.id}
                                className="bg-background/60 rounded-xl px-3 py-2.5 shadow-sm"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium text-foreground">
                                      {shift.location.name}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                                      {shift.startTime} - {shift.endTime} ·{' '}
                                      {shift.specialty ?? 'Geral'} ·{' '}
                                      {formatCurrency(toNumber(shift.valuePerShift))}
                                    </p>
                                    <p className="text-[10px] text-muted-foreground">
                                      {slotsLeft} vaga(s)
                                    </p>
                                  </div>
                                  <Button
                                    size="sm"
                                    className="bg-brand-600 hover:bg-brand-700 h-7 shrink-0 text-xs text-white"
                                    onClick={() => void handleConfirmShift(shift.id)}
                                    disabled={slotsLeft <= 0}
                                  >
                                    Confirmar
                                  </Button>
                                </div>
                              </article>
                            )
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Sem vagas disponíveis neste dia.
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </TabContent>
        </div>
      </section>
    </div>
  )
}
