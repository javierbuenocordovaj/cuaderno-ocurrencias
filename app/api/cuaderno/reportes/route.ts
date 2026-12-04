import { authenticate } from "@/lib/cuaderno/auth";
import { failure, json } from "@/lib/cuaderno/http";
import { loadReport } from "@/lib/cuaderno/reports";
export async function GET(request: Request) {
  try { return json({ data: await loadReport(request, await authenticate(request)) }); }
  catch (error) { return failure(error); }
}
