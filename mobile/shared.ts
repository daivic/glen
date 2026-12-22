import { Platform } from "react-native";
import { origin, imageURL } from "./client";
export type ScreenProps = {
  tab: string;
  data: any;
  mutate: (path: string, body: object) => Promise<any>;
  busy: boolean;
  message: (propertyId: string, to: string, name: string) => void;
};
export const base = () =>
  origin(
    process.env.EXPO_PUBLIC_GLEN_URL ||
      (__DEV__
        ? `http://${Platform.OS === "android" ? "10.0.2.2" : "localhost"}:3000`
        : ""),
    __DEV__,
  );
export const asset = (path: string) => imageURL(base(), path);
export const money = (n: number | string | null | undefined) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number(n) % 1 ? 2 : 0,
  }).format(Number(n) || 0);
export const date = (d?: string | null) =>
  d === "9999-12-31"
    ? "Month-to-month"
    : d
      ? new Date(d.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "—";
