import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { Match, Player } from "./match";
export type RootStack = {
  Main: undefined;
  Notifications: undefined;
  Safety: { championshipId?: string; organizerId?: string } | undefined;
  Season: { year?: number; organizer?: string } | undefined;
  PublicChampionships: undefined;
  ChampionshipJoin: { code: string };
  Championship: { id: string };
  ChampionshipWizard: { id?: string } | undefined;
  CreateGame: undefined;
  Match: { match: Match };
  Player: { teamId: string | null; player?: Player };
};
export type AppNavigation = NativeStackNavigationProp<RootStack>;
