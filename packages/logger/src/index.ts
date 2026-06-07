import pino, { Logger, LoggerOptions } from "pino";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface CreateLoggerOptions {
  service: string;
  level?: LogLevel;
  pretty?: boolean;
  base?: Record<string, unknown>;
}

export function createLogger(opts: CreateLoggerOptions): Logger {
  const isDev = process.env.NODE_ENV !== "production";
  const options: LoggerOptions = {
    name: opts.service,
    level: opts.level ?? (isDev ? "debug" : "info"),
    base: {
      service: opts.service,
      env: process.env.NODE_ENV ?? "development",
      ...(opts.base ?? {}),
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level: (label) => ({ level: label }),
    },
  };

  if (isDev || opts.pretty) {
    return pino({
      ...options,
      transport: {
        target: "pino-pretty",
        options: { colorize: true, translateTime: "SYS:HH:MM:ss.l" },
      },
    });
  }

  return pino(options);
}
