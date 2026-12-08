// Default native boundaries; individual suites can replace these mocks as needed.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native/Libraries/Settings/Settings", () => ({
  __esModule: true,
  default: {
    get: jest.fn((key) => key === "AppleLanguages" ? ["en-US"] : undefined),
  },
}));
