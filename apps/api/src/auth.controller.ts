import { Body, Controller, ForbiddenException, HttpCode, Post, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import * as bcrypt from 'bcrypt';
import { createHash, timingSafeEqual } from 'crypto';
import { Response } from 'express';
import { PrismaService } from './prisma.service';
import { Public } from './public.decorator';
import { sessionCookie } from './session';

class LoginDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(8) password!: string;
}

class SetupDto {
  @IsString() code!: string;
  @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @IsEmail() email!: string;
  // bcrypt ignores everything after 72 bytes.
  @IsString() @MinLength(12) @MaxLength(72) password!: string;
}

const sameText = (a: string, b: string) => {
  const digest = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
};

@Controller('auth')
export class AuthController {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(204)
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) res: Response) {
    const user = await this.prisma.user.findUnique({ where: { email: body.email } });
    if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    await this.startSession(user.id, res);
  }

  /** Creates the only account, for hosting without a terminal. Needs SETUP_CODE and works once. */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('setup')
  @HttpCode(204)
  async setup(@Body() body: SetupDto, @Res({ passthrough: true }) res: Response) {
    const code = process.env.SETUP_CODE;
    if (!code || !sameText(body.code, code) || (await this.prisma.user.count())) throw new ForbiddenException();
    const passwordHash = await bcrypt.hash(body.password, 12);
    const user = await this.prisma.user.create({ data: { email: body.email, name: body.name, passwordHash } });
    await this.startSession(user.id, res);
  }

  private async startSession(userId: string, res: Response) {
    const token = await this.jwt.signAsync({ sub: userId });
    const { exp } = this.jwt.decode<{ exp: number }>(token);
    res.cookie(sessionCookie.name, token, { ...sessionCookie.options, expires: new Date(exp * 1000) });
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(sessionCookie.name, sessionCookie.options);
  }
}
