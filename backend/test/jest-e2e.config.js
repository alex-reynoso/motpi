module.exports = {
  ...require('../jest.base'),
  rootDir: '.',
  testRegex: '.e2e-spec.ts$',
  testTimeout: 60_000,
  // Todas las suites recrean la misma base: no pueden correr en paralelo.
  maxWorkers: 1,
};
