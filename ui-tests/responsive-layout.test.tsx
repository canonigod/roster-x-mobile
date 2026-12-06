import React, { useState } from "react";
import { TextInput, useWindowDimensions } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AdaptiveGrid, Page } from "../src/components/ui";
import { AuthScreen } from "../src/screens/AuthScreen";

jest.mock("../src/lib/auth", () => ({ useAuth: () => ({ error: "" }) }));
jest.mock("../src/lib/googleSignIn", () => ({ signInWithGoogle: jest.fn() }));
jest.mock("../src/lib/supabase", () => ({ supabase: { auth: {} } }));

jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: jest.fn(() => ({ width: 390, height: 844, scale: 3, fontScale: 1 })),
}));
function Draft() {
  const [name, setName] = useState("");
  return <TextInput accessibilityLabel="Draft name" value={name} onChangeText={setName} />;
}
function Content() {
  return <Page><AdaptiveGrid><Draft key="draft" /><Draft key="second" /></AdaptiveGrid></Page>;
}
async function layout(width: number) {
  await fireEvent(screen.getByTestId("adaptive-grid"), "layout", {
    nativeEvent: { layout: { width, height: 400, x: 0, y: 0 } },
  });
}
test("fold, unfold and rotation reflow columns without losing edited state", async () => {
  await render(<Content />);
  await layout(300);
  expect(screen.getAllByTestId("adaptive-grid-item")[0]).toHaveStyle({ width: "100%" });
  await fireEvent.changeText(screen.getAllByLabelText("Draft name")[0], "Saturday players");
  await layout(900);
  expect(screen.getAllByTestId("adaptive-grid-item")[0]).toHaveStyle({ width: 440 });
  expect(screen.getAllByLabelText("Draft name")[0].props.value).toBe("Saturday players");
  await layout(300);
  expect(screen.getAllByTestId("adaptive-grid-item")[0]).toHaveStyle({ width: "100%" });
  expect(screen.getAllByLabelText("Draft name")[0].props.value).toBe("Saturday players");
});
test("larger fonts keep cards in one column and page content stays bounded", async () => {
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 2 });
  await render(<Content />);
  await layout(900);
  expect(screen.getAllByTestId("adaptive-grid-item")[0]).toHaveStyle({ width: "100%" });
  expect(screen.getByTestId("page-scroll").props.contentContainerStyle).toEqual(expect.arrayContaining([
    expect.objectContaining({ maxWidth: 1000, width: "100%", alignSelf: "center" }),
  ]));
});

test("sign-up fields retain their values during fold and landscape resizing", async () => {
  const view = await render(<AuthScreen />);
  await fireEvent.press(screen.getByRole("button", { name: "Create an account" }));
  await fireEvent.changeText(screen.getByLabelText("Name"), "Alex");
  await fireEvent.changeText(screen.getByLabelText("Email address"), "alex@example.test");
  await fireEvent.changeText(screen.getByLabelText("Password"), "draft-password");
  for (const [width, height] of [[320, 800], [900, 600], [844, 390], [320, 800]]) {
    jest.mocked(useWindowDimensions).mockReturnValue({ width, height, scale: 3, fontScale: 1.5 });
    await view.rerender(<AuthScreen />);
    expect(screen.getByLabelText("Name").props.value).toBe("Alex");
    expect(screen.getByLabelText("Email address").props.value).toBe("alex@example.test");
    expect(screen.getByLabelText("Password").props.value).toBe("draft-password");
    expect(screen.getByRole("button", { name: "Create account" })).toBeTruthy();
  }
});
