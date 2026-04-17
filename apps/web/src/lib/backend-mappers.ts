import type {
  ConfirmationStatus,
  ScheduleCoverageBlock,
  ScheduleCoverageMode,
  ScheduleStatus,
  ShiftSource,
} from '@agendaplantao/shared'
import type { ManagerLocation } from '@/store/locations.store'
import type { ProfessionalProfile } from '@/store/professionals.store'
import type { ManagerSchedule, ScheduleGeofenceConfig } from '@/store/schedules.store'

type ApiLocation = {
  id: string
  name: string
  isActive?: boolean
  createdAt?: string
  updatedAt?: string
}

type ApiCoverageBlock = {
  id: string
  scheduleId: string
  label?: string | null
  specialty?: string | null
  coverageMode?: ScheduleCoverageMode | null
  coverageStartTime?: string | null
  coverageEndTime?: string | null
  shiftDurationHours: number
  professionalsPerShift: number
  shiftValue: number
  orderIndex?: number | null
  createdAt?: string | null
  updatedAt?: string | null
}

type ApiSchedule = {
  id: string
  organizationId: string
  locationId: string
  title: string
  description?: string | null
  startDate: string
  endDate: string
  coverageBlocks?: ApiCoverageBlock[] | null
  requireSwapApproval?: boolean | null
  geofenceLat?: number | null
  geofenceLng?: number | null
  geofenceRadiusMeters?: number | null
  geofenceAutoCheckInEnabled?: boolean | null
  geofenceLabel?: string | null
  status: ScheduleStatus
  publishedAt?: string | null
  createdAt: string
  updatedAt: string
  location?: ApiLocation | null
  shifts?: ApiShift[] | null
}

type ApiShift = {
  id: string
  scheduleId: string
  coverageBlockId?: string | null
  date: string
  startTime: string
  endTime: string
  specialty?: string | null
  requiredCount?: number | null
  valuePerShift?: string | number | null
  source?: ShiftSource | null
  notes?: string | null
  locationId: string
  createdAt?: string
  location?: ApiLocation | null
  confirmations?: ApiShiftConfirmation[] | null
  _count?: {
    confirmations?: number | null
  } | null
}

type ApiShiftConfirmation = {
  id: string
  shiftId: string
  userId: string
  status: ConfirmationStatus
  confirmedAt?: string | null
  cancelledAt?: string | null
  notes?: string | null
  createdAt: string
  user?: {
    id: string
    name: string
    email?: string | null
    role?: string | null
    crm?: string | null
    specialty?: string | null
    avatarUrl?: string | null
  } | null
}

type ApiUser = {
  id: string
  name: string
  email: string
  crm?: string | null
  specialty?: string | null
  phone?: string | null
  isActive?: boolean
}

export type ApiInviteCode = {
  id: string
  code: string
  sectorName: string
  issuedByName: string
  status: 'ACTIVE' | 'USED' | 'EXPIRED' | 'REVOKED'
  expiresAt: string
  createdAt: string
}

function toDateKey(value?: string | null) {
  if (!value) return new Date().toISOString().slice(0, 10)
  return value.slice(0, 10)
}

export function mapApiLocationToManager(location: ApiLocation): ManagerLocation {
  return {
    id: location.id,
    name: location.name,
    criticality: 'Média',
    occupancyRate: 0,
    pendingShifts: 0,
    activeProfessionals: 0,
    monthlyCost: 0,
    isActive: location.isActive ?? true,
    createdAt: toDateKey(location.createdAt),
    updatedAt: toDateKey(location.updatedAt),
  }
}

function buildScheduleGeofence(schedule: ApiSchedule): ScheduleGeofenceConfig | undefined {
  if (!Number.isFinite(schedule.geofenceLat) || !Number.isFinite(schedule.geofenceLng)) {
    return undefined
  }

  return {
    lat: Number(schedule.geofenceLat),
    lng: Number(schedule.geofenceLng),
    radiusMeters:
      Number.isFinite(schedule.geofenceRadiusMeters) && Number(schedule.geofenceRadiusMeters) >= 30
        ? Math.round(Number(schedule.geofenceRadiusMeters))
        : 180,
    autoCheckInEnabled: Boolean(schedule.geofenceAutoCheckInEnabled),
    label: schedule.geofenceLabel ?? undefined,
  }
}

