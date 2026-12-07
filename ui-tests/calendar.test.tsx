import React from "react";
import { Keyboard } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { GameDatePicker } from "../src/components/GameDatePicker.ios";
import { GameTimePicker } from "../src/components/GameTimePicker";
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
test("date popup only commits confirmed changes", async () => {
 const onChange=jest.fn();
 const dismiss=jest.spyOn(Keyboard,"dismiss");
 await render(<GameDatePicker value="2099-12-01" onChange={onChange}/>);
 expect(screen.queryByText("Native calendar")).toBeNull();
 await fireEvent.press(screen.getByRole("button",{name:"Date of the game"}));
 expect(dismiss).toHaveBeenCalled();
 expect(mockDatePicker).toHaveBeenCalledWith(expect.objectContaining({displayedComponents:["date"],modifiers:[{style:"graphical"}]}));
 await fireEvent.press(screen.getByText("Native calendar"));
 expect(onChange).not.toHaveBeenCalled();
 await fireEvent.press(screen.getByText("Cancel"));
 expect(onChange).not.toHaveBeenCalled();
 await fireEvent.press(screen.getByRole("button",{name:"Date of the game"}));
 await fireEvent.press(screen.getByText("Done"));
 expect(onChange).toHaveBeenLastCalledWith("2099-12-01");
 await fireEvent.press(screen.getByRole("button",{name:"Date of the game"}));
 await fireEvent.press(screen.getByText("Native calendar"));
 await fireEvent.press(screen.getByText("Done"));
 expect(onChange).toHaveBeenLastCalledWith("2099-12-05");
});
test.each([["12:00 AM","00:00"],["12:00 PM","12:00"],["7:15 PM","19:15"]])("time %s stores %s",async(label,value)=>{
 const onChange=jest.fn();
 await render(<GameTimePicker label="Time of the game" value="19:00" onChange={onChange}/>);
 expect(screen.getByRole("button",{name:"Time of the game"}).props.accessibilityValue).toEqual({text:"7:00 PM"});
 await fireEvent.press(screen.getByRole("button",{name:"Time of the game"}));
 await fireEvent.press(screen.getByText(label));
 expect(onChange).toHaveBeenCalledWith(value);
});

test("optional arrival time can be cleared",async()=>{
 const onChange=jest.fn();
 await render(<GameTimePicker optional label="Arrival time" value="18:45" onChange={onChange}/>);
 await fireEvent.press(screen.getByRole("button",{name:"Arrival time"}));
 await fireEvent.press(screen.getByText("Not set"));
 expect(onChange).toHaveBeenCalledWith("");
});
