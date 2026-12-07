import React, { useEffect, useState } from "react";
import { View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";

export function AppleSignInButton({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let active = true;
    void AppleAuthentication.isAvailableAsync().then(value => { if (active) setAvailable(value); }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!available) return null;
  return (
    <View pointerEvents={busy ? "none" : "auto"} accessibilityState={{ disabled: busy, busy }} style={{ opacity: busy ? 0.5 : 1 }}>
      <AppleAuthentication.AppleAuthenticationButton
        buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
        accessibilityState={{ disabled: busy, busy }}
        cornerRadius={8}
        style={{ width: "100%", height: 50 }}
        onPress={() => { if (!busy) onPress(); }}
      />
    </View>
  );
}
