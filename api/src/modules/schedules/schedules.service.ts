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
import { CoverageBlockDto } from './dto/coverage-block.dto'

const OPEN_ENDED_SCHEDULE_END_DATE = '9999-12-31'
const DEFAULT_SHIFT_VALUE = 140_000
const DEFAULT_FULL_DAY_START_TIME = '07:00'
const OPEN_ENDED_GENERATION_DAYS = 90

const SCHEDULE_DETAILS_INCLUDE = {
  location: true,
  coverageBlocks: {
    orderBy: [{ orderIndex: 'asc' as const }, { createdAt: 'asc' as const }],
  },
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

type NormalizedCoverageBlock = {
  id?: string
  label: string | null
  specialty: string | null
  coverageMode: ScheduleCoverageMode
  coverageStartTime: string | null
  coverageEndTime: string | null
  shiftDurationHours: number
  professionalsPerShift: number
  shiftValue: number
  orderIndex: number
}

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

function buildShiftKey(
  coverageBlockId: string,
  date: string | Date,
  startTime: string,
  endTime: string,
) {
  return `${coverageBlockId}::${toDateKey(date)}::${startTime}::${endTime}`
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

function normalizeBlocks(blocks: CoverageBlockDto[]): NormalizedCoverageBlock[] {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    throw new BadRequestException('A escala precisa de ao menos um bloco de cobertura.')
  }

  return blocks.map((block, index) => {
    const coverageMode = block.coverageMode ?? ScheduleCoverageMode.FULL_DAY
    const coverageStartTime =
      coverageMode === ScheduleCoverageMode.CUSTOM_WINDOW ? block.coverageStartTime ?? null : null
    const coverageEndTime =
      coverageMode === ScheduleCoverageMode.CUSTOM_WINDOW ? block.coverageEndTime ?? null : null

    const coverageDurationHours = getCoverageDurationHours(
      coverageMode,
      coverageStartTime,
      coverageEndTime,
    )

    if (!Number.isFinite(coverageDurationHours) || coverageDurationHours <= 0) {
      throw new BadRequestException(
        `Bloco ${index + 1}: período de cobertura inválido.`,
      )
    }

    if (!Number.isFinite(block.shiftDurationHours) || block.shiftDurationHours < 1) {
      throw new BadRequestException(
        `Bloco ${index + 1}: duração do plantão inválida.`,
      )
    }

    if (block.shiftDurationHours > coverageDurationHours) {
      throw new BadRequestException(
        `Bloco ${index + 1}: a duração do plantão não pode ser maior que a cobertura.`,
      )
    }

    const shiftsPerPeriod = coverageDurationHours / block.shiftDurationHours
    if (!Number.isInteger(shiftsPerPeriod)) {
      throw new BadRequestException(
        `Bloco ${index + 1}: a duração do plantão precisa dividir exatamente a cobertura.`,
      )
    }

    return {
      id: block.id,
      label: block.label?.trim() || null,
      specialty: block.specialty?.trim() || null,
      coverageMode,
      coverageStartTime,
      coverageEndTime,
      shiftDurationHours: Math.round(block.shiftDurationHours),
      professionalsPerShift:
        Number.isFinite(block.professionalsPerShift) && block.professionalsPerShift > 0
          ? Math.round(block.professionalsPerShift)
          : 1,
      shiftValue:
        Number.isFinite(block.shiftValue) && block.shiftValue > 0
          ? Math.round(block.shiftValue)
          : DEFAULT_SHIFT_VALUE,
      orderIndex:
        Number.isFinite(block.orderIndex) && (block.orderIndex ?? 0) >= 0
          ? Math.round(block.orderIndex ?? 0)
          : index,
    }
  })
}

function buildShiftWindows(block: NormalizedCoverageBlock) {
  const coverageDurationHours = getCoverageDurationHours(
    block.coverageMode,
    block.coverageStartTime,
    block.coverageEndTime,
  )

  if (!Number.isFinite(coverageDurationHours) || coverageDurationHours <= 0) return []

  const shiftCount = coverageDurationHours / block.shiftDurationHours
  if (!Number.isInteger(shiftCount)) return []

  const startTime =
    block.coverageMode === ScheduleCoverageMode.FULL_DAY
      ? DEFAULT_FULL_DAY_START_TIME
      : block.coverageStartTime

  if (!startTime) return []

  const durationMinutes = block.shiftDurationHours * 60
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

type BaseShiftTemplate = {
  scheduleId: string
  coverageBlockId: string
  locationId: string
  date: Date
  startTime: string
  endTime: string
  specialty: string | null
  requiredCount: number
  valuePerShift: Prisma.Decimal
  source: ShiftSource
}

function buildBaseShiftTemplates(input: {
  scheduleId: string
  locationId: string
  startDate: string
  endDate: string
  blocks: Array<NormalizedCoverageBlock & { id: string }>
}): BaseShiftTemplate[] {
  const startDate = parseDateOnly(input.startDate)
  const endDate = resolveGenerationEndDate(input.startDate, input.endDate)

  const templates: BaseShiftTemplate[] = []

  for (let cursor = startDate; cursor <= endDate; cursor = addDaysUtc(cursor, 1)) {
    for (const block of input.blocks) {
      const windows = buildShiftWindows(block)
      if (windows.length === 0) continue

      for (const window of windows) {
        templates.push({
          scheduleId: input.scheduleId,
          coverageBlockId: block.id,
          locationId: input.locationId,
          date: new Date(cursor),
          startTime: window.startTime,
          endTime: window.endTime,
          specialty: block.specialty,
          requiredCount: block.professionalsPerShift,
          valuePerShift: new Prisma.Decimal(block.shiftValue),
          source: ShiftSource.BASE,
        })
      }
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
          coverageBlocks: {
            orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
          },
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

    const normalizedBlocks = normalizeBlocks(dto.coverageBlocks)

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
            requireSwapApproval: dto.requireSwapApproval ?? true,
            geofenceLat: dto.geofenceLat,
            geofenceLng: dto.geofenceLng,
            geofenceRadiusMeters: dto.geofenceRadiusMeters,
            geofenceAutoCheckInEnabled: dto.geofenceAutoCheckInEnabled ?? false,
            geofenceLabel: dto.geofenceLabel,
            status: 'DRAFT',
          },
        })

        const createdBlocks = await Promise.all(
          normalizedBlocks.map((block) =>
            tx.scheduleCoverageBlock.create({
              data: {
                scheduleId: schedule.id,
                label: block.label,
                specialty: block.specialty,
                coverageMode: block.coverageMode,
                coverageStartTime: block.coverageStartTime,
                coverageEndTime: block.coverageEndTime,
                shiftDurationHours: block.shiftDurationHours,
                professionalsPerShift: block.professionalsPerShift,
                shiftValue: block.shiftValue,
                orderIndex: block.orderIndex,
              },
            }),
          ),
        )

        await this.syncBaseShifts(tx, {
          scheduleId: schedule.id,
          locationId: dto.locationId,
          startDate: dto.startDate,
          endDate,
          blocks: createdBlocks.map((persisted, idx) => ({
            ...normalizedBlocks[idx],
            id: persisted.id,
          })),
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

    const blocksDirty = dto.coverageBlocks !== undefined
    const normalizedBlocks = blocksDirty
      ? normalizeBlocks(dto.coverageBlocks!)
      : schedule.coverageBlocks.map((b, idx) => ({
          id: b.id,
          label: b.label,
          specialty: b.specialty,
          coverageMode: b.coverageMode,
          coverageStartTime: b.coverageStartTime,
          coverageEndTime: b.coverageEndTime,
          shiftDurationHours: b.shiftDurationHours,
          professionalsPerShift: b.professionalsPerShift,
          shiftValue: b.shiftValue,
          orderIndex: b.orderIndex ?? idx,
        }))

    const updated = await this.prisma.$transaction(
      async (tx) => {
        const persistedBlocks = blocksDirty
          ? await this.syncCoverageBlocks(tx, id, schedule.coverageBlocks, normalizedBlocks)
          : schedule.coverageBlocks.map((b) => ({ id: b.id }))

        await this.syncBaseShifts(tx, {
          scheduleId: id,
          locationId: nextLocationId,
          startDate: nextStartDate,
          endDate: nextEndDate,
          blocks: persistedBlocks.map((persisted, idx) => ({
            ...normalizedBlocks[idx],
            id: persisted.id,
          })),
        })

        await tx.schedule.update({
          where: { id },
          data: {
            ...(dto.locationId !== undefined && { locationId: dto.locationId }),
            ...(dto.title !== undefined && { title: dto.title }),
            ...(dto.description !== undefined && { description: dto.description }),
            ...(dto.startDate !== undefined && { startDate: new Date(dto.startDate) }),
            ...(dto.endDate !== undefined && { endDate: new Date(dto.endDate) }),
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
    await this.findOne(id, organizationId)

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
            requireSwapApproval: original.requireSwapApproval,
            geofenceLat: original.geofenceLat,
            geofenceLng: original.geofenceLng,
            geofenceRadiusMeters: original.geofenceRadiusMeters,
            geofenceAutoCheckInEnabled: original.geofenceAutoCheckInEnabled,
            geofenceLabel: original.geofenceLabel,
            status: 'DRAFT',
          },
        })

        const blockIdMap = new Map<string, string>()
        for (const block of original.coverageBlocks) {
          const created = await tx.scheduleCoverageBlock.create({
            data: {
              scheduleId: newSchedule.id,
              label: block.label,
              specialty: block.specialty,
              coverageMode: block.coverageMode,
              coverageStartTime: block.coverageStartTime,
              coverageEndTime: block.coverageEndTime,
              shiftDurationHours: block.shiftDurationHours,
              professionalsPerShift: block.professionalsPerShift,
              shiftValue: block.shiftValue,
              orderIndex: block.orderIndex,
            },
          })
          blockIdMap.set(block.id, created.id)
        }

        if (original.shifts && original.shifts.length > 0) {
          await tx.shift.createMany({
            data: original.shifts.map((shift) => ({
              scheduleId: newSchedule.id,
              coverageBlockId: shift.coverageBlockId
                ? blockIdMap.get(shift.coverageBlockId) ?? null
                : null,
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

  private async syncCoverageBlocks(
    tx: Prisma.TransactionClient,
    scheduleId: string,
    existingBlocks: Array<{ id: string }>,
    desiredBlocks: NormalizedCoverageBlock[],
  ): Promise<Array<{ id: string }>> {
    const existingIds = new Set(existingBlocks.map((b) => b.id))
    const desiredWithId = desiredBlocks.filter((b) => b.id && existingIds.has(b.id))
    const keptIds = new Set(desiredWithId.map((b) => b.id!))

    const toDeleteIds = existingBlocks
      .filter((b) => !keptIds.has(b.id))
      .map((b) => b.id)

    if (toDeleteIds.length > 0) {
      const blockingCount = await tx.shiftConfirmation.count({
        where: {
          status: { in: ['PENDING', 'ACCEPTED'] },
          shift: { coverageBlockId: { in: toDeleteIds } },
        },
      })
      if (blockingCount > 0) {
        throw new BadRequestException(
          'Existem médicos designados em blocos que seriam removidos. Realoque-os antes de remover a cobertura.',
        )
      }
      await tx.shift.deleteMany({
        where: { coverageBlockId: { in: toDeleteIds }, source: 'BASE' },
      })
      await tx.scheduleCoverageBlock.deleteMany({ where: { id: { in: toDeleteIds } } })
    }

    const result: Array<{ id: string }> = []
    for (let idx = 0; idx < desiredBlocks.length; idx++) {
      const block = desiredBlocks[idx]
      if (block.id && existingIds.has(block.id)) {
        const updated = await tx.scheduleCoverageBlock.update({
          where: { id: block.id },
          data: {
            label: block.label,
            specialty: block.specialty,
            coverageMode: block.coverageMode,
            coverageStartTime: block.coverageStartTime,
            coverageEndTime: block.coverageEndTime,
            shiftDurationHours: block.shiftDurationHours,
            professionalsPerShift: block.professionalsPerShift,
            shiftValue: block.shiftValue,
            orderIndex: idx,
          },
        })
        result.push({ id: updated.id })
      } else {
        const created = await tx.scheduleCoverageBlock.create({
          data: {
            scheduleId,
            label: block.label,
            specialty: block.specialty,
            coverageMode: block.coverageMode,
            coverageStartTime: block.coverageStartTime,
            coverageEndTime: block.coverageEndTime,
            shiftDurationHours: block.shiftDurationHours,
            professionalsPerShift: block.professionalsPerShift,
            shiftValue: block.shiftValue,
            orderIndex: idx,
          },
        })
        result.push({ id: created.id })
      }
    }

    return result
  }

  private async syncBaseShifts(
    tx: Prisma.TransactionClient,
    input: {
      scheduleId: string
      locationId: string
      startDate: string
      endDate: string
      blocks: Array<NormalizedCoverageBlock & { id: string }>
    },
  ) {
    const desiredShifts = buildBaseShiftTemplates(input)
    const desiredByKey = new Map(
      desiredShifts.map((shift) => [
        buildShiftKey(shift.coverageBlockId, shift.date, shift.startTime, shift.endTime),
        shift,
      ]),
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
      existingBaseShifts
        .filter((shift) => shift.coverageBlockId !== null)
        .map((shift) => [
          buildShiftKey(shift.coverageBlockId!, shift.date, shift.startTime, shift.endTime),
          shift,
        ]),
    )

    const shiftsToRemove = existingBaseShifts.filter((shift) => {
      if (!shift.coverageBlockId) return true
      const key = buildShiftKey(
        shift.coverageBlockId,
        shift.date,
        shift.startTime,
        shift.endTime,
      )
      return !desiredByKey.has(key)
    })

    const blockingRemovals = shiftsToRemove.filter((shift) => shift._count.confirmations > 0)
    if (blockingRemovals.length > 0) {
      throw new BadRequestException(
        'Existem médicos designados em períodos que seriam removidos. Realoque-os antes de alterar a cobertura da escala.',
      )
    }

    const toCreate: BaseShiftTemplate[] = []
    const toUpdate: Array<{
      id: string
      data: {
        locationId: string
        requiredCount: number
        valuePerShift: Prisma.Decimal
        specialty: string | null
        coverageBlockId: string
        source: ShiftSource
      }
    }> = []

    for (const desired of desiredShifts) {
      const key = buildShiftKey(
        desired.coverageBlockId,
        desired.date,
        desired.startTime,
        desired.endTime,
      )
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
        existing.specialty !== desired.specialty ||
        existing.coverageBlockId !== desired.coverageBlockId ||
        existing.source !== desired.source

      if (shouldUpdate) {
        toUpdate.push({
          id: existing.id,
          data: {
            locationId: desired.locationId,
            requiredCount: desired.requiredCount,
            valuePerShift: desired.valuePerShift,
            specialty: desired.specialty,
            coverageBlockId: desired.coverageBlockId,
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
