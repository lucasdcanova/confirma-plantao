export type ScheduleStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED'
export type ConfirmationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED'
export type FinancialStatus = 'PENDING' | 'CONFIRMED' | 'PAID' | 'CANCELLED'
export type ScheduleCoverageMode = 'FULL_DAY' | 'CUSTOM_WINDOW'
export type ShiftSource = 'BASE' | 'EXTRA'

export interface ScheduleCoverageBlock {
  id: string
  scheduleId: string
  label?: string | null
  specialty?: string | null
  coverageMode: ScheduleCoverageMode
  coverageStartTime?: string | null
  coverageEndTime?: string | null
  shiftDurationHours: number
  professionalsPerShift: number
  shiftValue: number
  orderIndex: number
  createdAt?: string
  updatedAt?: string
}

export interface Schedule {
  id: string
  organizationId: string
  locationId: string
  title: string
  description?: string
  startDate: string
  endDate: string
  status: ScheduleStatus
  publishedAt?: string
  createdAt: string
  updatedAt: string
  coverageBlocks?: ScheduleCoverageBlock[]
  shifts?: Shift[]
  location?: {
    id: string
    name: string
  }
}

export interface Shift {
  id: string
  scheduleId: string
  coverageBlockId?: string | null
  locationId: string
  date: string
  startTime: string
  endTime: string
  specialty?: string
  requiredCount: number
  valuePerShift: number
  source?: ShiftSource
  notes?: string
  createdAt: string
  confirmations?: ShiftConfirmation[]
  confirmedCount?: number
  location?: {
    id: string
    name: string
  }
}

export interface ShiftConfirmation {
  id: string
  shiftId: string
  userId: string
  status: ConfirmationStatus
  confirmedAt?: string
  cancelledAt?: string
  notes?: string
  createdAt: string
  user?: {
    id: string
    name: string
    email?: string
    crm?: string
    role?: string
    avatarUrl?: string
    specialty?: string
  }
  shift?: Shift
}

export interface CoverageBlockInput {
  id?: string
  label?: string | null
  specialty?: string | null
  coverageMode?: ScheduleCoverageMode
  coverageStartTime?: string
  coverageEndTime?: string
  shiftDurationHours: number
  professionalsPerShift: number
  shiftValue: number
  orderIndex?: number
}

export interface CreateScheduleDto {
  locationId: string
  title: string
  description?: string
  startDate: string
  endDate?: string
  coverageBlocks: CoverageBlockInput[]
}

export interface CreateShiftDto {
  scheduleId: string
  locationId: string
  date: string
  startTime: string
  endTime: string
  specialty?: string
  requiredCount?: number
  valuePerShift: number
  notes?: string
}
