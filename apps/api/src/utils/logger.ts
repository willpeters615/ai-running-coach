type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogContext {
  [key: string]: unknown;
}

const LOG_COLORS = {
  debug: '\x1b[36m', // cyan
  info: '\x1b[32m',  // green
  warn: '\x1b[33m',  // yellow
  error: '\x1b[31m', // red
  reset: '\x1b[0m',
};

class Logger {
  private context: string;

  constructor(context: string) {
    this.context = context;
  }

  private format(level: LogLevel, message: string, data?: LogContext): string {
    const timestamp = new Date().toISOString();
    const color = LOG_COLORS[level];
    const reset = LOG_COLORS.reset;

    let output = `${color}[${timestamp}] [${level.toUpperCase()}] [${this.context}]${reset} ${message}`;

    if (data && Object.keys(data).length > 0) {
      output += `\n${JSON.stringify(data, null, 2)}`;
    }

    return output;
  }

  debug(message: string, data?: LogContext) {
    if (process.env.NODE_ENV === 'development' || process.env.DEBUG) {
      console.log(this.format('debug', message, data));
    }
  }

  info(message: string, data?: LogContext) {
    console.log(this.format('info', message, data));
  }

  warn(message: string, data?: LogContext) {
    console.warn(this.format('warn', message, data));
  }

  error(message: string, error?: Error | unknown, data?: LogContext) {
    const errorData: LogContext = { ...data };

    if (error instanceof Error) {
      errorData.errorName = error.name;
      errorData.errorMessage = error.message;
      errorData.stack = error.stack?.split('\n').slice(0, 5).join('\n');
    } else if (error) {
      errorData.error = error;
    }

    console.error(this.format('error', message, errorData));
  }

  // Specialized logging for AI operations
  aiRequest(operation: string, data?: LogContext) {
    this.info(`AI Request: ${operation}`, data);
  }

  aiResponse(operation: string, data?: LogContext) {
    this.info(`AI Response: ${operation}`, data);
  }

  // Specialized logging for database operations
  dbQuery(operation: string, table: string, data?: LogContext) {
    this.debug(`DB ${operation}: ${table}`, data);
  }

  dbError(operation: string, table: string, error: unknown, data?: LogContext) {
    this.error(`DB ${operation} failed: ${table}`, error, data);
  }

  // Timing helper
  startTimer(label: string): () => void {
    const start = Date.now();
    this.debug(`Timer started: ${label}`);
    return () => {
      const duration = Date.now() - start;
      this.info(`Timer ended: ${label}`, { durationMs: duration });
    };
  }
}

export function createLogger(context: string): Logger {
  return new Logger(context);
}

// Pre-configured loggers for common modules
export const loggers = {
  planGenerator: createLogger('PlanGenerator'),
  ai: createLogger('AI'),
  auth: createLogger('Auth'),
  api: createLogger('API'),
};
