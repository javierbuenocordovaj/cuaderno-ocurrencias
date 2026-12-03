import { authenticate } from "@/lib/cuaderno/auth";
import { failure, handleGet, handlePost } from "@/lib/cuaderno/http";

export async function GET(request: Request) {
  try { return await handleGet(request, await authenticate(request)); }
  catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  try { return await handlePost(request, await authenticate(request)); }
  catch (error) { return failure(error); }
}
