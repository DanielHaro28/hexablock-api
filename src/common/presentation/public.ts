import { applyDecorators, SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const READS_OPTIONAL_USER_KEY = 'readsOptionalUser';

/**
 * Marks a route (or a whole controller) as open to callers without a token. The JWT guard denies every other
 * route by default, so a new route is protected unless someone decides otherwise (SEC-API-02): only register,
 * login and health are public.
 */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * A public route that also reads the caller when a valid token comes, like the ranking with the own position
 * (RN-COM-106). A missing or invalid token is not an error here: the caller is anonymous, because the contract does
 * not declare a 401 for such a route. Read the caller with `@OptionalCurrentUser()`.
 */
export const PublicWithOptionalUser = (): MethodDecorator & ClassDecorator =>
  applyDecorators(SetMetadata(IS_PUBLIC_KEY, true), SetMetadata(READS_OPTIONAL_USER_KEY, true));
