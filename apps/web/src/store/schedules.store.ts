import { create } from 'zustand'
import type {
  Schedule,
  ScheduleCoverageBlock,
  ScheduleCoverageMode,
  ScheduleStatus,
  Shift,
  ShiftConfirmation,
  ShiftSource,
} from '@agendaplantao/shared'

export interface ScheduleExtraShift {
  id: string
  date: string
  startTime: string
  endTime: string
  requiredCount: number
  notes?: string
  locationId: string
}

export interface ScheduleGeofenceConfig {
  lat: number
  lng: number
  radiusMeters: number
  autoCheckInEnabled: boolean
  label?: string
}

export interface ManagerSchedule extends Schedule {
  extraShifts: ScheduleExtraShift[]
  requireSwapApproval: boolean
  geofence?: ScheduleGeofenceConfig
  coverageBlocks: ScheduleCoverageBlock[]
}

export interface CoverageBlockEditorInput {
  id?: string
  label?: string
  specialty?: string
  coverageMode: ScheduleCoverageMode
  coverageStartTime?: string
  coverageEndTime?: string
  shiftDurationHours: number
  professionalsPerShift: number
  shiftValue: number
}

export interface ScheduleEditorInput {
  locationId: string
  locationName?: string
  title: string
  description?: string
  startDate: string
  endDate: string
  coverageBlocks: CoverageBlockEditorInput[]
  status: ScheduleStatus
  publishedAt?: string
  requireSwapApproval: boolean
  geofence?: ScheduleGeofenceConfig
}

export interface ScheduleExtraShiftInput {
  date: string
  startTime: string
  endTime: string
  requiredCount: number
  notes?: string
  locationId?: string
}

interface SchedulesState {
  schedules: ManagerSchedule[]
  hasFetched: boolean
  createSchedule: (input: ScheduleEditorInput) => ManagerSchedule
  updateSchedule: (id: string, input: ScheduleEditorInput) => ManagerSchedule
  deleteSchedule: (id: string) => void
  setSchedules: (schedules: Partial<ManagerSchedule>[]) => void
  upsertSchedule: (schedule: Partial<ManagerSchedule>) => ManagerSchedule
  removeSchedule: (id: string) => void
  addExtraShift: (scheduleId: string, input: ScheduleExtraShiftInput) => ScheduleExtraShift
  removeExtraShift: (scheduleId: string, extraShiftId: string) => void
  resetSchedules: () => void
}

const LOCAL_ORGANIZATION_ID = 'org-local'
const DEFAULT_SHIFT_VALUE = 140_000

function todayDate() {
  return new Date().toISOString().slice(0, 10)
}

function normalizeDate(value?: string) {
  if (!value) return undefined
  return value.slice(0, 10)
}

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/

function isValidTime(value?: string) {
  if (!value) return false
  return TIME_REGEX.test(value)
}

function timeToMinutes(value: string) {
  if (!isValidTime(value)) return Number.NaN
  const [hourPart, minutePart] = value.split(':')
  const hours = Number(hourPart)
  const minutes = Number(minutePart)
  return hours * 60 + minutes
}

function normalizeCoverageMode(mode?: ScheduleCoverageMode | null): ScheduleCoverageMode {
  return mode === 'CUSTOM_WINDOW' ? 'CUSTOM_WINDOW' : 'FULL_DAY'
}

function normalizeCoverageTime(
  value: string | null | undefined,
  fallback: string,
  mode: ScheduleCoverageMode,
) {
  if (mode !== 'CUSTOM_WINDOW') return undefined
  if (value && isValidTime(value)) return value
  return fallback
}

function normalizePositiveInteger(value: number | undefined, fallback: number) {
  if (Number.isFinite(value) && Number(value) >= 1) {
    return Math.max(1, Math.round(Number(value)))
  }
  return fallback
}

function getCoverageDurationHours(
  coverageMode: ScheduleCoverageMode,
  coverageStartTime?: string,
  coverageEndTime?: string,
) {
  if (coverageMode === 'FULL_DAY') return 24
  if (!coverageStartTime || !coverageEndTime) return Number.NaN

  const startMinutes = timeToMinutes(coverageStartTime)
  const endMinutes = timeToMinutes(coverageEndTime)
  if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes)) return Number.NaN
  if (startMinutes === endMinutes) return Number.NaN

  let durationMinutes = endMinutes - startMinutes
  if (durationMinutes < 0) durationMinutes += 24 * 60
  return durationMinutes / 60
}

