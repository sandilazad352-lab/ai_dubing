import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { AnalyticsService } from "./analytics.service";

@Controller("analytics")
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get("overview")
  overview() {
    return this.analytics.overview();
  }

  @Get("usage")
  usage(@Query("days") days?: string) {
    return this.analytics.usage(days ? Math.min(Number(days), 365) : 30);
  }

  @Get("revenue")
  revenue(@Query("days") days?: string) {
    return this.analytics.revenue(days ? Math.min(Number(days), 365) : 30);
  }
}
