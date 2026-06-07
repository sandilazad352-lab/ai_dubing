import { Module } from "@nestjs/common";
import { SubtitlesService } from "./subtitles.service";
import { SubtitlesController } from "./subtitles.controller";
import { ProcessingModule } from "../processing/processing.module";

@Module({
  imports: [ProcessingModule],
  controllers: [SubtitlesController],
  providers: [SubtitlesService],
  exports: [SubtitlesService],
})
export class SubtitlesModule {}
