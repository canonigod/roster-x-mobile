import { getLocale, translate, useI18n } from "../../lib/i18n";
import React from "react";
import { GameDatePicker } from "../../components/GameDatePicker";
import { GameTimePicker } from "../../components/GameTimePicker";
import { photoUrl } from "../../lib/data";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { Button, Field, useChampionshipStyles } from "./ui";
export function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const s = useChampionshipStyles();
  return (
    <View style={s.between}>
      <Text style={s.body}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
      />
    </View>
  );
}
export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { label: string; value: string }[];
  onChange: (v: string) => void;
}) {
  const { t: tr } = useI18n();
  const s = useChampionshipStyles();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button
        secondary
        title={`${label}: ${options.find((o) => o.value === value)?.label || value || tr("Choose")}`}
        onPress={() => setOpen(true)}
      />
      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "#0009",
          }}
        >
          <View style={[s.card, { maxHeight: "80%", paddingBottom: 40 }]}>
            <Text style={s.h2}>{label}</Text>
            <ScrollView>
              {options.map((o) => (
                <Pressable
                  accessibilityRole="button"
                  key={o.value}
                  style={{ padding: 16, minHeight: 48 }}
                  onPress={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                >
                  <Text style={s.body}>
                    {o.value === value ? "✓ " : ""}
                    {o.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <Button title={tr("Done")} onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}
export function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <Field
      label={label}
      value={String(value)}
      keyboardType="numeric"
      onChangeText={(t) => onChange(Number(t) || 0)}
    />
  );
}
export const pretty = (v: unknown) => translate(String(v ?? "").replace(/_/g, " "));
export function DateTimeField({
  label,
  value,
  onChange,
  optional = true,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  optional?: boolean;
}) {
  const { t: tr } = useI18n();
  const s = useChampionshipStyles(),
    [open, Open] = React.useState(false),
    [day, Day] = React.useState(""),
    [time, Time] = React.useState("09:00");
  function show() {
    let d = value ? new Date(value) : new Date();
    if (Number.isNaN(d.getTime())) d = new Date();
    Day(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    );
    Time(
      `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
    );
    Open(true);
  }
  return (
    <>
      <Button
        secondary
        title={`${label}: ${value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleString(getLocale()) : tr("Choose date and time")}`}
        onPress={show}
      />
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => Open(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#0009",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <View
            style={[
              s.card,
              {
                maxHeight: "90%",
                width: "100%",
                maxWidth: 500,
                alignSelf: "center",
              },
            ]}
          >
            <ScrollView contentContainerStyle={{ gap: 20 }}>
              <Text style={s.h2}>{label}</Text>
              <Text style={s.muted}>{tr("Times shown in your device’s local time.")}</Text>
              <GameDatePicker value={day} onChange={Day} />
              <GameTimePicker
                label={tr("Kickoff time")}
                value={time}
                onChange={Time}
              />
              <Button
                title={tr("Confirm date & time")}
                onPress={() => {
                  onChange(new Date(`${day}T${time}:00`).toISOString());
                  Open(false);
                }}
              />
              {optional && (
                <Button
                  secondary
                  title={tr("Clear date")}
                  onPress={() => {
                    onChange("");
                    Open(false);
                  }}
                />
              )}
              <Button secondary title={tr("Cancel")} onPress={() => Open(false)} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
export function TeamBadge({
  team,
  size = 36,
}: {
  team?: {
    id?: string;
    name?: string;
    color?: string;
    logo_path?: string | null;
  };
  size?: number;
}) {
  const s = useChampionshipStyles(),
    [uri, Uri] = React.useState<string>();
  React.useEffect(() => {
    let active = true;
    void photoUrl(team?.logo_path).then((uri) => {
      if (active) Uri(uri);
    });
    return () => {
      active = false;
    };
  }, [team?.logo_path]);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        flexShrink: 1,
      }}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size, borderRadius: size / 4 }}
        />
      ) : (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 4,
            backgroundColor: /^#[0-9a-f]{6}$/i.test(team?.color || "")
              ? team!.color
              : "#554099",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{ color: "#fff", fontWeight: "800", fontSize: size / 2 }}
          >
            {(team?.name || "?").slice(0, 1).toUpperCase()}
          </Text>
        </View>
      )}
      <Text style={[s.body, { fontWeight: "700", flexShrink: 1 }]}>
        {team?.name || "To be decided"}
      </Text>
    </View>
  );
}