function mapApiCoverageBlock(block: ApiCoverageBlock, idx: number): ScheduleCoverageBlock {
  return {
    id: block.id,
    scheduleId: block.scheduleId,
    label: block.label ?? null,
    specialty: block.specialty ?? null,
    coverageMode: block.coverageMode ?? 'FULL_DAY',
    coverageStartTime: block.coverageStartTime ?? undefined,
    coverageEndTime: block.coverageEndTime ?? undefined,
    shiftDurationHours: Number(block.shiftDurationHours),
    professionalsPerShift: Number(block.professionalsPerShift),
    shiftValue: Number(block.shiftValue),
    orderIndex: Number.isFinite(block.orderIndex) ? Number(block.orderIndex) : idx,
    createdAt: block.createdAt ?? undefined,
    updatedAt: block.updatedAt ?? undefined,
  }
}

export function mapApiScheduleToManager(schedule: ApiSchedule): ManagerSchedule {
  const shifts =
    schedule.shifts?.map((shift) => {
      const acceptedConfirmations =
        shift.confirmations?.filter((confirmation) => confirmation.status === 'ACCEPTED') ?? []

      return {
        id: shift.id,
        scheduleId: shift.scheduleId,
        coverageBlockId: shift.coverageBlockId ?? null,
        locationId: shift.locationId,
        date: toDateKey(shift.date),
        startTime: shift.startTime,
        endTime: shift.endTime,
        specialty: shift.specialty ?? undefined,
        requiredCount: shift.requiredCount ?? 1,
        valuePerShift:
          Number.isFinite(Number(shift.valuePerShift)) && Number(shift.valuePerShift) > 0
            ? Number(shift.valuePerShift)
            : 0,
        source: shift.source ?? 'EXTRA',
        notes: shift.notes ?? undefined,
        createdAt: toDateKey(shift.createdAt),
        location: shift.location
          ? {
              id: shift.location.id,
              name: shift.location.name,
            }
          : undefined,
        confirmations:
          shift.confirmations?.map((confirmation) => ({
            id: confirmation.id,
            shiftId: confirmation.shiftId,
            userId: confirmation.userId,
            status: confirmation.status,
            confirmedAt: confirmation.confirmedAt ?? undefined,
            cancelledAt: confirmation.cancelledAt ?? undefined,
            notes: confirmation.notes ?? undefined,
            createdAt: confirmation.createdAt,
            user: confirmation.user
              ? {
                  id: confirmation.user.id,
                  name: confirmation.user.name,
                  email: confirmation.user.email ?? undefined,
                  role: confirmation.user.role ?? undefined,
                  crm: confirmation.user.crm ?? undefined,
                  specialty: confirmation.user.specialty ?? undefined,
                  avatarUrl: confirmation.user.avatarUrl ?? undefined,
                }
              : undefined,
          })) ?? [],
        confirmedCount: shift._count?.confirmations ?? acceptedConfirmations.length,
      }
    }) ?? []

  const extraShifts = shifts
    .filter((shift) => shift.source === 'EXTRA')
    .map((shift) => ({
      id: shift.id,
      date: shift.date,
      startTime: shift.startTime,
      endTime: shift.endTime,
      requiredCount: shift.requiredCount,
      notes: shift.notes,
      locationId: shift.locationId,
    }))

  const coverageBlocks =
    schedule.coverageBlocks?.map((block, idx) => mapApiCoverageBlock(block, idx)) ?? []

  return {
    id: schedule.id,
    organizationId: schedule.organizationId,
    locationId: schedule.locationId,
    title: schedule.title,
    description: schedule.description ?? undefined,
    startDate: toDateKey(schedule.startDate),
    endDate: toDateKey(schedule.endDate),
    coverageBlocks,
    status: schedule.status,
    publishedAt: schedule.publishedAt ? toDateKey(schedule.publishedAt) : undefined,
    createdAt: toDateKey(schedule.createdAt),
    updatedAt: toDateKey(schedule.updatedAt),
    shifts,
    location: schedule.location
      ? {
          id: schedule.location.id,
          name: schedule.location.name,
        }
      : undefined,
    extraShifts,
    requireSwapApproval: schedule.requireSwapApproval ?? true,
    geofence: buildScheduleGeofence(schedule),
  }
}

export function mapApiProfessionalToProfessional(user: ApiUser): ProfessionalProfile {
  return {
    id: user.id,
    userId: user.id,
    name: user.name,
    email: user.email,
    crm: user.crm ?? 'CRM não informado',
    specialty: user.specialty ?? 'Especialidade não informada',
    phone: user.phone ?? undefined,
    status: user.isActive ? 'Ativo' : 'Indisponível',
    hospitalStatus: user.isActive ? 'ATIVO' : 'REMOVIDO',
    acceptanceRate: 0,
    completedShifts: 0,
    nextAvailability: '—',
    locations: [],
  }
}
