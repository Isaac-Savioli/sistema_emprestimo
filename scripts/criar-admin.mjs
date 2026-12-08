// Cria um administrador (ou troca a senha de um que já existe).
// Uso: npm run admin:criar
//
// É a ÚNICA forma de criar um admin: a tela de login não tem cadastro,
// então ninguém consegue se promover a admin pela interface.

import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import pg from "pg";
import { gerarHashSenha, SENHA_MAXIMA, SENHA_MINIMA } from "../src/lib/senha.ts";

if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL não definida. Confira o arquivo .env.local.");
    process.exit(1);
}

const EMAIL_VALIDO = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,185}\.[a-z]{2,}$/i;
const NOME_VALIDO = /^[\p{L}\s.'-]{2,80}$/u;

const leitor = createInterface({ input: stdin, output: stdout });

/** Lê a senha sem mostrar o que é digitado. */
function perguntarSenha(pergunta) {
    return new Promise((resolve) => {
        const escreverOriginal = leitor._writeToOutput?.bind(leitor);
        leitor.question(pergunta).then((resposta) => {
            leitor._writeToOutput = escreverOriginal;
            stdout.write("\n");
            resolve(resposta);
        });
        leitor._writeToOutput = () => {};
    });
}

try {
    const nome = (await leitor.question("Nome do administrador: ")).trim().replace(/\s+/g, " ");
    if (!NOME_VALIDO.test(nome)) throw new Error("Nome inválido (use apenas letras, 2 a 80 caracteres).");

    const email = (await leitor.question("E-mail: ")).trim().toLowerCase();
    if (!EMAIL_VALIDO.test(email) || email.length > 254) throw new Error("E-mail inválido.");

    const senha = await perguntarSenha(`Senha (mínimo ${SENHA_MINIMA} caracteres): `);
    if (senha.length < SENHA_MINIMA || senha.length > SENHA_MAXIMA) {
        throw new Error(`A senha deve ter entre ${SENHA_MINIMA} e ${SENHA_MAXIMA} caracteres.`);
    }
    const confirmacao = await perguntarSenha("Repita a senha: ");
    if (senha !== confirmacao) throw new Error("As senhas não conferem.");

    const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await cliente.connect();
    try {
        const { rows } = await cliente.query(
            `INSERT INTO administradores (nome, email, senha_hash)
             VALUES ($1, $2, $3)
             ON CONFLICT (email) DO UPDATE SET nome = EXCLUDED.nome, senha_hash = EXCLUDED.senha_hash
             RETURNING (xmax = 0) AS criado, id`,
            [nome, email, await gerarHashSenha(senha)]
        );
        // Troca de senha derruba as sessões abertas com a senha antiga.
        if (!rows[0].criado) {
            await cliente.query("DELETE FROM sessoes_admin WHERE admin_id = $1", [rows[0].id]);
        }
        console.log(rows[0].criado ? `✔ Administrador ${email} criado.` : `✔ Senha de ${email} atualizada.`);
    } finally {
        await cliente.end();
    }
} catch (erro) {
    console.error(`✘ ${erro.message}`);
    process.exitCode = 1;
} finally {
    leitor.close();
}
