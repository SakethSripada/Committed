import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const password = process.env.COMMITTED_WEB_PASSWORD;
  if (!password) return NextResponse.next();
  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Basic ")) {
    try {
      const [, supplied = ""] = atob(authorization.slice(6)).split(":", 2);
      if (supplied === password) return NextResponse.next();
    } catch { /* Ask for credentials below. */ }
  }
  return new NextResponse("Authentication required", { status: 401, headers: { "www-authenticate": 'Basic realm="Committed", charset="UTF-8"' } });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
