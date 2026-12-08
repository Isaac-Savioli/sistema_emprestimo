import "server-only";

import { cache } from "react";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { COOKIE_SESSAO } from "@/lib/rotas-admin";

// Sessões de administrador guardadas no banco.
//
// O cookie carrega um token aleatório de 256 bits; o banco guarda só o
// SHA-256 dele. Assim:
//   - não há nada para "editar" no cookie (não é um JSON com role=admin);
//   - logout e troca de senha invalidam a sessão na hora;
//   - um vazamento do banco não entrega sessões válidas.

const PRODUCAO = process.env.NODE_ENV === "production";

const DURACAO_MS = 8 * 60 * 60 * 1000; // um turno de trabalho

export type Admin = { id: number; nome: string; email: string };

function hashToken(token: string) {
    return createHash("sha256").update(token).digest();
}

export async function criarSessao(adminId: number) {
    const token = randomBytes(32).toString("base64url");
    const expiraEm = new Date(Date.now() + DURACAO_MS);

    await db.query(
        `WITH limpeza AS (DELETE FROM sessoes_admin WHERE expira_em < NOW())
         INSERT INTO sessoes_admin (token_hash, admin_id, expira_em) VALUES ($1, $2, $3)`,
        [hashToken(token), adminId, expiraEm]
    );

    (await cookies()).set(COOKIE_SESSAO, token, {
        httpOnly: true, // JavaScript da página não consegue ler (protege contra XSS)
        secure: PRODUCAO,
        sameSite: "lax", // não é enviado em POST vindo de outro site (CSRF)
        path: "/",
        expires: expiraEm,
    });
}

export async function encerrarSessao() {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_SESSAO)?.value;
    if (token) {
        await db.query("DELETE FROM sessoes_admin WHERE token_hash = $1", [hashToken(token)]);
    }
    cookieStore.delete(COOKIE_SESSAO);
}

/**
 * Admin da sessão atual, ou null. Memorizado por requisição (React cache),
 * então várias chamadas na mesma renderização fazem só uma consulta.
 */
export const obterAdmin = cache(async (): Promise<Admin | null> => {
    const token = (await cookies()).get(COOKIE_SESSAO)?.value;
    // Tokens gerados aqui têm sempre 43 caracteres base64url.
    if (!token || !/^[\w-]{43}$/.test(token)) return null;

    const { rows } = await db.query<Admin>(
        `SELECT a.id, a.nome, a.email
         FROM sessoes_admin s
         JOIN administradores a ON a.id = s.admin_id
         WHERE s.token_hash = $1 AND s.expira_em > NOW()`,
        [hashToken(token)]
    );
    return rows[0] ?? null;
});

/** Para páginas: sem sessão válida, manda para o login (e volta depois). */
export async function exigirAdmin(voltarPara: string): Promise<Admin> {
    const admin = await obterAdmin();
    if (!admin) redirect(`/login?voltar=${encodeURIComponent(voltarPara)}`);
    return admin;
}
