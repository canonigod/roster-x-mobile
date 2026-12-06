import React from "react";
import { Platform, useWindowDimensions } from "react-native";
import { render, screen, fireEvent, within } from "@testing-library/react-native";
import { AuthScreen } from "../src/screens/AuthScreen";

jest.mock("../src/lib/auth", () => ({ useAuth: () => ({ error: "" }) }));
jest.mock("../src/lib/googleSignIn", () => ({ signInWithGoogle: jest.fn() }));
jest.mock("../src/lib/supabase", () => ({ supabase: { auth: {} } }));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: jest.fn(() => ({ width: 951, height: 669, scale: 3, fontScale: 1 })),
}));
jest.mock("@expo/ui/swift-ui", () => {
  const { View } = require("react-native");
  const Slot = ({ children }: any) => <View>{children}</View>;
  const ArrangementView = Object.assign(({ children }: any) => <View testID="native-fold-arrangement">{children}</View>, {
    Primary: Slot, Secondary: Slot,
  });
  return { ArrangementView, Host: Slot, RNHostView: Slot };
});
jest.mock("@expo/ui/swift-ui/modifiers", () => ({ arrangementViewStyle: jest.fn(), frame: jest.fn() }));
const originalVersion = Platform.Version;
afterEach(() => Object.defineProperty(Platform, "Version", { configurable: true, value: originalVersion }));

test("open display puts the welcome and sign-in into separate scrolling panes", async () => {
  Object.defineProperty(Platform, "Version", { configurable: true, value: "27.1" });
  await render(<AuthScreen />);
  expect(screen.getByTestId("native-fold-arrangement")).toBeTruthy();
  expect(within(screen.getByTestId("two-pane-primary")).getByText(/FAIR TEAMS/)).toBeTruthy();
  expect(within(screen.getByTestId("two-pane-secondary")).getByLabelText("Email address")).toBeTruthy();
  expect(within(screen.getByTestId("two-pane-primary")).queryByLabelText("Email address")).toBeNull();
});

test("folding switches to one column and preserves the form through reopening", async () => {
  Object.defineProperty(Platform, "Version", { configurable: true, value: "27.1" });
  const view = await render(<AuthScreen />);
  await fireEvent.changeText(screen.getByLabelText("Email address"), "alex@example.test");
  await fireEvent.changeText(screen.getByLabelText("Password"), "draft-password");
  for (const width of [390, 626, 951, 390]) {
    jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 669, scale: 3, fontScale: 1.5 });
    await view.rerender(<AuthScreen />);
    expect(!!screen.queryByTestId("native-fold-arrangement")).toBe(width >= 600);
    expect(screen.getByLabelText("Email address").props.value).toBe("alex@example.test");
    expect(screen.getByLabelText("Password").props.value).toBe("draft-password");
  }
});
