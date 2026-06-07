import { Module } from "@nestjs/common";
import { VideosController } from "./videos.controller";
import { VideosService } from "./videos.service";
import { VideoSourcesService } from "./video-sources.service";
import { ProcessingModule } from "../processing/processing.module";

@Module({
  imports: [ProcessingModule],
  controllers: [VideosController],
  providers: [VideosService, VideoSourcesService],
  exports: [VideosService],
})
export class VideosModule {}