function normalizeShiftValue(value?: number) {
  if (Number.isFinite(value) && Number(value) > 0) {
    return Math.round(Number(value))
  }
  return DEFAULT_SHIFT_VALUE
}

function normalizeCoverageBlock(
  block: Partial<ScheduleCoverageBlock>,
  scheduleId: string,
  idx: number,
): ScheduleCoverageBlock {
  const coverageMode = normalizeCoverageMode(block.coverageMode)
  return {
    id: block.id ?? `block-${Date.now().toString(36)}-${idx}`,
    scheduleId: block.scheduleId ?? scheduleId,
    label: block.label ?? null,
    specialty: block.specialty ?? null,
    coverageMode,
    coverageStartTime: normalizeCoverageTime(block.coverageStartTime, '07:00', coverageMode),
    coverageEndTime: normalizeCoverageTime(block.coverageEndTime, '19:00', coverageMode),
    shiftDurationHours: normalizePositiveInteger(block.shiftDurationHours, 12),
    professionalsPerShift: normalizePositiveInteger(block.professionalsPerShift, 1),
    shiftValue: normalizeShiftValue(block.shiftValue),
    orderIndex: Number.isFinite(block.orderIndex) ? Number(block.orderIndex) : idx,
    createdAt: normalizeDate(block.createdAt),
    updatedAt: normalizeDate(block.updatedAt),
  }
}

function normalizeGeofence(
  geofence: Partial<ScheduleGeofenceConfig> | undefined,
): ScheduleGeofenceConfig | undefined {
  const source = geofence
  if (!source) return undefined

  const lat = Number(source.lat)
  const lng = Number(source.lng)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined

  return {
    lat,
    lng,
    radiusMeters:
      Number.isFinite(source.radiusMeters) && Number(source.radiusMeters) > 0
        ? Math.round(Number(source.radiusMeters))
        : 180,
    autoCheckInEnabled:
      typeof source.autoCheckInEnabled === 'boolean' ? source.autoCheckInEnabled : false,
    label: source.label?.trim() || undefined,
  }
}

function buildLocation(locationId: string, fallbackName?: string) {
  return {
    id: locationId,
    name: fallbackName?.trim() || 'Não informado',
  }
}

function normalizeExtraShift(extraShift: Partial<ScheduleExtraShift>, fallbackLocationId: string) {
  return {
    id: extraShift.id ?? `extra-${Date.now().toString(36)}`,
    date: normalizeDate(extraShift.date) ?? todayDate(),
    startTime: extraShift.startTime ?? '07:00',
    endTime: extraShift.endTime ?? '19:00',
    requiredCount: Number.isFinite(extraShift.requiredCount)
      ? Math.max(1, Number(extraShift.requiredCount))
      : 1,
    notes: extraShift.notes?.trim() || undefined,
    locationId: extraShift.locationId || fallbackLocationId,
  } satisfies ScheduleExtraShift
}

function normalizeShiftConfirmation(confirmation: Partial<ShiftConfirmation>) {
  return {
    id: confirmation.id ?? `confirmation-${Date.now().toString(36)}`,
    shiftId: confirmation.shiftId ?? '',
    userId: confirmation.userId ?? '',
    status: confirmation.status ?? 'PENDING',
    confirmedAt: confirmation.confirmedAt ?? undefined,
    cancelledAt: confirmation.cancelledAt ?? undefined,
    notes: confirmation.notes?.trim() || undefined,
    createdAt: confirmation.createdAt ?? todayDate(),
    user: confirmation.user
      ? {
          id: confirmation.user.id ?? confirmation.userId ?? '',
          name: confirmation.user.name ?? 'Profissional não informado',
          email: confirmation.user.email ?? undefined,
          crm: confirmation.user.crm ?? undefined,
          role: confirmation.user.role ?? undefined,
          avatarUrl: confirmation.user.avatarUrl ?? undefined,
          specialty: confirmation.user.specialty ?? undefined,
        }
      : undefined,
    shift: confirmation.shift,
  } satisfies ShiftConfirmation
}

