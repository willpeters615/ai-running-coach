module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/src/__tests__/**/*.test.ts'],
  setupFiles: ['<rootDir>/src/test/setup.ts'],
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
    '^@ai-running-coach/training-logic$': '<rootDir>/../../packages/training-logic/src/index.ts',
    '^@ai-running-coach/shared-types$': '<rootDir>/../../packages/shared-types/src/index.ts',
  },
};
