import config from 'config';
import { parse } from 'node:path';
import pino from 'pino';
import { pinoHttp } from 'pino-http';

import type { Request, RequestHandler, Response } from 'express';
import type { Logger, TransportSingleOptions } from 'pino';
import type { LocalContext } from '#types';

declare module 'pino' {
  interface LogFnFields {
    module?: never; // Disallow overwriting the module field
  }
}

const USER_AGENTS = ['kube-probe'];

const prettyTransport: TransportSingleOptions = {
  target: 'pino-pretty',
  options: { colorize: true, ignore: 'pid,hostname' }
};

const baseLogger: Logger = pino({
  formatters: { level: (label) => ({ level: label }) },
  // Tests mock config freely, so they can't be trusted to return a valid level
  level: process.env.NODE_ENV === 'test' ? 'silent' : config.get('server.logLevel'),
  redact: ['*.authorization', 'req.headers.authorization', 'password', 'token'],
  // Production logs stay as JSON, and tests skip the worker thread a transport starts
  transport: ['production', 'test'].includes(process.env.NODE_ENV ?? '') ? undefined : prettyTransport
});

// Matches the old winston setup (handleExceptions, exitOnError: false): log uncaught exceptions and keep running
if (process.env.NODE_ENV !== 'test') {
  process.on('uncaughtException', (err) => baseLogger.error(err, 'Uncaught exception'));
}

/**
 * Returns the base Pino logger, or a child logger tagged with the module name.
 * @param filename - Optional module filename path to annotate logs with.
 * @returns A Pino logger.
 */
export function getLogger(filename?: string): Logger {
  return filename ? baseLogger.child({ module: parse(filename).name }) : baseLogger;
}

/**
 * HTTP request logging middleware.
 */
export const httpLogger: RequestHandler = pinoHttp({
  logger: getLogger('http'),
  customLogLevel: (req, res, err) => {
    if (USER_AGENTS.some((el) => req.headers['user-agent']?.includes(el))) return 'debug';
    if (res.statusCode >= 500 || err) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  serializers: {
    req: (req: Request) => ({
      method: req.method,
      params: Object.keys(req.params ?? {}).length ? req.params : undefined,
      query: Object.keys(req.query ?? {}).length ? req.query : undefined,
      url: req.url,
      userAgent: req.headers['user-agent']
    }),
    res: (res: Response) => ({ statusCode: res.statusCode }),
    err: (err: Error) => ({
      type: err.constructor.name,
      message: err.message,
      stack: config.get('server.logLevel') === 'trace' ? err.stack : undefined
    })
  },
  // originalUrl, as routers have trimmed req.url to their mount point by the time the response finishes
  customErrorMessage: (req, res, err) =>
    `${req.method} ${(req as Request).originalUrl} ${res.statusCode} - ${err.message}`,
  customProps: (req, res) => {
    const claims = (res as Response<unknown, Partial<LocalContext>>).locals?.currentContext?.tokenPayload;
    return {
      claims: claims?.azp || claims?.sub ? { azp: claims.azp, sub: claims.sub } : undefined,
      httpVersion: req.httpVersion,
      ip: (req as Request).ip
    };
  },
  customSuccessMessage: (req, res, responseTime) =>
    `${req.method} ${(req as Request).originalUrl} ${res.statusCode} ${responseTime}ms`
});

export default getLogger;
