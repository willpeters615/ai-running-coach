type LogLevel = 'debug' | 'info' | 'warn' | 'error';

class Logger {
  private context: string;

  constructor(context: string) {
    this.context = context;
  }

  /**
   * Debug-level logs - only emitted when __DEV__ is true.
   * This replaces the vast majority of existing console.log calls.
   */
  debug(message: string, data?: Record<string, unknown>) {
    if (__DEV__) {
      if (data) {
        console.log(`[${this.context}] ${message}`, data);
      } else {
        console.log(`[${this.context}] ${message}`);
      }
    }
  }

  /**
   * Info-level - logged in both dev and production.
   * Use sparingly: app launch, critical state transitions.
   * Never include PII (emails, tokens) in info logs.
   */
  info(message: string, data?: Record<string, unknown>) {
    if (data) {
      console.log(`[${this.context}] ${message}`, data);
    } else {
      console.log(`[${this.context}] ${message}`);
    }
  }

  /**
   * Warnings - always logged.
   */
  warn(message: string, data?: Record<string, unknown>) {
    if (data) {
      console.warn(`[${this.context}] ${message}`, data);
    } else {
      console.warn(`[${this.context}] ${message}`);
    }
  }

  /**
   * Errors - always logged. Never suppress these.
   */
  error(message: string, error?: unknown, data?: Record<string, unknown>) {
    console.error(`[${this.context}] ${message}`, error, data);
  }
}

export function createLogger(context: string): Logger {
  return new Logger(context);
}
