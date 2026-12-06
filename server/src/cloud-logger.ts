import { ConsoleLogger, type LogLevel } from '@nestjs/common';

const SEVERITY: Record<LogLevel, string> = {
  verbose: 'DEBUG',
  debug: 'DEBUG',
  log: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
  fatal: 'CRITICAL',
};

/** JSON logs with the `severity` field Cloud Logging uses for log levels and Error Reporting. */
export class CloudLogger extends ConsoleLogger {
  protected override getJsonLogObject(
    ...args: Parameters<ConsoleLogger['getJsonLogObject']>
  ) {
    const record = super.getJsonLogObject(...args);
    return { severity: SEVERITY[record.level], ...record };
  }
}
