import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/** Text that may be left out or cleared. An empty value is stored as null. */
export const OptionalText = (maxLength = 200) => applyDecorators(
  Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value)),
  IsOptional(), IsString(), MaxLength(maxLength),
);
