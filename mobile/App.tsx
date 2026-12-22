import React, { useState, useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { SvgXml } from "react-native-svg";
import {
  usePreventScreenCapture,
  enableAppSwitcherProtectionAsync,
} from "expo-screen-capture";
import Host from "./host";
import Guest from "./guest";
import { logo } from "./logo";
import { base, date, ScreenProps } from "./shared";
import { request, Expired, inbox, Thread } from "./client";
const clay = "#ac482e",
  ink = "#29251f",
  cream = "#fffcf8";
const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: cream },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  pad: { padding: 21, gap: 15 },
  title: { fontSize: 29, fontWeight: "700", letterSpacing: -1, color: ink },
  label: { fontSize: 16, fontWeight: "600", color: ink },
  sub: { fontSize: 14, lineHeight: 21, color: "#71685e" },
  input: {
    backgroundColor: "white",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#ded7d0",
    padding: 15,
    fontSize: 16,
    color: ink,
  },
  button: {
    backgroundColor: clay,
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
  },
  list: {
    paddingVertical: 15,
    borderBottomColor: "#ebe3da",
    borderBottomWidth: 1,
    gap: 5,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#f5ece3",
    borderRadius: 28,
  },
  nav: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: "#d6cdc2",
    paddingVertical: 10,
    flexDirection: "row",
  },
});
function Button({
  label,
  onPress,
  disabled,
  quiet = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  quiet?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        quiet && { backgroundColor: "#f5ece3" },
        (pressed || disabled) && { opacity: 0.5 },
      ]}
    >
      <Text style={[s.label, { color: quiet ? clay : "white" }]}>{label}</Text>
    </Pressable>
  );
}
function SignIn({
  host,
  toggle,
  config,
  run,
  busy,
  error,
}: {
  host: boolean;
  toggle: () => void;
  config: any;
  run: (path: string, body?: object) => void;
  busy: boolean;
  error: string;
}) {
  const [register, setRegister] = useState(false),
    [form, setForm] = useState<Record<string, string>>({});
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: 28 }}
    >
      <Image
        source={require("./welcome.jpg")}
        style={{ width: "100%", height: 220 }}
      />
      <View
        style={[
          s.pad,
          {
            marginTop: -28,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            backgroundColor: cream,
          },
        ]}
      >
        <SvgXml xml={logo} width={91} height={42} />
        <Text style={s.title}>
          {register
            ? "Create your account"
            : host
              ? "Manage your rentals"
              : "Find your next home"}
        </Text>
        <View
          style={[
            s.row,
            { backgroundColor: "#f3eee7", padding: 4, borderRadius: 30 },
          ]}
        >
          {["Stayer", "Lister"].map((role, i) => (
            <Pressable
              key={role}
              accessibilityRole="button"
              accessibilityState={{ selected: host === !!i }}
              onPress={() => {
                if (host !== !!i) toggle();
              }}
              disabled={busy}
              style={[
                s.pill,
                {
                  flex: 1,
                  alignItems: "center",
                  backgroundColor: host === !!i ? "white" : "transparent",
                },
              ]}
            >
              <Text style={s.label}>{role}</Text>
            </Pressable>
          ))}
        </View>
        {config && (
          <>
            {[
              ...(register ? ["firstName", "lastName"] : []),
              "email",
              "password",
              ...(config.private ? ["code"] : []),
            ].map((k) => {
              const label = (
                {
                  firstName: "First name",
                  lastName: "Last name",
                  email: "Email",
                  password: "Password",
                  code: "Authenticator code",
                } as Record<string, string>
              )[k];
              return (
                <TextInput
                  key={k}
                  style={s.input}
                  placeholderTextColor="#786d64"
                  placeholder={label}
                  accessibilityLabel={label}
                  autoCapitalize={k.endsWith("Name") ? "words" : "none"}
                  autoCorrect={false}
                  keyboardType={
                    k === "email"
                      ? "email-address"
                      : k === "code"
                        ? "number-pad"
                        : "default"
                  }
                  secureTextEntry={k === "password" || k === "code"}
                  value={form[k] || ""}
                  onChangeText={(v) => setForm({ ...form, [k]: v })}
                />
              );
            })}
          </>
        )}
        {!!error && (
          <Text accessibilityRole="alert" style={{ color: clay }}>
            {error}
          </Text>
        )}
        <Button
          disabled={busy}
          label={
            busy
              ? "Connecting…"
              : !config
                ? "Retry connection"
                : register
                  ? "Create account"
                  : "Sign in"
          }
          onPress={() => {
            run(
              !config ? "config" : register ? "register" : "login",
              config ? form : undefined,
            );
            setForm({ ...form, password: "", code: "" });
          }}
        />
        {config?.demo && (
          <Button
            quiet
            disabled={busy}
            label={`Try the ${host ? "lister" : "stayer"} demo`}
            onPress={() => run(host ? "demo" : "renter", {})}
          />
        )}
        {config && !config.private && (
          <Pressable
            disabled={busy}
            onPress={() => {
              setForm({});
              setRegister(!register);
            }}
          >
            <Text style={[s.label, { textAlign: "center", padding: 10 }]}>
              {register ? "Already a member? Sign in" : "Create an account"}
            </Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}
function Messages({
  data,
  host,
  thread,
  select,
  mutate,
  busy,
}: {
  data: any;
  host: boolean;
  thread: Thread | null;
  select: (t: Thread | null) => void;
  mutate: ScreenProps["mutate"];
  busy: boolean;
}) {
  const { threads, messages, homes } = inbox(data, host),
    user = data.me[0].user_id;
  const [draft, setDraft] = useState("");
  const stream = useRef<ScrollView>(null);
  const list = thread
    ? messages.filter(
        (m: any) =>
          m.property_id === thread.property &&
          (m.sender_id === thread.to || m.receiver_id === thread.to),
      )
    : [];
  useEffect(() => {
    if (thread && list.some((m: any) => m.receiver_id === user && !m.is_read))
      mutate("read", { property: thread.property, to: thread.to }).catch(
        () => {},
      );
  }, [thread, list.length]);
  if (!thread)
    return (
      <ScrollView contentContainerStyle={s.pad}>
        <Text style={s.title}>Inbox</Text>
        {!threads.length && (
          <Text style={s.sub}>
            Your conversations about homes will appear here.
          </Text>
        )}
        {threads.map((t) => (
          <Pressable
            key={t.property + t.to}
            style={s.list}
            onPress={() => select(t)}
          >
            <Text style={s.label}>
              {t.unread ? "●  " : ""}
              {t.name}
            </Text>
            <Text numberOfLines={1} style={s.sub}>
              {homes.get(t.property)} · {t.preview}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    );
  return (
    <View style={[s.fill, s.pad]}>
      <Pressable
        style={s.row}
        onPress={() => {
          setDraft("");
          select(null);
        }}
      >
        <Ionicons name="chevron-back" size={24} />
        <View style={{ flex: 1 }}>
          <Text style={s.label}>{thread.name}</Text>
          <Text style={s.sub}>{homes.get(thread.property)}</Text>
        </View>
      </Pressable>
      <ScrollView
        ref={stream}
        onContentSizeChange={() => stream.current?.scrollToEnd()}
      >
        {list.map((m: any) => {
          const mine = m.sender_id === user;
          return (
            <View
              key={m.message_id}
              style={{
                alignSelf: mine ? "flex-end" : "flex-start",
                backgroundColor: mine ? clay : "#f5ece3",
                padding: 14,
                borderRadius: 18,
                marginBottom: 9,
                maxWidth: "85%",
              }}
            >
              <Text
                selectable
                style={{ color: mine ? "white" : ink, fontSize: 16 }}
              >
                {m.content}
              </Text>
              <Text
                style={{
                  fontSize: 11,
                  marginTop: 6,
                  color: mine ? "white" : ink,
                }}
              >
                {new Date(m.sent_at).toLocaleString()}
                {mine && m.is_read ? " · Read" : ""}
              </Text>
            </View>
          );
        })}
      </ScrollView>
      <View style={s.row}>
        <TextInput
          style={[s.input, { flex: 1 }]}
          editable={!busy}
          value={draft}
          onChangeText={setDraft}
          placeholder="Message"
          placeholderTextColor="#71685e"
        />
        <Button
          disabled={busy || !draft.trim()}
          label="Send"
          onPress={() =>
            mutate("message", {
              property: thread.property,
              to: thread.to,
              notes: draft.trim(),
            })
              .then(() => setDraft(""))
              .catch((e) => Alert.alert("Message", e.message))
          }
        />
      </View>
    </View>
  );
}
const icons = {
  Explore: "search",
  "My home": "home-outline",
  Payments: "card-outline",
  Overview: "grid-outline",
  Properties: "business-outline",
  Money: "wallet-outline",
  Inbox: "chatbubbles-outline",
  Profile: "person-circle-outline",
} as const;
function Glen() {
  usePreventScreenCapture();
  useEffect(() => {
    if (Platform.OS === "ios")
      void enableAppSwitcherProtectionAsync().catch(() =>
        setError("App switcher protection unavailable."),
      );
  }, []);
  const [host, setHost] = useState(false),
    [tab, setTab] = useState(0),
    [thread, select] = useState<Thread | null>(null),
    [data, setData] = useState<any>(null),
    [config, setConfig] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true),
    [visible, setVisible] = useState(true);
  const locked = useRef(false),
    active = useRef(true);
  function navigate(i: number, t: Thread | null = null) {
    setTab(i);
    select(t);
  }
  function toggle() {
    navigate(0);
    setHost((v) => !v);
  }
  async function run(path: string, body?: object) {
    if (locked.current) throw Error("Wait for the current update to finish.");
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const url = base();
      const result = await request(url, path, body);
      if (path === "logout") {
        setData(null);
        navigate(0);
        setConfig({ ...config, authenticated: false });
        return result;
      }
      if (path === "config") {
        setConfig(result);
        if (!result.authenticated) {
          setData(null);
          navigate(0);
          return result;
        }
      }
      try {
        const state = path === "state" ? result : await request(url, "state");
        if (active.current)
          setData({ ...state, config: path === "config" ? result : config });
      } catch (e) {
        if (e instanceof Expired || !body || !data) throw e;
        setError("Saved. Refresh to get the latest records.");
      }
      return result;
    } catch (e) {
      if (e instanceof Expired) {
        setData(null);
        navigate(0);
      }
      throw e;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  function execute(path: string, body?: object) {
    run(path, body).catch((e) => setError(e.message));
  }
  useEffect(() => {
    execute("config");
    const sub = AppState.addEventListener("change", (v) => {
      active.current = v === "active";
      setVisible(active.current);
      if (v === "background") {
        setData(null);
        navigate(0);
      }
      if (active.current && !locked.current) execute("config");
    });
    return () => sub.remove();
  }, []);
  const tabs: (keyof typeof icons)[] = host
    ? ["Overview", "Properties", "Money", "Inbox", "Profile"]
    : ["Explore", "My home", "Payments", "Inbox", "Profile"];
  const page = tabs[tab];
  const Screen = host ? Host : Guest;
  if (!visible) return <View style={s.fill} />;
  if (!data)
    return !config && busy ? (
      <ActivityIndicator style={s.fill} color={clay} />
    ) : (
      <SignIn {...{ config, host, busy, error, toggle }} run={execute} />
    );
  const me = data.me[0];
  const unread = inbox(data, host).threads.some((t) => t.unread);
  return (
    <View style={s.fill}>
      <View style={[s.row, { paddingHorizontal: 20, paddingVertical: 9 }]}>
        <View style={{ flex: 1 }}>
          <SvgXml xml={logo} width={78} height={36} />
        </View>
        <Pressable
          disabled={busy}
          onPress={() => execute("state")}
          accessibilityLabel="Refresh"
          hitSlop={8}
        >
          {busy ? (
            <ActivityIndicator color={clay} />
          ) : (
            <Ionicons name="refresh-outline" size={22} color={ink} />
          )}
        </Pressable>
        <Pressable
          accessibilityLabel={`Switch to ${host ? "stayer" : "lister"}`}
          disabled={busy}
          style={[s.row, s.pill]}
          onPress={toggle}
        >
          <Text style={s.label}>{host ? "Lister" : "Stayer"}</Text>
          <Ionicons name="swap-horizontal" size={18} />
        </Pressable>
      </View>
      {!!error && (
        <Text accessibilityRole="alert" style={{ padding: 12, color: clay }}>
          {error}
        </Text>
      )}
      <View style={s.fill}>
        {tab === 4 ? (
          <ScrollView contentContainerStyle={s.pad}>
            <Text style={s.title}>{me.name}</Text>
            <Text style={s.sub}>{me.email}</Text>
            <Button
              label={`Switch to ${host ? "staying" : "listing"}`}
              disabled={busy}
              onPress={toggle}
            />
            <Button
              quiet
              label="Sign out"
              disabled={busy}
              onPress={() => execute("logout", {})}
            />
            <Text style={s.title}>Notifications</Text>
            {data.notices.some((n: any) => !n.seen) && (
              <Button
                quiet
                label="Mark all as read"
                disabled={busy}
                onPress={() => execute("seen", {})}
              />
            )}
            {!data.notices.length && (
              <Text style={s.sub}>You’re all caught up.</Text>
            )}
            {data.notices.map((n: any) => (
              <View key={n.id} style={s.list}>
                <Text style={n.seen ? s.sub : s.label}>{n.body}</Text>
                <Text style={s.sub}>{date(n.created)}</Text>
              </View>
            ))}
          </ScrollView>
        ) : tab === 3 ? (
          <Messages
            key={thread ? thread.property + thread.to : "list"}
            {...{ data, host, thread, select, busy }}
            mutate={run}
          />
        ) : (
          <Screen
            key={page}
            data={data}
            tab={page}
            busy={busy}
            mutate={run}
            message={(property: string, to: string, name: string) =>
              navigate(3, { property, to, name })
            }
          />
        )}
      </View>
      <View style={s.nav}>
        {tabs.map((name, i) => (
          <Pressable
            key={name}
            accessibilityRole="tab"
            accessibilityState={{ selected: i === tab }}
            onPress={() => navigate(i)}
            style={{ flex: 1, alignItems: "center", gap: 4 }}
          >
            <Ionicons
              name={icons[name]}
              size={24}
              color={tab === i ? clay : "#71685e"}
            />
            <Text
              style={{
                fontSize: 11,
                fontWeight: "600",
                color: tab === i ? clay : "#71685e",
              }}
            >
              {name}
              {i === 3 && unread ? " •" : ""}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.fill}>
        <StatusBar barStyle="dark-content" />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={s.fill}
        >
          <Glen />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
