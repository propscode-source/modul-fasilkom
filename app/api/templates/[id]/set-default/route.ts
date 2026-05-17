import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth/get-session-user";
import { setDefaultTemplate } from "@/services/templates";

export const runtime = "nodejs";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  if (user.role !== "admin") {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "Hanya admin yang dapat mengatur template aktif." },
      { status: 403 },
    );
  }

  try {
    await setDefaultTemplate(id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "SET_DEFAULT_FAILED" }, { status: 500 });
  }
}
