import { authenticate } from "@/lib/cuaderno/auth";
import { failure, json } from "@/lib/cuaderno/http";
import { queryHistory } from "@/lib/cuaderno/history";

export async function GET(request: Request) {
  try { return json({ data: await queryHistory(request, await authenticate(request)) }); }
  catch (error) { return failure(error); }
}
