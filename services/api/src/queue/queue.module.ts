import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { QueueService } from "./queue.service";

@Global()
@Module({
  providers: [
    {
      provide: QueueService,
      useFactory: (config: ConfigService) => new QueueService(config),
      inject: [ConfigService],
    },
  ],
  exports: [QueueService],
})
export class QueueModule {}
