import { Module } from "@nestjs/common";
import { DubbingService } from "./dubbing.service";
import { DubbingController } from "./dubbing.controller";
import { ProcessingModule } from "../processing/processing.module";

@Module({
  imports: [ProcessingModule],
  controllers: [DubbingController],
  providers: [DubbingService],
  exports: [DubbingService],
})
export class DubbingModule {}
