import { Suspense } from "react";
import { NotebookScreen } from "@/components/cuaderno/notebook-screen";
export default function NotebookPage() {
  return <Suspense fallback={<p className="notice" role="status">Cargando cuaderno…</p>}><NotebookScreen/></Suspense>;
}
