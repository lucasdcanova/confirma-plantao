import {
  IsString,
  IsOptional,
  IsEnum,
  Matches,
  IsInt,
  Min,
  Max,
  MaxLength,
} from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ScheduleCoverageMode } from '@prisma/client'

export class CoverageBlockDto {
  @ApiPropertyOptional({ description: 'ID existente ao atualizar um bloco. Omitir cria um novo.' })
  @IsOptional()
  @IsString()
  id?: string

  @ApiPropertyOptional({ example: 'UTI Adulto - Diurno' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string

  @ApiPropertyOptional({ example: 'Clínica Médica' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  specialty?: string

  @ApiPropertyOptional({ enum: ScheduleCoverageMode, default: ScheduleCoverageMode.FULL_DAY })
  @IsOptional()
  @IsEnum(ScheduleCoverageMode)
  coverageMode?: ScheduleCoverageMode

  @ApiPropertyOptional({ example: '07:00' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'coverageStartTime inválido (HH:mm)' })
  coverageStartTime?: string

  @ApiPropertyOptional({ example: '19:00' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'coverageEndTime inválido (HH:mm)' })
  coverageEndTime?: string

  @ApiProperty({ example: 12, minimum: 1, maximum: 24 })
  @IsInt()
  @Min(1)
  @Max(24)
  shiftDurationHours: number

  @ApiProperty({ example: 2, minimum: 1, maximum: 100 })
  @IsInt()
  @Min(1)
  @Max(100)
  professionalsPerShift: number

  @ApiProperty({ example: 145000, description: 'Valor por plantão em centavos' })
  @IsInt()
  @Min(1)
  shiftValue: number

  @ApiPropertyOptional({ example: 0, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number
}