function normalizeShift(
  shift: Partial<Shift>,
  fallbackLocationId: string,
  fallbackScheduleId: string,
): Shift {
  const confirmations = (shift.confirmations ?? []).map((confirmation) =>
    normalizeShiftConfirmation(confirmation),
  )
  const confirmedCount =
    typeof shift.confirmedCount === 'number'
      ? shift.confirmedCount
      : confirmations.filter((confirmation) => confirmation.status === 'ACCEPTED').length

  return {
    id: shift.id ?? `shift-${Date.now().toString(36)}`,
    scheduleId: shift.scheduleId ?? fallbackScheduleId,
    coverageBlockId: shift.coverageBlockId ?? null,
    locationId: shift.locationId ?? fallbackLocationId,
    date: normalizeDate(shift.date) ?? todayDate(),
    startTime: shift.startTime ?? '07:00',
    endTime: shift.endTime ?? '19:00',
    specialty: shift.specialty?.trim() || undefined,
    requiredCount: Number.isFinite(shift.requiredCount) ? Math.max(1, Number(shift.requiredCount)) : 1,
    valuePerShift: Number.isFinite(shift.valuePerShift) ? Math.max(0, Number(shift.valuePerShift)) : 0,
    source: (shift.source as ShiftSource | undefined) ?? 'EXTRA',
    notes: shift.notes?.trim() || undefined,
    createdAt: shift.createdAt ?? todayDate(),
    confirmations,
    confirmedCount,
    location: shift.location
      ? {
          id: shift.location.id,
          name: shift.location.name,
        }
      : undefined,
  }
}

function defaultCoverageBlock(scheduleId: string): ScheduleCoverageBlock {
  return {
    id: `block-${Date.now().toString(36)}-0`,
    scheduleId,
    label: null,
    specialty: null,
    coverageMode: 'FULL_DAY',
    coverageStartTime: undefined,
    coverageEndTime: undefined,
    shiftDurationHours: 12,
    professionalsPerShift: 1,
    shiftValue: DEFAULT_SHIFT_VALUE,
    orderIndex: 0,
  }
}

function normalizeSchedule(schedule: Partial<ManagerSchedule>) {
  const locationId = schedule.locationId ?? 'loc-unknown'
  const scheduleId = schedule.id ?? `schedule-${Date.now().toString(36)}`

  const coverageBlocks =
    schedule.coverageBlocks && schedule.coverageBlocks.length > 0
      ? schedule.coverageBlocks
          .map((block, idx) => normalizeCoverageBlock(block, scheduleId, idx))
          .sort((a, b) => a.orderIndex - b.orderIndex)
      : [defaultCoverageBlock(scheduleId)]

  const shifts = (schedule.shifts ?? []).map((shift) =>
    normalizeShift(shift, locationId, scheduleId),
  )

  const extraShifts =
    schedule.extraShifts && schedule.extraShifts.length > 0
      ? schedule.extraShifts.map((extraShift) => normalizeExtraShift(extraShift, locationId))
      : shifts
          .filter((shift) => shift.source === 'EXTRA')
          .map((shift) =>
            normalizeExtraShift(
              {
                id: shift.id,
                date: shift.date,
                startTime: shift.startTime,
                endTime: shift.endTime,
                requiredCount: shift.requiredCount,
                notes: shift.notes,
                locationId: shift.locationId,
              },
              locationId,
            ),
          )

  return {
    ...(schedule as Schedule),
    id: scheduleId,
    organizationId: schedule.organizationId ?? LOCAL_ORGANIZATION_ID,
    locationId,
    title: schedule.title ?? 'Escala sem título',
    description: schedule.description ?? undefined,
    startDate: normalizeDate(schedule.startDate) ?? todayDate(),
    endDate: normalizeDate(schedule.endDate) ?? todayDate(),
    publishedAt: normalizeDate(schedule.publishedAt),
    createdAt: normalizeDate(schedule.createdAt) ?? todayDate(),
    updatedAt: normalizeDate(schedule.updatedAt) ?? todayDate(),
    status: schedule.status ?? 'DRAFT',
    location: buildLocation(locationId, schedule.location?.name),
    shifts,
    extraShifts,
    requireSwapApproval: schedule.requireSwapApproval ?? true,
    coverageBlocks,
    geofence: normalizeGeofence(schedule.geofence),
  } satisfies ManagerSchedule
}

function withSortedSchedules(schedules: ManagerSchedule[]) {
  return [...schedules].sort((a, b) => b.startDate.localeCompare(a.startDate))
}

