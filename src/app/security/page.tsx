import type { Metadata } from "next";
import { SecurityView } from "@/components/security/SecurityView";

export const metadata: Metadata = { title: "Security wait times" };

export default function SecurityPage() {
  return <SecurityView />;
}
