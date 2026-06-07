import { Module } from "@nestjs/common";
import { SpeakerDetectionService } from "./speaker-detection.service";

@Module({
  providers: [SpeakerDetectionService],
  exports: [SpeakerDetectionService],
})
export class SpeakerDetectionModule {}
