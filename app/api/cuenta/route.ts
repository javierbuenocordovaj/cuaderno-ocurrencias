import { authenticate } from "@/lib/cuaderno/auth";
import { loadAccount } from "@/lib/auth/account";
import { failure, json } from "@/lib/cuaderno/http";

export async function GET(request: Request) {
  try { return json({ data: await loadAccount(await authenticate(request)) }); }
  catch (error) { return failure(error); }
}
