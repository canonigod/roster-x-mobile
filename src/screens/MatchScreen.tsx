import React from "react";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStack } from "../lib/navigation";
import { Button, Page } from "../components/ui";
import { MatchResult } from "../components/MatchResult";
export function MatchScreen({
  route,
  navigation,
}: NativeStackScreenProps<RootStack, "Match">) {
  return (
    <Page>
      <MatchResult game={route.params.match} />
      <Button
        secondary
        title="Create a new game"
        onPress={() => navigation.navigate("CreateGame")}
      />
    </Page>
  );
}
