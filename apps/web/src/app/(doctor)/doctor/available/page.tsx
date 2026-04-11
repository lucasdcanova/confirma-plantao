'use client'

import { useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Filter, MapPin } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { getApiClient } from '@/lib/api'
import { formatCurrency, formatDate } from '@/lib/utils'

type AvailableShift = {
  id: string
  date: string
  startTime: string
  endTime: string
  specialty?: string | null
  valuePerShift: string | number
  requiredCount: number
  location: { id: string; name: string }
  schedule: { id: string; title: string }
  _count: { confirmations: number }
}

function toNumber(value: number | string) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export default function DoctorAvailableShiftsPage() {
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [sectorFilter, setSectorFilter] = useState<string>(searchParams.get('sector') ?? 'all')

  const { data: availableShifts = [], isLoading } = useQuery({
    queryKey: ['doctor-available-shifts'],
    queryFn: async () => {
      const api = getApiClient()
      return api.get('confirmations/available').json<AvailableShift[]>()
    },
  })

  const sectors = useMemo(() => {
    const byId = new Map<string, string>()
    availableShifts.forEach((s) => byId.set(s.location.id, s.location.name))
    return Array.from(byId.entries()).map(([id, name]) => ({ id, name }))
  }, [availableShifts])

  const filteredShifts = useMemo(() => {
    return availableShifts.filter((shift) => {
      const bySector = sectorFilter === 'all' || shift.location.id === sectorFilter
      const bySearch =
        search.trim() === '' ||
        shift.location.name.toLowerCase().includes(search.toLowerCase()) ||
        (shift.specialty ?? '').toLowerCase().includes(search.toLowerCase()) ||
        shift.schedule.title.toLowerCase().includes(search.toLowerCase())
      return bySector && bySearch
    })
  }, [availableShifts, search, sectorFilter])

  const handleClaimShift = async (shiftId: string) => {
    try {
      const api = getApiClient()
      await api.post(`confirmations/confirm/${shiftId}`)
      toast.success('Plantão confirmado com sucesso.')
      await queryClient.invalidateQueries({ queryKey: ['doctor-available-shifts'] })
      await queryClient.invalidateQueries({ queryKey: ['doctor-my-confirmations'] })
      await queryClient.invalidateQueries({ queryKey: ['doctor-calendar-confirmations'] })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao confirmar plantão.')
    }
  }

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100dvh-48px)] lg:overflow-hidden">
      {/* Filtros — sempre visíveis */}
      <section className="card-base shrink-0 space-y-3 p-3 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-foreground">
              Plantões disponíveis
            </h2>
            <p className="text-xs text-muted-foreground">
              Confirme cobertura com um clique.
            </p>
          </div>
          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar setor, escala..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 pl-9 text-sm sm:w-64"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSectorFilter('all')}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              sectorFilter === 'all'
                ? 'border-brand-300 bg-brand-50 text-brand-700'
                : 'border-border bg-background text-muted-foreground'
            }`}
          >
            Todos ({availableShifts.length})
          </button>
          {sectors.map((sector) => (
            <button
              type="button"
              key={sector.id}
              onClick={() => setSectorFilter(sector.id)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                sectorFilter === sector.id
                  ? 'border-brand-300 bg-brand-50 text-brand-700'
                  : 'border-border bg-background text-muted-foreground'
              }`}
            >
              {sector.name}
            </button>
          ))}
        </div>
      </section>

      {/* Lista de plantões — scroll interno */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {isLoading ? (
          <>
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </>
        ) : filteredShifts.length > 0 ? (
          filteredShifts.map((shift) => {
            const slotsLeft = Math.max(0, (shift.requiredCount ?? 0) - (shift._count?.confirmations ?? 0))
            const value = toNumber(shift.valuePerShift)
            return (
              <article key={shift.id} className="card-base p-3 sm:p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-foreground">
                        {shift.location.name}
                      </h3>
                      <Badge className="border-brand-200 bg-brand-50 text-brand-700 shrink-0 text-[10px]">
                        {slotsLeft} vaga{slotsLeft !== 1 ? 's' : ''}
                      </Badge>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3 w-3 text-brand-500" />
                        {formatDate(shift.date)} · {shift.startTime} - {shift.endTime}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-brand-500" />
                        {shift.specialty ?? 'Geral'}
                      </span>
                      <span className="font-semibold text-foreground">
                        {formatCurrency(value)}
                      </span>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    className="bg-brand-600 text-white hover:bg-brand-700 shrink-0"
                    onClick={() => void handleClaimShift(shift.id)}
                    disabled={slotsLeft <= 0}
                  >
                    Confirmar
                  </Button>
                </div>
              </article>
            )
          })
        ) : (
          <div className="card-base border-dashed p-8 text-center text-sm text-muted-foreground">
            Nenhum plantão disponível para os filtros aplicados.
          </div>
        )}
      </div>
    </div>
  )
}
