import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Queue, Worker, QueueEvents, type JobsOptions } from "bullmq";
import IORedis from "ioredis";
import { JOB_QUEUE, CHUNK_QUEUE, TRANSLATION_QUEUE, ASR_QUEUE } from "@avd/shared-types";

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly connection: IORedis;
  private readonly queues = new Map<string, Queue>();
  private readonly events = new Map<string, QueueEvents>();

  constructor(private readonly config: ConfigService) {
    const redisUrl = this.config.get<string>("REDIS_URL", "redis://localhost:6379");
    this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
  }

  getQueue(name: string): Queue {
    let q = this.queues.get(name);
    if (!q) {
      q = new Queue(name, { connection: this.connection });
      this.queues.set(name, q);
    }
    return q;
  }

  getEvents(name: string): QueueEvents {
    let ev = this.events.get(name);
    if (!ev) {
      ev = new QueueEvents(name, { connection: this.connection.duplicate() });
      this.events.set(name, ev);
    }
    return ev;
  }

  createWorker<T>(name: string, processor: (data: T) => Promise<unknown>, concurrency = 4): Worker {
    return new Worker<T>(name, async (job) => processor(job.data) as never, {
      connection: this.connection,
      concurrency,
    });
  }

  async enqueue<T>(name: string, data: T, opts?: JobsOptions) {
    return this.getQueue(name).add(name, data, opts);
  }

  get jobQueue() {
    return this.getQueue(JOB_QUEUE);
  }
  get chunkQueue() {
    return this.getQueue(CHUNK_QUEUE);
  }
  get translationQueue() {
    return this.getQueue(TRANSLATION_QUEUE);
  }
  get asrQueue() {
    return this.getQueue(ASR_QUEUE);
  }

  async onModuleDestroy() {
    await Promise.all([
      ...Array.from(this.queues.values()).map((q) => q.close()),
      ...Array.from(this.events.values()).map((e) => e.close())),
    ]);
    await this.connection.quit().catch(() => undefined);
  }
}
