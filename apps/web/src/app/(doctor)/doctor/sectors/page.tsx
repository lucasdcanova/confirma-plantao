'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getApiClient } from '@/lib/api'

type AvailableShift = {
  id: string
  specialty?: string | null
  requiredCount: number
  _count: { confirmations: number }
  location: { id: string; name: string }
}

const criticalityClass = {
  3: 'border border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-900/30 dark:text-red-300',
  2: 'border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-900/30 dark:text-amber-300',
  1: 'border border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-900/30 dark:text-green-300',
}

function resolvePriority(openShifts: number) {
  if (openShifts >= 6) return { value: 3 as const, label: 'Alta' }
  if (openShifts >= 3) return { value: 2 as const, label: 'Média' }
  return { value: 1 as const, label: 'Estável' }
}

export default function DoctorSectorsPage() {
  const { data: availableShifts = [], isLoading } = useQuery({
    queryKey: ['doctor-available-shifts'],
    queryFn: async () => {
      const api = getApiClient()
      return api.get('confirmations/available').json<AvailableShift[]>()
    },
  })

  const sectors = useMemo(() => {
    const grouped = new Map<
      string,
      { id: string; name: string; openShifts: number; skills: string[] }
    >()

    availableShifts.forEach((shift) => {
      const key = shift.location.id
      const current = grouped.get(key) ?? {
        id: shift.location.id,
        name: shift.location.name,
        openShifts: 0,
        skills: [],
      }

      const slotsLeft = Math.max(
        0,
        (shift.requiredCount ?? 0) - (shift._count?.confirmations ?? 0),
      )
      current.openShifts += slotsLeft

      if (shift.specialty && !current.skills.includes(shift.specialty)) {
        current.skills.push(shift.specialty)
      }

      grouped.set(key, current)
    })

    return Array.from(grouped.values()).sort((a, b) => b.openShifts - a.openShifts)
  }, [availableShifts])

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100dvh-48px)] lg:overflow-hidden">
      <div className="shrink-0">
        <h2 className="font-display text-base font-bold text-foreground sm:text-lg">
          Setores disponíveis
        </h2>
        <p className="text-xs text-muted-foreground">
          Visualize setores com vagas abertas e acesse por especialidade.
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {isLoading ? (
          <div className="grid gap-2 lg:grid-cols-2">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        ) : sectors.length > 0 ? (
          <div className="grid gap-2 lg:grid-cols-2">
            {sectors.map((sector) => {
              const priority = resolvePriority(sector.openShifts)
              return (
                <article key={sector.id} className="card-base p-3 sm:p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-foreground">
                        {sector.name}
                      </h3>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {sector.openShifts} vaga{sector.openShifts !== 1 ? 's' : ''} em aberto
                      </p>
                    </div>
                    <Badge className={`shrink-0 text-[10px] ${criticalityClass[priority.value]}`}>
                      {priority.label}
                    </Badge>
                  </div>

                  {sector.skills.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {sector.skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-full border border-border bg-background px-2 py-0.5 text-[10px] text-muted-foreground"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3">
                    <Button
                      asChild
                      size="sm"
                      className="bg-brand-600 text-white hover:bg-brand-700 h-7 text-xs"
                    >
                      <Link href={`/doctor/available?sector=${sector.id}`}>
                        Ver plantões
                      </Link>
                    </Button>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="card-base border-dashed p-8 text-center text-sm text-muted-foreground">
            Não há setores com plantões disponíveis neste momento.
          </div>
        )}
      </div>
    </div>
  )
}
