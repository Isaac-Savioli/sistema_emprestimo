import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { erro, lerJson, origemValida } from "@/lib/api";
import { criarSessao } from "@/lib/sessao";
import { conferirSenha, hashParaEmailInexistente, SENHA_MAXIMA } from "@/lib/senha";

// Limites contra tentativa e erro de senhas (janela de 15 minutos).
const MAX_FALHAS_POR_EMAIL = 5;
const MAX_FALHAS_POR_IP = 20;

const EMAIL_VALIDO = /^[^\s@]{1,64}@[^\s@]{1,185}$/;
const MENSAGEM_FALHA = "E-mail ou senha incorretos.";

function ipDoCliente(request: Request) {
    // Na Vercel, x-real-ip / x-forwarded-for são preenchidos pela própria plataforma.
    const ip =
        request.headers.get("x-real-ip") ??
        request.headers.get("x-forwarded-for")?.split(",")[0] ??
        "desconhecido";
    return ip.trim().slice(0, 64);
}

export async function POST(request: Request) {
    if (!origemValida(request)) return erro("Requisição não permitida.", 403);

    // Só lemos "email" e "senha". Campos extras ("admin": true, "role"...)
    // são ignorados: não existe nada no corpo que dê permissão.
    const corpo = await lerJson(request);
    const email = typeof corpo?.email === "string" ? corpo.email.trim().toLowerCase() : "";
    const senha = typeof corpo?.senha === "string" ? corpo.senha : "";

    if (!EMAIL_VALIDO.test(email) || !senha || senha.length > SENHA_MAXIMA) {
        return erro("Informe e-mail e senha.", 400);
    }

    const chaveEmail = `email:${email}`;
    const chaveIp = `ip:${ipDoCliente(request)}`;

    try {
        // Uma ida ao banco: tentativas recentes + dados do admin (se existir).
        const { rows } = await db.query<{
            falhas_email: number;
            falhas_ip: number;
            id: number | null;
            senha_hash: string | null;
        }>(
            `SELECT
                 (SELECT COUNT(*) FROM tentativas_login
                  WHERE chave = $1 AND criada_em > NOW() - INTERVAL '15 minutes')::int AS falhas_email,
                 (SELECT COUNT(*) FROM tentativas_login
                  WHERE chave = $2 AND criada_em > NOW() - INTERVAL '15 minutes')::int AS falhas_ip,
                 a.id, a.senha_hash
             FROM (SELECT 1) AS x
             LEFT JOIN administradores a ON a.email = $3`,
            [chaveEmail, chaveIp, email]
        );
        const { falhas_email, falhas_ip, id, senha_hash } = rows[0];

        if (falhas_email >= MAX_FALHAS_POR_EMAIL || falhas_ip >= MAX_FALHAS_POR_IP) {
            return erro("Muitas tentativas. Aguarde 15 minutos e tente de novo.", 429);
        }

        // Mesmo sem admin com esse e-mail, calcula um hash: a resposta leva o
        // mesmo tempo e não dá para descobrir quais e-mails existem.
        const senhaOk = await conferirSenha(senha, senha_hash ?? (await hashParaEmailInexistente()));

        if (!id || !senhaOk) {
            await db.query(
                `WITH limpeza AS (DELETE FROM tentativas_login WHERE criada_em < NOW() - INTERVAL '1 day')
                 INSERT INTO tentativas_login (chave) VALUES ($1), ($2)`,
                [chaveEmail, chaveIp]
            );
            return erro(MENSAGEM_FALHA, 401);
        }

        await db.query(
            `WITH limpeza AS (DELETE FROM tentativas_login WHERE chave = $2)
             UPDATE administradores SET ultimo_login = NOW() WHERE id = $1`,
            [id, chaveEmail]
        );
        await criarSessao(id);

        return NextResponse.json({ sucesso: true });
    } catch (error) {
        console.error("ERRO NO LOGIN:", error);
        return erro("Não foi possível entrar agora. Tente de novo.", 500);
    }
}
