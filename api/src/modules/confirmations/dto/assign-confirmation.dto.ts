import { ApiProperty } from '@nestjs/swagger'
import { IsString } from 'class-validator'

export class AssignConfirmationDto {
  @ApiProperty({ example: 'clx1abc123def456' })
  @IsString()
  shiftId: string

  @ApiProperty({ example: 'clx1abc123def457' })
  @IsString()
  userId: string
}
