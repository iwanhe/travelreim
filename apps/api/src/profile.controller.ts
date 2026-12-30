import { Body, Controller, Get, Patch } from '@nestjs/common';
import { IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { OptionalText } from './optional-text.decorator';
import { PrismaService } from './prisma.service';
import { UserId } from './user-id.decorator';

class UpdateProfileDto {
  @ValidateIf((_, value) => value !== undefined) @IsString() @MinLength(1) @MaxLength(200) name?: string;
  @OptionalText() employeeNo?: string | null;
  @OptionalText() position?: string | null;
  @OptionalText() department?: string | null;
  @OptionalText() costCenter?: string | null;
  @OptionalText() approverName?: string | null;
}

const fields = { name: true, employeeNo: true, position: true, department: true, costCenter: true, approverName: true };

@Controller('profile')
export class ProfileController {
  constructor(private prisma: PrismaService) {}

  @Get()
  read(@UserId() id: string) {
    return this.prisma.user.findUniqueOrThrow({ where: { id }, select: fields });
  }

  @Patch()
  update(@UserId() id: string, @Body() dto: UpdateProfileDto) {
    return this.prisma.user.update({ where: { id }, data: { ...dto }, select: fields });
  }
}
