/** @type {import('@jest/types').Config.InitialOptions} */
module.exports = {
  setupFilesAfterEnv: ['./jest-setup.js'],
  testMatch: ['**/*.test?(s).[jt]s']
};
