import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsString, IsInt, IsOptional, Min, Max } from 'class-validator'

export class AssignRecurringDto {
  @ApiProperty()
  @IsString()
  scheduleId: string

  @ApiProperty()
  @IsString()
  userId: string

  @ApiProperty({ description: '0=Sunday, 1=Monday, ..., 6=Saturday' })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number

  @ApiPropertyOptional({ description: 'Filter by specific shift start time (HH:mm)' })
  @IsOptional()
  @IsString()
  startTime?: string
}
