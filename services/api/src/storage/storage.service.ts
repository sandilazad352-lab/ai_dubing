import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { randomUUID } from "node:crypto";

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private client: S3Client;
  private bucket: string;
  private publicUrl?: string;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    this.bucket = this.config.get<string>("S3_BUCKET", "avd-media");
    this.publicUrl = this.config.get<string>("S3_PUBLIC_URL");
    this.client = new S3Client({
      region: this.config.get<string>("S3_REGION", "us-east-1"),
      endpoint: this.config.get<string>("S3_ENDPOINT"),
      forcePathStyle: !!this.config.get<string>("S3_ENDPOINT"),
      credentials: {
        accessKeyId: this.config.get<string>("S3_ACCESS_KEY", ""),
        secretAccessKey: this.config.get<string>("S3_SECRET_KEY", ""),
      },
    });
  }

  buildKey(prefix: string, filename: string): string {
    const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    return `${prefix.replace(/^\/+|\/+$/g, "")}/${randomUUID()}-${safe}`;
  }

  async putObject(key: string, body: Buffer | Uint8Array | string, contentType?: string) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
    return { key };
  }

  async getObjectStream(key: string) {
    const out = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return out;
  }

  async headObject(key: string) {
    return this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async deleteObject(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async signedGetUrl(key: string, expiresInSec = 900): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: expiresInSec });
  }

  async presignedPost(prefix: string, contentType: string, maxBytes = 500 * 1024 * 1024) {
    const key = this.buildKey(prefix, "upload");
    const post = await createPresignedPost(this.client, {
      Bucket: this.bucket,
      Key: key,
      Conditions: [
        ["content-length-range", 0, maxBytes],
        ["eq", "$Content-Type", contentType],
      ],
      Fields: { "Content-Type": contentType },
      Expires: 600,
    });
    return { key, url: post.url, fields: post.fields };
  }

  publicUrlFor(key: string): string {
    if (this.publicUrl) return `${this.publicUrl.replace(/\/+$/, "")}/${key}`;
    return `https://${this.bucket}.s3.${this.config.get<string>("S3_REGION", "us-east-1")}.amazonaws.com/${key}`;
  }
}
