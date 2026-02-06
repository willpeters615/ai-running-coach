module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/src/__tests__/**/*.test.ts'],
  modulePathIgnorePatterns: ['<rootDir>/.expo/', '<rootDir>/dist/'],
  setupFiles: ['<rootDir>/jest.setup.ts'],
};
