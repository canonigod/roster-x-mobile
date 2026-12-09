import React, { useState, useEffect } from "react";
import { Platform, Pressable, Text, View } from "react-native";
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
import { I18nProvider, useI18n } from "./src/lib/i18n";
import { NotificationsScreen } from "./src/screens/championships/NotificationsScreen";
import { RosterInvitationProvider, useRosterInvitations } from "./src/lib/rosterInvitations";
import { LanguagePicker } from "./src/components/LanguagePicker";
function NotificationBell({ onPress }: { onPress: () => void }) {
  const { t, locale } = useI18n();
  const { invites } = useRosterInvitations();
  const count = new Intl.NumberFormat(locale).format(invites.length);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={invites.length ? t("Notifications ({count})", { count }) : t("Notifications")}
      onPress={onPress}
      style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 4 }}
    >
      <Text style={{ fontSize: 20 }}>🔔</Text>
      {invites.length > 0 && (
        <Text style={{ backgroundColor: colors.accent, color: "#fff", borderRadius: 11, overflow: "hidden", minWidth: 22, paddingHorizontal: 4, textAlign: "center", fontWeight: "700" }}>
          {count}
        </Text>
      )}
    </Pressable>
  );
}

const Stack = createNativeStackNavigator<RootStack>();
const Tabs = createBottomTabNavigator();
const NativeTabs =
  Platform.OS === "ios" ? createNativeBottomTabNavigator() : null;
function Main() {
  const { t } = useI18n();
  if (NativeTabs) {
    return (
      <NativeTabs.Navigator
        screenOptions={{ tabBarActiveTintColor: colors.accentInk }}
      >
        <NativeTabs.Screen
          name="Home"
          component={HomeScreen}
          options={{
            title: t("Home"),
            tabBarIcon: { type: "sfSymbol", name: "house" },
          }}
        />
        <NativeTabs.Screen
          name="Teams"
          component={TeamsScreen}
          options={{
            title: t("Teams"),
            tabBarIcon: { type: "sfSymbol", name: "shield" },
          }}
        />
        <NativeTabs.Screen
          name="Players"
          component={RosterScreen}
          options={{
            title: t("Players"),
            tabBarIcon: { type: "sfSymbol", name: "person.3" },
          }}
        />
        <NativeTabs.Screen
          name="Championships"
          component={ChampionshipsScreen}
          options={{
            title: t("Championships"),
            tabBarIcon: { type: "sfSymbol", name: "trophy" },
          }}
        />
        <NativeTabs.Screen
          name="Profile"
          component={ProfileScreen}
          options={{
            title: t("Profile"),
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
      <Tabs.Screen
        options={{ title: t("Home") }}
        name="Home"
        component={HomeScreen}
      />
      <Tabs.Screen
        options={{ title: t("Teams") }}
        name="Teams"
        component={TeamsScreen}
      />
      <Tabs.Screen
        options={{ title: t("Players") }}
        name="Players"
        component={RosterScreen}
      />
      <Tabs.Screen
        options={{ title: t("Championships") }}
        name="Championships"
        component={ChampionshipsScreen}
      />
      <Tabs.Screen
        options={{ title: t("Profile") }}
        name="Profile"
        component={ProfileScreen}
      />
    </Tabs.Navigator>
  );
}
function AppContent() {
  const { t } = useI18n();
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
        <Text style={s.h1}>{t("RosterzX setup")}</Text>
        <Text style={s.body}>
          {t(
            "Add the public Supabase URL and publishable key to .env.local, then restart Expo.",
          )}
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
            title={t("Browse public championships")}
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
              title={t("Sign in")}
              onPress={() => setBrowsePublic(false)}
            />
          ),
        }}
      >
        <Stack.Screen
          name="PublicChampionships"
          component={ChampionshipsScreen}
          options={{ title: t("Championships") }}
        />
        <Stack.Screen
          name="ChampionshipJoin"
          component={ChampionshipsScreen}
          options={{ title: t("Join championship") }}
        />
        <Stack.Screen
          name="Safety"
          component={SafetyScreen}
          options={{ title: t("Safety") }}
        />
        <Stack.Screen
          name="Season"
          component={SeasonScreen}
          options={{ title: t("Season stats") }}
        />
        <Stack.Screen
          name="Championship"
          component={ChampionshipScreen}
          options={{ title: t("Championship") }}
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
        options={({ navigation }) => ({
          title: t("RosterzX"),
          headerTitle: () => <Brand compact />,
          headerRight: () => <NotificationBell onPress={() => navigation.navigate("Notifications")} />,
        })}
      />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ title: t("Notifications") }}
      />
      <Stack.Screen
        name="PublicChampionships"
        component={ChampionshipsScreen}
        options={{ title: t("Championships") }}
      />
      <Stack.Screen
        name="ChampionshipJoin"
        component={ChampionshipsScreen}
        initialParams={pendingJoin ? { code: pendingJoin } : undefined}
        options={{ title: t("Join championship") }}
      />
      <Stack.Screen
        name="Safety"
        component={SafetyScreen}
        options={{ title: t("Safety") }}
      />
      <Stack.Screen
        name="Season"
        component={SeasonScreen}
        options={{ title: t("Season stats") }}
      />
      <Stack.Screen
        name="Championship"
        component={ChampionshipScreen}
        options={{ title: t("Championship") }}
      />
      <Stack.Screen
        name="ChampionshipWizard"
        component={ChampionshipWizard}
        options={{ title: t("Create championship") }}
      />
      <Stack.Screen
        name="CreateGame"
        component={CreateGameScreen}
        options={{
          title: t("Create a game"),
          headerBackButtonMenuEnabled: false,
        }}
      />
      <Stack.Screen
        name="Match"
        component={MatchScreen}
        options={{ title: t("Match details") }}
      />
      <Stack.Screen
        name="Player"
        component={PlayerScreen}
        options={{ title: t("Your roster") }}
      />
    </Stack.Navigator>
  );
}
function LocalizedApp() {
  const { isRTL } = useI18n();
  return (
    <View style={{ flex: 1, direction: isRTL ? "rtl" : "ltr" }}>
      <StatusBar style="light" />
      <AuthProvider>
        <RosterInvitationProvider>
          <View style={{ flex: 1 }}>
            <NavigationContainer
              direction={isRTL ? "rtl" : "ltr"}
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
          </View>
          <LanguagePicker />
        </RosterInvitationProvider>
      </AuthProvider>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <LocalizedApp />
      </I18nProvider>
    </SafeAreaProvider>
  );
}
