import { Body, Controller, Get, Headers, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../../common/decorators/current-user.decorator";
import { BillingService } from "./billing.service";
import { CheckoutRequest } from "@avd/shared-types";

@Controller("billing")
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get("plans")
  plans() {
    return this.billing.listPlans();
  }

  @Get("subscription")
  @UseGuards(JwtAuthGuard)
  subscription(@CurrentUser() user: AuthenticatedUser) {
    return this.billing.getUserSubscription(user.id);
  }

  @Post("checkout")
  @UseGuards(JwtAuthGuard)
  checkout(@CurrentUser() user: AuthenticatedUser, @Body() body: CheckoutRequest) {
    return this.billing.createCheckout(user.id, body);
  }

  @Post("portal")
  @UseGuards(JwtAuthGuard)
  portal(@CurrentUser() user: AuthenticatedUser, @Body() body: { returnUrl: string }) {
    return this.billing.createPortalSession(user.id, body.returnUrl);
  }

  @Post("webhook")
  @HttpCode(200)
  async webhook(@Req() req: Request, @Headers("stripe-signature") signature: string) {
    const raw = (req as Request & { rawBody?: Buffer }).rawBody ?? Buffer.from(JSON.stringify(req.body));
    return this.billing.handleWebhook(raw, signature ?? "");
  }
}
