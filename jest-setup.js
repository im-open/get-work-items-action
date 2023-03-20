global.beforeEach(() => {
  jest.spyOn(console, 'trace').mockImplementation(() => jest.fn());
  jest.spyOn(console, 'debug').mockImplementation(() => jest.fn());
  jest.spyOn(console, 'info').mockImplementation(() => jest.fn());
  jest.spyOn(console, 'warn').mockImplementation(() => jest.fn());
});

global.afterEach(() => {
  // Don't reset globals like this.  Async tests will bleed over to other tests.
  // jest.resetAllMocks();
  // jest.restoreAllMocks();
});
