module.exports = {
  preset: "jest-expo",
  testMatch: ["<rootDir>/ui-tests/**/*.test.tsx"],
  clearMocks: true,
  setupFilesAfterEnv: ["<rootDir>/jest.setup.cjs"],
};
