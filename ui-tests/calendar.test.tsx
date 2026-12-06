import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { GameDatePicker } from "../src/components/GameDatePicker.ios";
const mockDatePicker = jest.fn();
jest.mock("@expo/ui/swift-ui", () => {
  const { View, Pressable, Text } = require("react-native");
  return {
    Host: ({ children }: any) => <View>{children}</View>,
    DatePicker: (props: any) => {
      mockDatePicker(props);
      return <Pressable onPress={() => props.onDateChange(new Date(2099, 11, 5, 12))}><Text>Native calendar</Text></Pressable>;
    },
  };
});
jest.mock("@expo/ui/swift-ui/modifiers", () => ({ datePickerStyle: (style: string) => ({ style }) }));
test("game date uses the graphical native calendar and preserves the local date", async () => {
  const onChange = jest.fn();
  await render(<GameDatePicker value="2099-12-01" onChange={onChange} />);
  expect(mockDatePicker).toHaveBeenCalledWith(expect.objectContaining({
    displayedComponents: ["date"], modifiers: [{ style: "graphical" }],
  }));
  await fireEvent.press(screen.getByText("Native calendar"));
  expect(onChange).toHaveBeenCalledWith("2099-12-05");
});
