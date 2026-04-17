import {
  IsString,
  IsOptional,
  IsDateString,
  MinLength,
  MaxLength,
  IsBoolean,
  IsNumber,
  IsInt,
  Min,
  IsArray,
  ArrayMinSize,
  ValidateNested,
} from 'class-validator'
import { Type } from 'class-transformer'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { CoverageBlockDto } from './coverage-block.dto'

export class CreateScheduleDto {
  @ApiProperty({ example: 'clx1abc123def456' })
  @IsString()
  locationId: string

  @ApiProperty({ example: 'Escala Março 2025 - UTI' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string

  @ApiPropertyOptional({ example: 'Escala mensal de plantões da UTI Adulto' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string

  @ApiProperty({ example: '2025-03-01' })
  @IsDateString()
  startDate: string

  @ApiPropertyOptional({ example: '2025-03-31', description: 'Opcional para escala aberta' })
  @IsOptional()
  @IsDateString()
  endDate?: string

  @ApiProperty({
    type: [CoverageBlockDto],
    description: 'Lista de coberturas/composições de plantão da escala (mínimo 1).',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CoverageBlockDto)
  coverageBlocks: CoverageBlockDto[]

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  requireSwapApproval?: boolean

  @ApiPropertyOptional({ example: -23.561414 })
  @IsOptional()
  @IsNumber()
  geofenceLat?: number

  @ApiPropertyOptional({ example: -46.655881 })
  @IsOptional()
  @IsNumber()
  geofenceLng?: number

  @ApiPropertyOptional({ example: 180, minimum: 30 })
  @IsOptional()
  @IsInt()
  @Min(30)
  geofenceRadiusMeters?: number

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  geofenceAutoCheckInEnabled?: boolean

  @ApiPropertyOptional({ example: 'UTI Adulto · Bloco A' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  geofenceLabel?: string
}
