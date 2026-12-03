import { authenticate } from "@/lib/cuaderno/auth";
import { failure, json } from "@/lib/cuaderno/http";

export async function GET(request: Request) {
  try {
    const ctx = await authenticate(request);
    if (ctx.role !== "operador") return failure({ status: 403 });
    if (new URL(request.url).searchParams.size) return failure({ status: 400 });
    const { data, error } = await ctx.client.from("tipos_ocurrencia")
      .select("id,nombre,categoria").eq("activo", true).in("categoria", ["actividad", "incidencia"]).order("nombre");
    if (error) return failure(error);
    return json({ data: (data ?? []).map((type) => ({ id: type.id, name: type.nombre, category: type.categoria })) });
  } catch (error) { return failure(error); }
}
