import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import { Prisma, ScheduleCoverageMode, ShiftSource } from '@prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { CreateScheduleDto } from './dto/create-schedule.dto'
import { UpdateScheduleDto } from './dto/update-schedule.dto'
import { ScheduleFiltersDto } from './dto/schedule-filters.dto'

const OPEN_ENDED_SCHEDULE_END_DATE = '9999-12-31'
const DEFAULT_SHIFT_VALUE = 140_000
const DEFAULT_FULL_DAY_START_TIME = '07:00'
const OPEN_ENDED_GENERATION_DAYS = 90

const SCHEDULE_DETAILS_INCLUDE = {
  location: true,
  shifts: {
    include: {
      location: true,
      confirmations: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              crm: true,
              specialty: true,
              avatarUrl: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' as const },
      },
      _count: {
        select: {
          confirmations: {
            where: {
              status: 'ACCEPTED' as const,
            },
          },
        },
      },
    },
    orderBy: [{ date: 'asc' as const }, { startTime: 'asc' as const }],
  },
} satisfies Prisma.ScheduleInclude

function parseTimeToMinutes(value: string) {
  const [hourPart, minutePart] = value.split(':')
  const hours = Number(hourPart)
  const minutes = Number(minutePart)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return Number.NaN
  return hours * 60 + minutes
}

function minutesToTime(totalMinutes: number) {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440
  const hours = Math.floor(normalized / 60)
  const minutes = normalized % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

function parseDateOnly(value: string | Date) {
  if (value instanceof Date) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()))
  }

  const [yearPart, monthPart, dayPart] = value.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(yearPart, monthPart - 1, dayPart))
}

function toDateKey(value: string | Date) {
  return parseDateOnly(value).toISOString().slice(0, 10)
}

function addDaysUtc(date: Date, days: number) {
  const next = new Date(date)
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

function buildShiftKey(date: string | Date, startTime: string, endTime: string) {
  return `${toDateKey(date)}::${startTime}::${endTime}`
}

function getCoverageDurationHours(
  coverageMode: ScheduleCoverageMode,
  coverageStartTime?: string | null,
  coverageEndTime?: string | null,
) {
  if (coverageMode === ScheduleCoverageMode.FULL_DAY) return 24
  if (!coverageStartTime || !coverageEndTime) return Number.NaN

  const startMinutes = parseTimeToMinutes(coverageStartTime)
  const endMinutes = parseTimeToMinutes(coverageEndTime)
  if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes)) return Number.NaN
  if (startMinutes === endMinutes) return Number.NaN

  let durationMinutes = endMinutes - startMinutes
  if (durationMinutes < 0) durationMinutes += 24 * 60
  return durationMinutes / 60
}

function validateCoverageRules(input: {
  coverageMode: ScheduleCoverageMode
  coverageStartTime?: string | null
  coverageEndTime?: string | null
  shiftDurationHours?: number | null
}) {
  const coverageDurationHours = getCoverageDurationHours(
    input.coverageMode,
    input.coverageStartTime,
    input.coverageEndTime,
  )

  if (!Number.isFinite(coverageDurationHours) || coverageDurationHours <= 0) {
    throw new BadRequestException('Período de cobertura inválido.')
  }

  if (input.shiftDurationHours === null || input.shiftDurationHours === undefined) return

  if (input.shiftDurationHours > coverageDurationHours) {
    throw new BadRequestException(
      'A duração do plantão não pode ser maior que a janela de cobertura.',
    )
  }

  const shiftsPerPeriod = coverageDurationHours / input.shiftDurationHours
  if (!Number.isInteger(shiftsPerPeriod)) {
    throw new BadRequestException(
      'A duração do plantão deve dividir exatamente a cobertura da escala.',
    )
  }
}

