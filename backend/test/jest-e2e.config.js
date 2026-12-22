module.exports = {
  ...require('../jest.base'),
  rootDir: '.',
  testRegex: '.e2e-spec.ts$',
  testTimeout: 60_000,
};