function validateCoverageBlock(block: CoverageBlockEditorInput, index: number) {
  const label = `Bloco ${index + 1}${block.label ? ` (${block.label})` : ''}`

  if (!Number.isFinite(block.shiftValue) || block.shiftValue <= 0) {
    throw new Error(`${label}: informe um valor por plantão maior que zero.`)
  }

  const coverageMode = normalizeCoverageMode(block.coverageMode)
  const coverageStartTime =
    coverageMode === 'CUSTOM_WINDOW'
      ? normalizeCoverageTime(block.coverageStartTime, '', coverageMode)
      : undefined
  const coverageEndTime =
    coverageMode === 'CUSTOM_WINDOW'
      ? normalizeCoverageTime(block.coverageEndTime, '', coverageMode)
      : undefined

  if (coverageMode === 'CUSTOM_WINDOW') {
    if (!isValidTime(coverageStartTime)) {
      throw new Error(`${label}: informe um horário de início válido.`)
    }
    if (!isValidTime(coverageEndTime)) {
      throw new Error(`${label}: informe um horário de término válido.`)
    }
    if (coverageStartTime === coverageEndTime) {
      throw new Error(`${label}: início e fim não podem ser iguais.`)
    }
  }

  const shiftDurationHours = normalizePositiveInteger(block.shiftDurationHours, 0)
  const professionalsPerShift = normalizePositiveInteger(block.professionalsPerShift, 0)

  if (shiftDurationHours < 1) {
    throw new Error(`${label}: informe a duração do plantão em horas.`)
  }

  if (professionalsPerShift < 1) {
    throw new Error(`${label}: informe quantos médicos por plantão.`)
  }

  const coverageDurationHours = getCoverageDurationHours(
    coverageMode,
    coverageStartTime,
    coverageEndTime,
  )

  if (!Number.isFinite(coverageDurationHours) || coverageDurationHours <= 0) {
    throw new Error(`${label}: período de cobertura inválido.`)
  }

  if (shiftDurationHours > coverageDurationHours) {
    throw new Error(`${label}: a duração do plantão não pode ser maior que a cobertura.`)
  }

  const shiftsPerPeriod = coverageDurationHours / shiftDurationHours
  if (!Number.isInteger(shiftsPerPeriod)) {
    throw new Error(`${label}: a duração deve dividir exatamente a cobertura (ex.: 24h/12h).`)
  }
}

function validateInput(input: ScheduleEditorInput) {
  if (!input.title.trim()) {
    throw new Error('Informe o título da escala.')
  }

  if (!input.locationId.trim()) {
    throw new Error('Selecione um local para a escala.')
  }

  if (!input.startDate || !input.endDate) {
    throw new Error('Informe a data de início e fim da escala.')
  }

  if (input.startDate > input.endDate) {
    throw new Error('A data de início não pode ser maior que a data final.')
  }

  if (!Array.isArray(input.coverageBlocks) || input.coverageBlocks.length === 0) {
    throw new Error('Adicione ao menos um bloco de cobertura.')
  }

  input.coverageBlocks.forEach((block, index) => validateCoverageBlock(block, index))

  if (input.geofence) {
    if (!Number.isFinite(input.geofence.lat) || input.geofence.lat < -90 || input.geofence.lat > 90) {
      throw new Error('Latitude da geofence inválida.')
    }
    if (!Number.isFinite(input.geofence.lng) || input.geofence.lng < -180 || input.geofence.lng > 180) {
      throw new Error('Longitude da geofence inválida.')
    }
    if (!Number.isFinite(input.geofence.radiusMeters) || input.geofence.radiusMeters < 30) {
      throw new Error('Raio da geofence deve ser maior ou igual a 30m.')
    }
  }
}

function validateExtraShiftInput(input: ScheduleExtraShiftInput) {
  if (!input.date) {
    throw new Error('Informe a data do turno extra.')
  }

  if (!input.startTime || !input.endTime) {
    throw new Error('Informe horário de início e fim do turno extra.')
  }

  if (input.startTime === input.endTime) {
    throw new Error('Horário de início e fim não podem ser iguais.')
  }

  if (!Number.isFinite(input.requiredCount) || input.requiredCount < 1) {
    throw new Error('Quantidade de profissionais deve ser maior que zero.')
  }
}

