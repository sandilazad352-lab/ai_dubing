import { Controller, Get, Param, Query } from "@nestjs/common";
import { VoicesService } from "./voices.service";
import { TtsProviderEnum } from "@avd/shared-types";

@Controller()
export class VoicesController {
  constructor(private readonly voices: VoicesService) {}

  @Get("languages")
  listLanguages() {
    return this.voices.listLanguages();
  }

  @Get("voices")
  list(@Query("language") language?: string, @Query("provider") provider?: TtsProviderEnum) {
    return this.voices.list(language, provider);
  }

  @Get("voices/:id")
  get(@Param("id") id: string) {
    return this.voices.getById(id);
  }
}