function buildShiftWindows(input: {
  coverageMode: ScheduleCoverageMode
  coverageStartTime?: string | null
  coverageEndTime?: string | null
  shiftDurationHours?: number | null
}) {
  if (!input.shiftDurationHours || input.shiftDurationHours < 1) return []

  const coverageDurationHours = getCoverageDurationHours(
    input.coverageMode,
    input.coverageStartTime,
    input.coverageEndTime,
  )

  if (!Number.isFinite(coverageDurationHours) || coverageDurationHours <= 0) return []

  const shiftCount = coverageDurationHours / input.shiftDurationHours
  if (!Number.isInteger(shiftCount)) return []

  const startTime =
    input.coverageMode === ScheduleCoverageMode.FULL_DAY
      ? DEFAULT_FULL_DAY_START_TIME
      : input.coverageStartTime

  if (!startTime) return []

  const durationMinutes = input.shiftDurationHours * 60
  let cursorMinutes = parseTimeToMinutes(startTime)
  if (!Number.isFinite(cursorMinutes)) return []

  return Array.from({ length: shiftCount }, () => {
    const window = {
      startTime: minutesToTime(cursorMinutes),
      endTime: minutesToTime(cursorMinutes + durationMinutes),
    }
    cursorMinutes += durationMinutes
    return window
  })
}

function resolveGenerationEndDate(startDate: string, endDate: string) {
  const normalizedStart = parseDateOnly(startDate)
  if (endDate === OPEN_ENDED_SCHEDULE_END_DATE) {
    return addDaysUtc(normalizedStart, OPEN_ENDED_GENERATION_DAYS - 1)
  }

  return parseDateOnly(endDate)
}

function buildBaseShiftTemplates(input: {
  scheduleId: string
  locationId: string
  startDate: string
  endDate: string
  coverageMode: ScheduleCoverageMode
  coverageStartTime?: string | null
  coverageEndTime?: string | null
  shiftDurationHours?: number | null
  professionalsPerShift?: number | null
  shiftValue?: number | null
}) {
  const windows = buildShiftWindows(input)
  if (windows.length === 0) return [] as Array<{
    scheduleId: string
    locationId: string
    date: Date
    startTime: string
    endTime: string
    specialty: null
    requiredCount: number
    valuePerShift: Prisma.Decimal
    source: ShiftSource
  }>

  const requiredCount =
    Number.isFinite(input.professionalsPerShift) && Number(input.professionalsPerShift) > 0
      ? Math.round(Number(input.professionalsPerShift))
      : 1
  const valuePerShift =
    Number.isFinite(input.shiftValue) && Number(input.shiftValue) > 0
      ? new Prisma.Decimal(Math.round(Number(input.shiftValue)))
      : new Prisma.Decimal(DEFAULT_SHIFT_VALUE)

  const startDate = parseDateOnly(input.startDate)
  const endDate = resolveGenerationEndDate(input.startDate, input.endDate)

  const templates: Array<{
    scheduleId: string
    locationId: string
    date: Date
    startTime: string
    endTime: string
    specialty: null
    requiredCount: number
    valuePerShift: Prisma.Decimal
    source: ShiftSource
  }> = []

  for (let cursor = startDate; cursor <= endDate; cursor = addDaysUtc(cursor, 1)) {
    for (const window of windows) {
      templates.push({
        scheduleId: input.scheduleId,
        locationId: input.locationId,
        date: new Date(cursor),
        startTime: window.startTime,
        endTime: window.endTime,
        specialty: null,
        requiredCount,
        valuePerShift,
        source: ShiftSource.BASE,
      })
    }
  }

  return templates
}

@Injectable()
export class SchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findAll(organizationId: string, filters: ScheduleFiltersDto) {
    const { status, locationId, startDate, endDate, page = 1, limit = 20 } = filters
    const skip = (page - 1) * limit

    const where = {
      organizationId,
      ...(status !== undefined && { status }),
      ...(locationId !== undefined && { locationId }),
      ...(startDate !== undefined && { startDate: { gte: new Date(startDate) } }),
      ...(endDate !== undefined && { endDate: { lte: new Date(endDate) } }),
    }