function buildScheduleRecord(
  input: ScheduleEditorInput,
  base: Pick<ManagerSchedule, 'id' | 'organizationId' | 'createdAt' | 'extraShifts' | 'shifts'> & {
    updatedAt?: string
  },
) {
  const normalizedPublishedAt =
    input.status === 'DRAFT' ? undefined : (normalizeDate(input.publishedAt) ?? todayDate())
  const normalizedLocationName = input.locationName?.trim()

  return normalizeSchedule({
    id: base.id,
    organizationId: base.organizationId,
    locationId: input.locationId,
    location: normalizedLocationName
      ? {
          id: input.locationId,
          name: normalizedLocationName,
        }
      : undefined,
    title: input.title.trim(),
    description: input.description?.trim() || undefined,
    startDate: normalizeDate(input.startDate) ?? todayDate(),
    endDate: normalizeDate(input.endDate) ?? todayDate(),
    coverageBlocks: input.coverageBlocks.map((block, idx) => ({
      id: block.id,
      scheduleId: base.id,
      label: block.label?.trim() || null,
      specialty: block.specialty?.trim() || null,
      coverageMode: normalizeCoverageMode(block.coverageMode),
      coverageStartTime: block.coverageStartTime,
      coverageEndTime: block.coverageEndTime,
      shiftDurationHours: block.shiftDurationHours,
      professionalsPerShift: block.professionalsPerShift,
      shiftValue: block.shiftValue,
      orderIndex: idx,
    })),
    status: input.status,
    publishedAt: normalizedPublishedAt,
    createdAt: normalizeDate(base.createdAt) ?? todayDate(),
    updatedAt: normalizeDate(base.updatedAt) ?? todayDate(),
    extraShifts: base.extraShifts,
    requireSwapApproval: input.requireSwapApproval,
    shifts: base.shifts ?? [],
    geofence: normalizeGeofence(input.geofence),
  })
}

export const useSchedulesStore = create<SchedulesState>()(
  (set, get) => ({
    schedules: [],
    hasFetched: false,

    createSchedule: (input) => {
      validateInput(input)

      const newSchedule = buildScheduleRecord(input, {
        id: `schedule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        organizationId: LOCAL_ORGANIZATION_ID,
        createdAt: todayDate(),
        updatedAt: todayDate(),
        extraShifts: [],
        shifts: [],
      })

      set((state) => ({
        schedules: withSortedSchedules([newSchedule, ...state.schedules]),
      }))

      return newSchedule
    },

    updateSchedule: (id, input) => {
      validateInput(input)

      const current = get().schedules.find((item) => item.id === id)
      if (!current) {
        throw new Error('Escala não encontrada.')
      }

      const updated = buildScheduleRecord(input, {
        id: current.id,
        organizationId: current.organizationId,
        createdAt: current.createdAt,
        updatedAt: todayDate(),
        extraShifts: current.extraShifts,
        shifts: current.shifts,
      })

      set((state) => ({
        schedules: withSortedSchedules(
          state.schedules.map((item) => (item.id === id ? updated : item)),
        ),
      }))

      return updated
    },

    deleteSchedule: (id) =>
      set((state) => ({
        schedules: state.schedules.filter((item) => item.id !== id),
      })),

    setSchedules: (schedules) =>
      set({
        hasFetched: true,
        schedules: withSortedSchedules(
          schedules.map((schedule) => normalizeSchedule(schedule)),
        ),
      }),

    upsertSchedule: (schedule) => {
      const normalized = normalizeSchedule(schedule)
      set((state) => {
        const exists = state.schedules.some((item) => item.id === normalized.id)
        return {
          schedules: withSortedSchedules(
            exists
              ? state.schedules.map((item) => (item.id === normalized.id ? normalized : item))
              : [normalized, ...state.schedules],
          ),
        }
      })
      return normalized
    },

    removeSchedule: (id) =>
      set((state) => ({
        schedules: state.schedules.filter((item) => item.id !== id),
      })),

    addExtraShift: (scheduleId, input) => {
      validateExtraShiftInput(input)

      const schedule = get().schedules.find((item) => item.id === scheduleId)
      if (!schedule) {
        throw new Error('Escala não encontrada para adicionar turno extra.')
      }

      if (input.date < schedule.startDate || input.date > schedule.endDate) {
        throw new Error('A data do turno extra precisa estar dentro do período da escala.')
      }

      const extraShift = normalizeExtraShift(
        {
          id: `extra-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          ...input,
        },
        input.locationId || schedule.locationId,
      )

      set((state) => ({
        schedules: state.schedules.map((item) =>
          item.id === scheduleId
            ? {
                ...item,
                updatedAt: todayDate(),
                extraShifts: [...item.extraShifts, extraShift].sort((a, b) =>
                  `${a.date}-${a.startTime}`.localeCompare(`${b.date}-${b.startTime}`),
                ),
              }
            : item,
        ),
      }))

      return extraShift
    },

    removeExtraShift: (scheduleId, extraShiftId) =>
      set((state) => ({
        schedules: state.schedules.map((item) =>
          item.id === scheduleId
            ? {
                ...item,
                updatedAt: todayDate(),
                extraShifts: item.extraShifts.filter(
                  (extraShift) => extraShift.id !== extraShiftId,
                ),
              }
            : item,
        ),
      })),

    resetSchedules: () => set({ schedules: [], hasFetched: false }),
  }),
)
