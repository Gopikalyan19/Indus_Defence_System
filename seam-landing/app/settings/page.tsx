import type { Metadata } from "next";
import { SettingsPage } from "@/components/SettingsPage";

export const metadata: Metadata = {
  title: "Settings · Indus Defence Tutor",
};

export default function Settings() {
  return <SettingsPage />;
}
