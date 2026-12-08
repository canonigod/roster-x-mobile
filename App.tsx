import React, { useState, useEffect } from "react";
import { Platform, Text, View } from "react-native";
import { NavigationContainer, DarkTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeBottomTabNavigator } from "@react-navigation/bottom-tabs/unstable";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Linking from "expo-linking";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth } from "./src/lib/auth";
import { configured } from "./src/lib/supabase";
import type { RootStack } from "./src/lib/navigation";
import { AuthScreen, ResetPasswordScreen } from "./src/screens/AuthScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { TeamsScreen } from "./src/screens/TeamsScreen";
import { RosterScreen } from "./src/screens/RosterScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { PlayerScreen } from "./src/screens/PlayerScreen";
import { CreateGameScreen } from "./src/screens/CreateGameScreen";
import { MatchScreen } from "./src/screens/MatchScreen";
import {
  Brand,
  Busy,
  Button,
  ErrorMessage,
  Page,
  s,
  colors,
} from "./src/components/ui";
import { ChampionshipsScreen } from "./src/screens/championships/ChampionshipsScreen";
import { ChampionshipScreen } from "./src/screens/championships/ChampionshipScreen";
import { ChampionshipWizard } from "./src/screens/championships/ChampionshipWizard";
import { SeasonScreen } from "./src/screens/championships/SeasonScreen";
import { SafetyScreen } from "./src/screens/SafetyScreen";
const Stack = createNativeStackNavigator<RootStack>();
const Tabs = createBottomTabNavigator();
const NativeTabs =
  Platform.OS === "ios" ? createNativeBottomTabNavigator() : null;
