module.exports = {
  rootDir: '.',
  testMatch: ['<rootDir>/test/**/*spec.ts'],
  transform: { '^.+\\.ts$': 'ts-jest' },
  testEnvironment: 'node',
  testTimeout: 30000,
};
