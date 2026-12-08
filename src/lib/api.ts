import "server-only";

import { NextResponse } from "next/server";
import { obterAdmin, type Admin } from "@/lib/sessao";

// Utilidades comuns às rotas de API.

export function erro(mensagem: string, status: number) {
    return NextResponse.json({ erro: mensagem }, { status });
}

/**
 * Proteção contra CSRF: requisições que alteram dados precisam vir do
 * próprio site. Navegadores sempre enviam Origin em POST/PATCH/DELETE.
 */
export function origemValida(request: Request) {
    const origem = request.headers.get("origin");
    if (!origem) return false;
    try {
        return new URL(origem).host === new URL(request.url).host;
    } catch {
        return false;
    }
}

/** Lê o corpo JSON como objeto simples; qualquer outra coisa vira null. */
export async function lerJson(request: Request): Promise<Record<string, unknown> | null> {
    if (!request.headers.get("content-type")?.includes("application/json")) return null;
    try {
        const corpo: unknown = await request.json();
        return corpo && typeof corpo === "object" && !Array.isArray(corpo)
            ? (corpo as Record<string, unknown>)
            : null;
    } catch {
        return null;
    }
}

type ResultadoAdmin = { admin: Admin; resposta?: never } | { admin?: never; resposta: NextResponse };

/**
 * Para rotas de API administrativas. Confere a sessão no banco (não basta
 * ter o cookie) e, em métodos que alteram dados, a origem da requisição.
 */
export async function exigirAdminApi(request: Request): Promise<ResultadoAdmin> {
    if (request.method !== "GET" && request.method !== "HEAD" && !origemValida(request)) {
        return { resposta: erro("Requisição não permitida.", 403) };
    }
    const admin = await obterAdmin();
    if (!admin) {
        return { resposta: erro("Faça login como administrador.", 401) };
    }
    return { admin };
}
