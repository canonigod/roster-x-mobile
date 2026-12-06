import React, { useContext } from "react";
import { HeaderHeightContext } from "@react-navigation/elements";
import { KeyboardAvoidingView, Platform, ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Page, s } from "./ui";

function Pane({ children, name }: React.PropsWithChildren<{ name: string }>) {
  return (
    <ScrollView testID={`two-pane-${name}`} style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 20 }}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
      {children}
    </ScrollView>
  );
}

export function TwoPanePage({ primary, secondary, standalone = false }: {
  standalone?: boolean;
  primary: React.ReactNode;
  secondary: React.ReactNode;
}) {
  const { width } = useWindowDimensions();
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const edges = standalone ? ["top", "left", "right", "bottom"] as const : ["left", "right", "bottom"] as const;
  if (width < 600) return <Page standalone={standalone}>{primary}{secondary}</Page>;

  // Native arrangement follows the physical fold; each pane owns its scrolling.
  if (Platform.OS === "ios" && parseFloat(String(Platform.Version)) >= 27.1) {
    const { ArrangementView, Host, RNHostView } = require("@expo/ui/swift-ui") as typeof import("@expo/ui/swift-ui");
    const { arrangementViewStyle, frame } = require("@expo/ui/swift-ui/modifiers") as typeof import("@expo/ui/swift-ui/modifiers");
    return (
      <SafeAreaView style={s.screen} edges={edges}>
        <Host style={{ flex: 1 }} colorScheme="dark" ignoreSafeArea="container">
          <ArrangementView modifiers={[arrangementViewStyle("split"), frame({ maxWidth: Infinity, maxHeight: Infinity })]}>
            <ArrangementView.Primary>
              <RNHostView><Pane name="primary">{primary}</Pane></RNHostView>
            </ArrangementView.Primary>
            <ArrangementView.Secondary>
              <RNHostView><Pane name="secondary">{secondary}</Pane></RNHostView>
            </ArrangementView.Secondary>
          </ArrangementView>
        </Host>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.screen} edges={edges}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={headerHeight}>
        <View testID="two-pane-layout" style={{ flex: 1, flexDirection: "row" }}>
          <Pane name="primary">{primary}</Pane>
          <Pane name="secondary">{secondary}</Pane>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
