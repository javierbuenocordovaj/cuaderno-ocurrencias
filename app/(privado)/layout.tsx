import type { ReactNode } from "react";
import { Workspace } from "@/components/layout/workspace";
export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return <Workspace>{children}</Workspace>;
}
