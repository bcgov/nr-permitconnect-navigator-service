import config from 'config';

import getLogger, { httpLogger } from '#src/utils/log';

describe('getLogger', () => {
  it('should return the base logger at the configured level', () => {
    const result = getLogger();

    expect(result.level).toBe(config.get('server.logLevel'));
    expect(result.bindings()).toEqual({});
  });

  it('should return a child logger tagged with the module name', () => {
    const result = getLogger('/path/to/test.ts');

    expect(result.level).toBe(config.get('server.logLevel'));
    expect(result.bindings()).toEqual({ module: 'test' });
  });
});

describe('httpLogger', () => {
  it('should return a middleware function', () => {
    expect(typeof httpLogger).toBe('function');
    expect(httpLogger.length).toBe(3);
  });
});
