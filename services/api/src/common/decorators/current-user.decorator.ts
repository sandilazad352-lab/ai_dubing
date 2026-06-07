import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { SubscriptionTier } from "@avd/shared-types";

export interface AuthenticatedUser {
  id: string;
  email: string;
  tier: SubscriptionTier;
  organizationId: string | null;
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
  const req = ctx.switchToHttp().getRequest();
  return req.user as AuthenticatedUser;
});
