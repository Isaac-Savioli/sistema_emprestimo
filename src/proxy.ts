import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO } from "@/lib/rotas-admin";

// Primeira barreira da área administrativa: sem o cookie de sessão nem
// chega a renderizar a página. É uma checagem rápida (não consulta o banco);
// a verificação de verdade acontece em cada página e rota de API
// (exigirAdmin / exigirAdminApi), então um cookie inventado não passa.

export function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;
    const temCookie = Boolean(request.cookies.get(COOKIE_SESSAO)?.value);

    if (!temCookie) {
        if (pathname.startsWith("/api/")) {
            return NextResponse.json({ erro: "Faça login como administrador." }, { status: 401 });
        }
        const login = new URL("/login", request.url);
        login.searchParams.set("voltar", pathname);
        return NextResponse.redirect(login);
    }

    const resposta = NextResponse.next();
    resposta.headers.set("X-Robots-Tag", "noindex, nofollow");
    resposta.headers.set("Cache-Control", "private, no-store");
    return resposta;
}

export const config = {
    matcher: [
        "/admin/:path*",
        "/gerenciamento-interno/:path*",
        "/api/admin/:path*",
        "/api/historico/:path*",
    ],
};
