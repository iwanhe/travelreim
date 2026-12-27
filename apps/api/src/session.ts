import { CookieOptions, Request } from 'express';

const NAME = 'travelreim_session';

// HttpOnly keeps the token away from page scripts; SameSite=Strict stops other sites from using it.
const options: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV !== 'development',
  path: '/api',
};

export const sessionCookie = { name: NAME, options };

export function readSession(request: Request): string | undefined {
  return request.headers.cookie?.split('; ').find(part => part.startsWith(`${NAME}=`))?.slice(NAME.length + 1);
}