function Main() {
  if (NativeTabs) {
    return (
      <NativeTabs.Navigator
        screenOptions={{ tabBarActiveTintColor: colors.accentInk }}
      >
        <NativeTabs.Screen
          name="Home"
          component={HomeScreen}
          options={{ tabBarIcon: { type: "sfSymbol", name: "house" } }}
        />
        <NativeTabs.Screen
          name="Teams"
          component={TeamsScreen}
          options={{ tabBarIcon: { type: "sfSymbol", name: "shield" } }}
        />
        <NativeTabs.Screen
          name="Players"
          component={RosterScreen}
          options={{ tabBarIcon: { type: "sfSymbol", name: "person.3" } }}
        />
        <NativeTabs.Screen
          name="Championships"
          component={ChampionshipsScreen}
          options={{ tabBarIcon: { type: "sfSymbol", name: "trophy" } }}
        />
        <NativeTabs.Screen
          name="Profile"
          component={ProfileScreen}
          options={{
            tabBarIcon: { type: "sfSymbol", name: "person.crop.circle" },
          }}
        />
      </NativeTabs.Navigator>
    );
  }
  return (
    <Tabs.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accentInk,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
        },
        tabBarIcon: () => null,
        tabBarLabelStyle: { fontSize: 14, fontWeight: "600" },
        tabBarItemStyle: { paddingVertical: 10 },
      }}
    >
      <Tabs.Screen name="Home" component={HomeScreen} />
      <Tabs.Screen name="Teams" component={TeamsScreen} />
      <Tabs.Screen name="Players" component={RosterScreen} />
      <Tabs.Screen name="Championships" component={ChampionshipsScreen} />
      <Tabs.Screen name="Profile" component={ProfileScreen} />
    </Tabs.Navigator>
  );
}
function AppContent() {
  const { user, loading, recovery, error } = useAuth();
  const [browsePublic, setBrowsePublic] = useState(false);
  const [pendingJoin, setPendingJoin] = useState<string>();
  useEffect(() => {
    const open = (url: string | null) => {
      if (url && /rosterx:\/\/(championship|join)/.test(url)) {
        setBrowsePublic(true);
        const code = url.match(/rosterx:\/\/join\/([^/?]+)/)?.[1];
        if (code) setPendingJoin(decodeURIComponent(code));
      }
    };
    void Linking.getInitialURL().then(open);
    const listener = Linking.addEventListener("url", ({ url }) => open(url));
    return () => listener.remove();
  }, []);
  if (!configured)
    return (
      <Page standalone>
        <Text style={s.h1}>RosterzX setup</Text>
        <Text style={s.body}>
          Add the public Supabase URL and publishable key to .env.local, then
          restart Expo.
        </Text>
      </Page>
    );
  if (loading) return <Busy />;
  if (recovery && user) return <ResetPasswordScreen />;
  if (!user && !browsePublic)
    return (
      <View style={{ flex: 1 }}>
        <AuthScreen />
        <View style={{ padding: 16, backgroundColor: colors.canvas }}>
          <Button
            secondary
            title="Browse public championships"
            onPress={() => setBrowsePublic(true)}
          />
        </View>
      </View>
    );
  if (!user)
    return (
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.canvas },
          headerTintColor: colors.ink,
          headerRight: () => (
            <Button
              secondary
              title="Sign in"
              onPress={() => setBrowsePublic(false)}
            />
          ),
        }}
      >
        <Stack.Screen
          name="PublicChampionships"
          component={ChampionshipsScreen}
          options={{ title: "Championships" }}
        />
        <Stack.Screen
          name="ChampionshipJoin"
          component={ChampionshipsScreen}
          options={{ title: "Join championship" }}
        />
        <Stack.Screen name="Safety" component={SafetyScreen} options={{ title: "Safety" }} />
      <Stack.Screen name="Season" component={SeasonScreen} options={{ title: "Season stats" }} />
        <Stack.Screen
          name="Championship"
          component={ChampionshipScreen}
          options={{ title: "Championship" }}
        />
      </Stack.Navigator>
    );
  return (
    <Stack.Navigator
      key={user.id}
      initialRouteName={pendingJoin ? "ChampionshipJoin" : "Main"}
      screenOptions={{
        headerStyle: { backgroundColor: colors.canvas },
        headerTintColor: colors.ink,
        contentStyle: { backgroundColor: colors.canvas },
        headerTitleStyle: { fontWeight: "700" },
      }}
    >
      <Stack.Screen
        name="Main"
        component={Main}
        options={{ title: "RosterzX", headerTitle: () => <Brand compact /> }}
      />
      <Stack.Screen
        name="PublicChampionships"
        component={ChampionshipsScreen}
        options={{ title: "Championships" }}
      />
      <Stack.Screen
        name="ChampionshipJoin"
        component={ChampionshipsScreen}
        initialParams={pendingJoin ? { code: pendingJoin } : undefined}
        options={{ title: "Join championship" }}
      />
      <Stack.Screen name="Safety" component={SafetyScreen} options={{ title: "Safety" }} />
      <Stack.Screen name="Season" component={SeasonScreen} options={{ title: "Season stats" }} />
      <Stack.Screen
        name="Championship"
        component={ChampionshipScreen}
        options={{ title: "Championship" }}
      />
      <Stack.Screen
        name="ChampionshipWizard"
        component={ChampionshipWizard}
        options={{ title: "Create championship" }}
      />
      <Stack.Screen
        name="CreateGame"
        component={CreateGameScreen}
        options={{ title: "Create a game", headerBackButtonMenuEnabled: false }}
      />
      <Stack.Screen
        name="Match"
        component={MatchScreen}
        options={{ title: "Match details" }}
      />
      <Stack.Screen
        name="Player"
        component={PlayerScreen}
        options={{ title: "Your roster" }}
      />
    </Stack.Navigator>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <NavigationContainer
          linking={{
            prefixes: ["rosterx://"],
            config: {
              screens: {
                PublicChampionships: "championships",
                Season: "championships/season",
                Championship: "championship/:id",
                ChampionshipJoin: "join/:code",
              },
            },
          }}
          theme={{
            ...DarkTheme,
            colors: {
              ...DarkTheme.colors,
              background: colors.canvas,
              card: colors.surface,
              text: colors.ink,
              primary: colors.accentInk,
              border: colors.line,
            },
          }}
        >
          <AppContent />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
