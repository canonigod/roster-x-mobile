import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { Match, Player } from "./match";
export type RootStack = {
  Main: undefined;
  CreateGame: undefined;
  Match: { match: Match };
  Player: { teamId: string | null; player?: Player };
};
export type AppNavigation = NativeStackNavigationProp<RootStack>;
