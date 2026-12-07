import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import { AuthScreen } from "../src/screens/AuthScreen";
import { signInWithApple } from "../src/lib/appleSignIn";
import * as Apple from "expo-apple-authentication";
jest.mock("../src/lib/auth", () => ({ useAuth: () => ({ error: "" }) }));
jest.mock("../src/lib/googleSignIn", () => ({ signInWithGoogle: jest.fn() }));
jest.mock("../src/lib/appleSignIn", () => ({ signInWithApple: jest.fn() }));
jest.mock("../src/lib/supabase", () => ({ supabase: { auth: { signInWithPassword: jest.fn() } } }));
jest.mock("expo-apple-authentication", () => ({
  isAvailableAsync: jest.fn(), AppleAuthenticationButtonType: { CONTINUE: 2 }, AppleAuthenticationButtonStyle: { WHITE: 0 },
  AppleAuthenticationButton: (props: any) => {
    const { Pressable, Text } = require("react-native");
    return <Pressable accessibilityRole="button" accessibilityLabel="Continue with Apple" onPress={props.onPress} style={props.style}><Text>Continue with Apple</Text></Pressable>;
  },
}));
beforeEach(() => { (Apple.isAvailableAsync as jest.Mock).mockResolvedValue(true); });
test("native Apple button appears for login and signup and skips the email/name form", async () => {
  (signInWithApple as jest.Mock).mockResolvedValue(true);
  await render(<AuthScreen />);
  expect(await screen.findByRole("button", { name: "Continue with Apple" })).toHaveStyle({ height: 50, width: "100%" });
  await fireEvent.press(screen.getByRole("button", { name: "Create an account" }));
  await fireEvent.press(screen.getByRole("button", { name: "Continue with Apple" }));
  expect(signInWithApple).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("alert")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Back to sign in" }));
  await fireEvent.press(screen.getByRole("button", { name: "Forgot your password?" }));
  expect(screen.queryByRole("button", { name: "Continue with Apple" })).toBeNull();
});
test("pending Apple login blocks duplicate submission and Google; cancellation is quiet", async () => {
  let finish!: (value: boolean) => void;
  (signInWithApple as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render(<AuthScreen />);
  const apple = await screen.findByRole("button", { name: "Continue with Apple" });
  await fireEvent.press(apple);
  await fireEvent.press(apple);
  expect(signInWithApple).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Continue with Google" })).toBeDisabled();
  await act(async () => { finish(false); });
  expect(screen.queryByRole("alert")).toBeNull();
});
test("unavailable devices do not show Apple button", async () => {
  (Apple.isAvailableAsync as jest.Mock).mockResolvedValue(false);
  await render(<AuthScreen />);
  expect(screen.queryByRole("button", { name: "Continue with Apple" })).toBeNull();
});
