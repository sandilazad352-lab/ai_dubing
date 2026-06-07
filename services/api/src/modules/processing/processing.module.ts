import { Module } from "@nestjs/common";
import { ProcessingService } from "./processing.service";
import { SubtitlesService } from "../subtitles/subtitles.service";
import { TranslationService } from "../translation/translation.service";
import { DubbingService } from "../dubbing/dubbing.service";
import { SpeakerDetectionService } from "../speaker-detection/speaker-detection.service";

@Module({
  providers: [ProcessingService, SubtitlesService, TranslationService, DubbingService, SpeakerDetectionService],
  exports: [ProcessingService, SubtitlesService, TranslationService, DubbingService, SpeakerDetectionService],
})
export class ProcessingModule {}
