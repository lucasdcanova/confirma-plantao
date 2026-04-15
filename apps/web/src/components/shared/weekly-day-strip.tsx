'use client'

import { useMemo } from 'react'
import { addDays, format, isSameDay, startOfWeek, subDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type DayMarker = {
  confirmed?: number
  available?: number
  pending?: number
}

type WeeklyDayStripProps = {
  anchorDate: Date
  selectedDate: Date | null
  onSelect: (date: Date) => void
  onAnchorChange: (date: Date) => void
  markersByIso?: Map<string, DayMarker>
  compact?: boolean
  showHeader?: boolean
}

const WEEKDAY_SHORT = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.']

export function toIso(date: Date) {
  return format(date, 'yyyy-MM-dd')
}

export function WeeklyDayStrip({
  anchorDate,
  selectedDate,
  onSelect,
  onAnchorChange,
  markersByIso,
  compact = false,
  showHeader = true,
}: WeeklyDayStripProps) {
  const weekStart = useMemo(() => startOfWeek(anchorDate, { weekStartsOn: 1 }), [anchorDate])

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
    [weekStart],
  )

  const monthLabel = format(anchorDate, 'MMMM', { locale: ptBR })

  return (
    <div className="w-full">
      {showHeader ? (
        <div className="mb-2 flex items-center justify-between gap-2">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={() => onAnchorChange(subDays(weekStart, 7))}
            aria-label="Semana anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <p className="text-center text-sm font-semibold capitalize text-foreground">
            {monthLabel}
          </p>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={() => onAnchorChange(addDays(weekStart, 7))}
            aria-label="Próxima semana"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const iso = toIso(day)
          const marker = markersByIso?.get(iso)
          const isSelected = selectedDate ? isSameDay(day, selectedDate) : false
          const weekdayLabel = WEEKDAY_SHORT[day.getDay()]

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelect(day)}
              className={cn(
                'relative flex flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-center transition-colors',
                compact ? 'py-1.5' : 'py-2',
                isSelected
                  ? 'bg-brand-600 text-white shadow-brand'
                  : 'bg-background/60 text-foreground hover:bg-accent/50',
              )}
            >
              <span
                className={cn(
                  'text-[10px] font-medium uppercase tracking-wide',
                  isSelected ? 'text-white/80' : 'text-muted-foreground',
                )}
              >
                {weekdayLabel}
              </span>
              <span
                className={cn(
                  'font-display text-sm font-bold leading-none',
                  compact ? 'text-sm' : 'text-base',
                )}
              >
                {format(day, 'd')}
              </span>
              {marker ? (
                <span className="mt-0.5 flex h-1.5 items-center gap-0.5">
                  {marker.confirmed ? (
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        isSelected ? 'bg-white' : 'bg-emerald-500',
                      )}
                    />
                  ) : null}
                  {marker.available ? (
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        isSelected ? 'bg-white/70' : 'bg-brand-500',
                      )}
                    />
                  ) : null}
                  {marker.pending ? (
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        isSelected ? 'bg-white/60' : 'bg-amber-500',
                      )}
                    />
                  ) : null}
                </span>
              ) : (
                <span className="mt-0.5 h-1.5" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
