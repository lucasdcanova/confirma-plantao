import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common'
import { ConfirmationStatus, UserRole } from '@prisma/client'
import { Decimal } from '@prisma/client/runtime/library'
import { EventEmitter2 } from '@nestjs/event-emitter'
import { PrismaService } from '../../prisma/prisma.service'
import { AssignRecurringDto } from './dto/assign-recurring.dto'

interface ConfirmationFilters {
  status?: string
  page?: number
  limit?: number
}

const ACTIVE_SCHEDULE_STATUSES = ['DRAFT', 'PUBLISHED'] as const
const DOCTOR_CONFIRMABLE_SCHEDULE_STATUSES = ['PUBLISHED'] as const

@Injectable()
export class ConfirmationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findByShift(shiftId: string, organizationId: string) {
    const shift = await this.prisma.shift.findFirst({
      where: { id: shiftId, schedule: { organizationId } },
    })

    if (!shift) {
      throw new NotFoundException('Plantão não encontrado')
    }

    return this.prisma.shiftConfirmation.findMany({
      where: { shiftId },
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
      orderBy: { createdAt: 'asc' },
    })
  }

  async findByUser(userId: string, organizationId: string, filters: ConfirmationFilters = {}) {
    const { status, page = 1, limit = 20 } = filters
    const skip = (page - 1) * limit

    const where = {
      userId,
      shift: { schedule: { organizationId } },
      ...(status !== undefined && { status: status as ConfirmationStatus }),
    }

    const [data, total] = await Promise.all([
      this.prisma.shiftConfirmation.findMany({
        where,
        include: {
          shift: {
            include: { location: true, schedule: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.shiftConfirmation.count({ where }),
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

  async confirm(shiftId: string, userId: string, organizationId: string) {
    return this.assignAcceptedConfirmation({
      shiftId,
      userId,
      organizationId,
      allowedScheduleStatuses: [...DOCTOR_CONFIRMABLE_SCHEDULE_STATUSES],
      duplicateMessage: 'Você já confirmou este plantão',
    })
  }

  async assignByManager(shiftId: string, userId: string, organizationId: string) {
    const professional = await this.prisma.user.findFirst({
      where: {
        id: userId,
        organizationId,
        role: UserRole.PROFESSIONAL,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true },
    })

    if (!professional) {
      throw new NotFoundException('Profissional não encontrado ou indisponível')
    }

    return this.assignAcceptedConfirmation({
      shiftId,
      userId,
      organizationId,
      allowedScheduleStatuses: [...ACTIVE_SCHEDULE_STATUSES],
      duplicateMessage: 'Profissional já designado para este plantão',
    })
  }

  async cancel(confirmationId: string, userId: string) {
    const confirmation = await this.prisma.shiftConfirmation.findFirst({
      where: { id: confirmationId, userId },
      include: { shift: { include: { schedule: true, location: true } } },
    })

    if (!confirmation) {
      throw new NotFoundException('Confirmação não encontrada')
    }

    return this.cancelConfirmationRecord(confirmation.id, confirmation)
  }

  async unassignByManager(confirmationId: string, organizationId: string) {
    const confirmation = await this.prisma.shiftConfirmation.findFirst({
      where: {
        id: confirmationId,
        shift: { schedule: { organizationId } },
      },
      include: {
        shift: {
          include: {
            schedule: true,
            location: true,
          },
        },
      },
    })

    if (!confirmation) {
      throw new NotFoundException('Confirmação não encontrada')
    }

    return this.cancelConfirmationRecord(confirmation.id, confirmation)
  }

  async getAvailableShifts(userId: string, organizationId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId },
      select: { specialty: true },
    })

    if (!user) throw new NotFoundException('Usuário não encontrado')

    const confirmedShiftIds = await this.prisma.shiftConfirmation
      .findMany({
        where: { userId, status: 'ACCEPTED' },
        select: { shiftId: true },
      })
      .then((list) => list.map((c) => c.shiftId))

    const assignedLocationIds = await this.prisma.locationProfessional
      .findMany({
        where: { userId },
        select: { locationId: true },
      })
      .then((list) => list.map((lp) => lp.locationId))

    const shifts = await this.prisma.shift.findMany({
      where: {
        id: { notIn: confirmedShiftIds.length > 0 ? confirmedShiftIds : ['__none__'] },
        ...(assignedLocationIds.length > 0 && { locationId: { in: assignedLocationIds } }),
        schedule: {
          organizationId,
          status: 'PUBLISHED',
        },
        date: { gte: new Date() },
      },
      include: {
        location: true,
        schedule: true,
        _count: {
          select: {
            confirmations: { where: { status: 'ACCEPTED' } },
          },
        },
      },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    })

    return shifts.filter((shift) => shift._count.confirmations < shift.requiredCount)
  }

  async assignRecurring(dto: AssignRecurringDto, organizationId: string) {
    const { scheduleId, userId, dayOfWeek, startTime } = dto

    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId, isActive: true },
    })
    if (!user) throw new NotFoundException('Profissional não encontrado')

    // Find all shifts in the schedule matching the day-of-week pattern
    const allShifts = await this.prisma.shift.findMany({
      where: {
        scheduleId,
        schedule: { organizationId, status: { in: ['DRAFT', 'PUBLISHED'] } },
        ...(startTime ? { startTime } : {}),
      },
      include: {
        _count: { select: { confirmations: { where: { status: 'ACCEPTED' } } } },
      },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    })

    // Filter by day of week (JS getDay(): 0=Sunday)
    const matchingShifts = allShifts.filter((shift) => {
      const shiftDate = new Date(shift.date)
      return shiftDate.getUTCDay() === dayOfWeek
    })

    // Filter out full shifts and already-assigned shifts
    const existingConfirmations = await this.prisma.shiftConfirmation.findMany({
      where: { userId, shiftId: { in: matchingShifts.map((s) => s.id) }, status: 'ACCEPTED' },
      select: { shiftId: true },
    })
    const alreadyAssignedIds = new Set(existingConfirmations.map((c) => c.shiftId))

    const shiftsToAssign = matchingShifts.filter(
      (shift) => !alreadyAssignedIds.has(shift.id) && shift._count.confirmations < shift.requiredCount,
    )

    if (shiftsToAssign.length === 0) {
      return { assigned: 0, skipped: matchingShifts.length, message: 'Nenhum plantão disponível para este padrão' }
    }

    // Create confirmations in batch
    let assigned = 0
    for (const shift of shiftsToAssign) {
      try {
        await this.prisma.$transaction(async (tx) => {
          const confirmation = await tx.shiftConfirmation.create({
            data: {
              shiftId: shift.id,
              userId,
              status: 'ACCEPTED',
              confirmedAt: new Date(),
            },
          })

          if (shift.valuePerShift && Number(shift.valuePerShift) > 0) {
            await tx.financialRecord.create({
              data: {
                userId,
                confirmationId: confirmation.id,
                amount: shift.valuePerShift,
                status: 'PENDING',
              },
            })
          }
        })
        assigned++
      } catch {
        // Skip conflicts (unique constraint, etc.)
      }
    }

    return {
      assigned,
      skipped: matchingShifts.length - assigned,
      total: matchingShifts.length,
      message: `${assigned} plantão(ões) designado(s) com sucesso`,
    }
  }

  private async assignAcceptedConfirmation(input: {
    shiftId: string
    userId: string
    organizationId: string
    allowedScheduleStatuses: string[]
    duplicateMessage: string
  }) {
    const { shiftId, userId, organizationId, allowedScheduleStatuses, duplicateMessage } = input

    const shift = await this.prisma.shift.findFirst({
      where: {
        id: shiftId,
        schedule: { organizationId },
      },
      include: {
        schedule: true,
        location: true,
        _count: {
          select: {
            confirmations: { where: { status: 'ACCEPTED' } },
          },
        },
      },
    })

    if (!shift) {
      throw new NotFoundException('Plantão não encontrado')
    }

    if (!allowedScheduleStatuses.includes(shift.schedule.status)) {
      if (allowedScheduleStatuses.length === 1 && allowedScheduleStatuses[0] === 'PUBLISHED') {
        throw new BadRequestException('Plantão não está disponível para confirmação')
      }

      throw new BadRequestException('Não é possível designar profissionais para esta escala')
    }

    const existing = await this.prisma.shiftConfirmation.findUnique({
      where: { shiftId_userId: { shiftId, userId } },
    })

    if (existing?.status === 'ACCEPTED') {
      throw new ConflictException(duplicateMessage)
    }

    const acceptedCount = shift._count.confirmations
    if (acceptedCount >= shift.requiredCount) {
      throw new BadRequestException('Plantão já está com vagas preenchidas')
    }

    const existingConflict = await this.prisma.shiftConfirmation.findFirst({
      where: {
        userId,
        status: 'ACCEPTED',
        NOT: { shiftId },
        shift: {
          schedule: {
            organizationId,
            status: { in: [...ACTIVE_SCHEDULE_STATUSES] },
          },
          date: shift.date,
          AND: [{ startTime: { lt: shift.endTime } }, { endTime: { gt: shift.startTime } }],
        },
      },
    })

    if (existingConflict) {
      throw new ConflictException('Este profissional já possui um plantão confirmado neste horário')
    }

    if (existing) {
      const updated = await this.prisma.shiftConfirmation.update({
        where: { id: existing.id },
        data: {
          status: 'ACCEPTED',
          confirmedAt: new Date(),
          cancelledAt: null,
        },
        include: {
          shift: {
            include: {
              location: true,
              schedule: true,
            },
          },
        },
      })

      await this.ensureFinancialRecord(updated.id, userId, shift.valuePerShift)
      this.emitConfirmedEvent(shift, userId, updated.id)
      return updated
    }

    const confirmation = await this.prisma.shiftConfirmation.create({
      data: {
        shiftId,
        userId,
        status: 'ACCEPTED',
        confirmedAt: new Date(),
      },
      include: {
        shift: {
          include: {
            location: true,
            schedule: true,
          },
        },
      },
    })

    await this.ensureFinancialRecord(confirmation.id, userId, shift.valuePerShift)
    this.emitConfirmedEvent(shift, userId, confirmation.id)

    return confirmation
  }

  private async cancelConfirmationRecord(
    confirmationId: string,
    confirmation: {
      status: ConfirmationStatus
      shift: {
        schedule: { status: string }
      }
    },
  ) {
    if (confirmation.status === 'CANCELLED') {
      throw new BadRequestException('Confirmação já está cancelada')
    }

    if (
      confirmation.shift.schedule.status === 'CLOSED' ||
      confirmation.shift.schedule.status === 'ARCHIVED'
    ) {
      throw new ForbiddenException('Não é possível cancelar confirmações de escalas fechadas')
    }

    const updated = await this.prisma.shiftConfirmation.update({
      where: { id: confirmationId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
      },
      include: {
        shift: {
          include: {
            location: true,
            schedule: true,
          },
        },
      },
    })

    await this.prisma.financialRecord.updateMany({
      where: { confirmationId, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    })

    return updated
  }

  private async ensureFinancialRecord(confirmationId: string, userId: string, amount: Decimal) {
    const existing = await this.prisma.financialRecord.findUnique({
      where: { confirmationId },
    })

    if (!existing) {
      await this.prisma.financialRecord.create({
        data: {
          userId,
          confirmationId,
          amount,
          status: 'PENDING',
        },
      })
      return
    }

    await this.prisma.financialRecord.update({
      where: { confirmationId },
      data: {
        amount,
        status: existing.status === 'CANCELLED' ? 'PENDING' : existing.status,
      },
    })
  }

  private emitConfirmedEvent(
    shift: { id: string; schedule: { organizationId: string } },
    userId: string,
    confirmationId: string,
  ) {
    this.eventEmitter.emit('shift.confirmed', {
      shiftId: shift.id,
      organizationId: shift.schedule.organizationId,
      userId,
      confirmationId,
    })
  }
}
