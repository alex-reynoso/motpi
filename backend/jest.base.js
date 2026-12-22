/**
 * Varias dependencias (@nestjs/* v12, entre otras) se publican solo como ESM y
 * Jest no puede cargarlas con require() antes de Node 24.9. Se transpilan a
 * CommonJS únicamente para las pruebas.
 */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  testEnvironment: 'node',
  transform: {
    '^.+\\.(t|j)s$': [
      'ts-jest',
      {
        diagnostics: { exclude: ['**/node_modules/**'] },
        tsconfig: {
          allowJs: true,
          module: 'commonjs',
          moduleResolution: 'node10',
          resolvePackageJsonExports: false,
          target: 'ES2023',
          esModuleInterop: true,
          isolatedModules: true,
          emitDecoratorMetadata: true,
          experimentalDecorators: true,
          strictNullChecks: true,
          skipLibCheck: true,
        },
      },
    ],
  },
  moduleNameMapper: {
    // Los import() exigen la extensión .js; las fuentes son .ts.
    '^\\.\\./src/(.*)\\.js$': `${__dirname}/src/$1`,
    'typeorm-compat(\\.js)?$': `${__dirname}/test/typeorm-compat.stub.js`,
  },
  transformIgnorePatterns: ['/node_modules/(?!(@nestjs|typeorm|uuid)/)'],
};