    const [data, total] = await Promise.all([
      this.prisma.schedule.findMany({
        where,
        include: {
          location: true,
          _count: { select: { shifts: true } },
        },
        orderBy: { startDate: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.schedule.count({ where }),
    ])

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  async findOne(id: string, organizationId: string) {
    const schedule = await this.prisma.schedule.findFirst({
      where: { id, organizationId },
      include: SCHEDULE_DETAILS_INCLUDE,
    })

    if (!schedule) {
      throw new NotFoundException('Escala não encontrada')
    }

    return schedule
  }

  async create(organizationId: string, _userId: string, dto: CreateScheduleDto) {
    const location = await this.prisma.location.findFirst({
      where: { id: dto.locationId, organizationId, isActive: true },
    })

    if (!location) {
      throw new NotFoundException('Local não encontrado ou inativo')
    }

    const endDate = dto.endDate ?? OPEN_ENDED_SCHEDULE_END_DATE

    if (new Date(dto.startDate) > new Date(endDate)) {
      throw new BadRequestException('Data de início não pode ser posterior à data de fim')
    }

    const coverageMode = dto.coverageMode ?? ScheduleCoverageMode.FULL_DAY
    const coverageStartTime =
      coverageMode === ScheduleCoverageMode.CUSTOM_WINDOW ? dto.coverageStartTime : null
    const coverageEndTime =
      coverageMode === ScheduleCoverageMode.CUSTOM_WINDOW ? dto.coverageEndTime : null

    validateCoverageRules({
      coverageMode,
      coverageStartTime,
      coverageEndTime,
      shiftDurationHours: dto.shiftDurationHours ?? null,
    })

    const created = await this.prisma.$transaction(
      async (tx) => {
        const schedule = await tx.schedule.create({
          data: {
            organizationId,
            locationId: dto.locationId,
            title: dto.title,
            description: dto.description,
            startDate: new Date(dto.startDate),
            endDate: new Date(endDate),
            coverageMode,
            coverageStartTime,
            coverageEndTime,
            shiftDurationHours: dto.shiftDurationHours,
            professionalsPerShift: dto.professionalsPerShift,
            shiftValue: dto.shiftValue ?? DEFAULT_SHIFT_VALUE,
            requireSwapApproval: dto.requireSwapApproval ?? true,
            geofenceLat: dto.geofenceLat,
            geofenceLng: dto.geofenceLng,
            geofenceRadiusMeters: dto.geofenceRadiusMeters,
            geofenceAutoCheckInEnabled: dto.geofenceAutoCheckInEnabled ?? false,
            geofenceLabel: dto.geofenceLabel,
            status: 'DRAFT',
          },
        })

        await this.syncBaseShifts(tx, {
          scheduleId: schedule.id,
          locationId: dto.locationId,
          startDate: dto.startDate,
          endDate,
          coverageMode,
          coverageStartTime,
          coverageEndTime,
          shiftDurationHours: dto.shiftDurationHours ?? null,
          professionalsPerShift: dto.professionalsPerShift ?? null,
          shiftValue: dto.shiftValue ?? DEFAULT_SHIFT_VALUE,
        })

        return tx.schedule.findUniqueOrThrow({
          where: { id: schedule.id },
          include: SCHEDULE_DETAILS_INCLUDE,
        })
      },
      { timeout: 30_000 },
    )

    return created
  }

  async update(id: string, organizationId: string, dto: UpdateScheduleDto) {
    const schedule = await this.findOne(id, organizationId)

    if (schedule.status === 'CLOSED' || schedule.status === 'ARCHIVED') {
      throw new BadRequestException('Não é possível editar uma escala fechada ou arquivada')
    }

    if (dto.locationId) {
      const location = await this.prisma.location.findFirst({
        where: { id: dto.locationId, organizationId, isActive: true },
      })
      if (!location) throw new NotFoundException('Local não encontrado ou inativo')
    }

    const nextStartDate = dto.startDate ?? schedule.startDate.toISOString().slice(0, 10)
    const nextEndDate = dto.endDate ?? schedule.endDate.toISOString().slice(0, 10)
    if (new Date(nextStartDate) > new Date(nextEndDate)) {
      throw new BadRequestException('Data de início não pode ser posterior à data de fim')
    }

    const nextLocationId = dto.locationId ?? schedule.locationId
    const nextCoverageMode = dto.coverageMode ?? schedule.coverageMode
    const nextCoverageStartTime =
      (dto.coverageMode ?? schedule.coverageMode) === ScheduleCoverageMode.CUSTOM_WINDOW
        ? dto.coverageStartTime ?? schedule.coverageStartTime
        : null
    const nextCoverageEndTime =
      (dto.coverageMode ?? schedule.coverageMode) === ScheduleCoverageMode.CUSTOM_WINDOW
        ? dto.coverageEndTime ?? schedule.coverageEndTime
        : null
    const nextShiftDurationHours = dto.shiftDurationHours ?? schedule.shiftDurationHours
    const nextProfessionalsPerShift =
      dto.professionalsPerShift ?? schedule.professionalsPerShift ?? 1
    const nextShiftValue = dto.shiftValue ?? schedule.shiftValue ?? DEFAULT_SHIFT_VALUE

    validateCoverageRules({
      coverageMode: nextCoverageMode,
      coverageStartTime: nextCoverageStartTime,
      coverageEndTime: nextCoverageEndTime,
      shiftDurationHours: nextShiftDurationHours,
    })

    const updated = await this.prisma.$transaction(
      async (tx) => {
        await this.syncBaseShifts(tx, {
          scheduleId: id,
          locationId: nextLocationId,
          startDate: nextStartDate,
          endDate: nextEndDate,
          coverageMode: nextCoverageMode,
          coverageStartTime: nextCoverageStartTime,
          coverageEndTime: nextCoverageEndTime,
          shiftDurationHours: nextShiftDurationHours,
          professionalsPerShift: nextProfessionalsPerShift,
          shiftValue: nextShiftValue,
        })

        await tx.schedule.update({
          where: { id },
          data: {
            ...(dto.locationId !== undefined && { locationId: dto.locationId }),
            ...(dto.title !== undefined && { title: dto.title }),
            ...(dto.description !== undefined && { description: dto.description }),
            ...(dto.startDate !== undefined && { startDate: new Date(dto.startDate) }),
            ...(dto.endDate !== undefined && { endDate: new Date(dto.endDate) }),
            ...(dto.coverageMode !== undefined && { coverageMode: dto.coverageMode }),
            ...(dto.coverageMode === ScheduleCoverageMode.FULL_DAY && {
              coverageStartTime: null,
              coverageEndTime: null,
            }),
            ...(dto.coverageMode === ScheduleCoverageMode.CUSTOM_WINDOW && {
              coverageStartTime: dto.coverageStartTime,
              coverageEndTime: dto.coverageEndTime,
            }),
            ...(dto.coverageMode === undefined &&
              dto.coverageStartTime !== undefined && { coverageStartTime: dto.coverageStartTime }),
            ...(dto.coverageMode === undefined &&
              dto.coverageEndTime !== undefined && { coverageEndTime: dto.coverageEndTime }),
            ...(dto.shiftDurationHours !== undefined && {
              shiftDurationHours: dto.shiftDurationHours,
            }),
            ...(dto.professionalsPerShift !== undefined && {
              professionalsPerShift: dto.professionalsPerShift,
            }),
            ...(dto.shiftValue !== undefined && { shiftValue: dto.shiftValue }),
            ...(dto.requireSwapApproval !== undefined && {
              requireSwapApproval: dto.requireSwapApproval,
            }),
            ...(dto.geofenceLat !== undefined && { geofenceLat: dto.geofenceLat }),
            ...(dto.geofenceLng !== undefined && { geofenceLng: dto.geofenceLng }),
            ...(dto.geofenceRadiusMeters !== undefined && {
              geofenceRadiusMeters: dto.geofenceRadiusMeters,
            }),
            ...(dto.geofenceAutoCheckInEnabled !== undefined && {
              geofenceAutoCheckInEnabled: dto.geofenceAutoCheckInEnabled,
            }),
            ...(dto.geofenceLabel !== undefined && { geofenceLabel: dto.geofenceLabel }),
            ...(dto.status !== undefined && { status: dto.status }),
            ...(dto.status === 'PUBLISHED' &&
              schedule.status === 'DRAFT' && { publishedAt: new Date() }),
          },
        })

        return tx.schedule.findUniqueOrThrow({
          where: { id },
          include: SCHEDULE_DETAILS_INCLUDE,
        })
      },
      { timeout: 30_000 },
    )

    this.eventEmitter.emit('schedule.updated', { scheduleId: id, organizationId })

    return updated
  }

  async publish(id: string, organizationId: string) {
    const schedule = await this.findOne(id, organizationId)

    if (schedule.status !== 'DRAFT') {
      throw new BadRequestException('Apenas escalas em rascunho podem ser publicadas')
    }

    const published = await this.prisma.schedule.update({
      where: { id },
      data: {
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
      include: SCHEDULE_DETAILS_INCLUDE,
    })

    this.eventEmitter.emit('schedule.published', {
      scheduleId: id,
      organizationId,
      schedule: published,
    })

    return published
  }

  async close(id: string, organizationId: string) {
    const schedule = await this.findOne(id, organizationId)

    if (schedule.status !== 'PUBLISHED') {
      throw new BadRequestException('Apenas escalas publicadas podem ser fechadas')
    }

    return this.prisma.schedule.update({
      where: { id },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
      },
      include: { location: true },
    })
  }

  async archive(id: string, organizationId: string) {
    const schedule = await this.findOne(id, organizationId)

    if (schedule.status !== 'CLOSED') {
      throw new BadRequestException('Apenas escalas fechadas podem ser arquivadas')
    }

    return this.prisma.schedule.update({
      where: { id },
      data: { status: 'ARCHIVED' },
      include: { location: true },
    })
  }

  async remove(id: string, organizationId: string) {
    const schedule = await this.findOne(id, organizationId)

    if (schedule.status !== 'DRAFT') {
      throw new BadRequestException('Apenas escalas em rascunho podem ser excluídas')
    }

    await this.prisma.schedule.delete({ where: { id } })

    return { message: 'Escala excluída com sucesso' }
  }

  async duplicate(id: string, organizationId: string) {
    const original = await this.findOne(id, organizationId)

    const duplicated = await this.prisma.$transaction(
      async (tx) => {
        const newSchedule = await tx.schedule.create({
          data: {
            organizationId,
            locationId: original.locationId,
            title: `${original.title} (Cópia)`,
            description: original.description,
            startDate: original.startDate,
            endDate: original.endDate,
            coverageMode: original.coverageMode,
            coverageStartTime: original.coverageStartTime,
            coverageEndTime: original.coverageEndTime,
            shiftDurationHours: original.shiftDurationHours,
            professionalsPerShift: original.professionalsPerShift,
            shiftValue: original.shiftValue,
            requireSwapApproval: original.requireSwapApproval,
            geofenceLat: original.geofenceLat,
            geofenceLng: original.geofenceLng,
            geofenceRadiusMeters: original.geofenceRadiusMeters,
            geofenceAutoCheckInEnabled: original.geofenceAutoCheckInEnabled,
            geofenceLabel: original.geofenceLabel,
            status: 'DRAFT',
          },
        })

        if (original.shifts && original.shifts.length > 0) {
          await tx.shift.createMany({
            data: original.shifts.map((shift) => ({
              scheduleId: newSchedule.id,
              locationId: shift.locationId,
              date: shift.date,
              startTime: shift.startTime,
              endTime: shift.endTime,
              specialty: shift.specialty,
              requiredCount: shift.requiredCount,
              valuePerShift: shift.valuePerShift,
              source: shift.source,
              notes: shift.notes,
            })),
          })
        }

        return tx.schedule.findUniqueOrThrow({
          where: { id: newSchedule.id },
          include: SCHEDULE_DETAILS_INCLUDE,
        })
      },
      { timeout: 30_000 },
    )

    return duplicated
  }

  private async syncBaseShifts(
    tx: Prisma.TransactionClient,
    input: {
      scheduleId: string
      locationId: string
      startDate: string
      endDate: string
      coverageMode: ScheduleCoverageMode
      coverageStartTime?: string | null
      coverageEndTime?: string | null
      shiftDurationHours?: number | null
      professionalsPerShift?: number | null
      shiftValue?: number | null
    },
  ) {
    const desiredShifts = buildBaseShiftTemplates(input)
    const desiredByKey = new Map(
      desiredShifts.map((shift) => [buildShiftKey(shift.date, shift.startTime, shift.endTime), shift]),
    )

    const existingBaseShifts = await tx.shift.findMany({
      where: {
        scheduleId: input.scheduleId,
        source: ShiftSource.BASE,
      },
      include: {
        _count: {
          select: {
            confirmations: {
              where: {
                status: { in: ['PENDING', 'ACCEPTED'] },
              },
            },
          },
        },
      },
    })

    const existingByKey = new Map(
      existingBaseShifts.map((shift) => [
        buildShiftKey(shift.date, shift.startTime, shift.endTime),
        shift,
      ]),
    )

    const shiftsToRemove = existingBaseShifts.filter(
      (shift) => !desiredByKey.has(buildShiftKey(shift.date, shift.startTime, shift.endTime)),
    )

    const blockingRemovals = shiftsToRemove.filter((shift) => shift._count.confirmations > 0)
    if (blockingRemovals.length > 0) {
      throw new BadRequestException(
        'Existem médicos designados em períodos que seriam removidos. Realoque-os antes de alterar a cobertura da escala.',
      )
    }

    const toCreate: typeof desiredShifts = []
    const toUpdate: Array<{ id: string; data: { locationId: string; requiredCount: number; valuePerShift: Prisma.Decimal; source: ShiftSource } }> = []

    for (const desired of desiredShifts) {
      const key = buildShiftKey(desired.date, desired.startTime, desired.endTime)
      const existing = existingByKey.get(key)

      if (!existing) {
        toCreate.push(desired)
        continue
      }

      if (existing._count.confirmations > desired.requiredCount) {
        throw new BadRequestException(
          'A nova configuração reduz vagas abaixo do número de médicos já designados em um ou mais plantões.',
        )
      }

      const shouldUpdate =
        existing.locationId !== desired.locationId ||
        existing.requiredCount !== desired.requiredCount ||
        existing.valuePerShift.toString() !== desired.valuePerShift.toString() ||
        existing.source !== desired.source

      if (shouldUpdate) {
        toUpdate.push({
          id: existing.id,
          data: {
            locationId: desired.locationId,
            requiredCount: desired.requiredCount,
            valuePerShift: desired.valuePerShift,
            source: desired.source,
          },
        })
      }
    }

    if (toCreate.length > 0) {
      await tx.shift.createMany({ data: toCreate })
    }

    if (toUpdate.length > 0) {
      await Promise.all(
        toUpdate.map((item) => tx.shift.update({ where: { id: item.id }, data: item.data })),
      )
    }

    if (shiftsToRemove.length > 0) {
      await tx.shift.deleteMany({
        where: {
          id: { in: shiftsToRemove.map((shift) => shift.id) },
        },
      })
    }
  }
}
