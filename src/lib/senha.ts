import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

// Hash de senha com scrypt (embutido no Node, sem dependências).
// Formato salvo no banco: scrypt$N$r$p$salt$hash  (salt e hash em base64)
//
// Este arquivo é usado pelo app e também pelo script scripts/criar-admin.mjs,
// por isso não importa nada do Next.

const PARAMETROS = { N: 2 ** 15, r: 8, p: 1 };
const TAMANHO_CHAVE = 64;
// N=2^15 com r=8 usa 32 MiB; o limite padrão do Node é exatamente 32 MiB.
const MEMORIA_MAXIMA = 64 * 1024 * 1024;

export const SENHA_MINIMA = 10;
export const SENHA_MAXIMA = 128;

function derivar(senha: string, salt: Buffer, opcoes: ScryptOptions): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        scrypt(senha.normalize("NFKC"), salt, TAMANHO_CHAVE, { ...opcoes, maxmem: MEMORIA_MAXIMA }, (erro, chave) =>
            erro ? reject(erro) : resolve(chave)
        );
    });
}

export async function gerarHashSenha(senha: string): Promise<string> {
    const salt = randomBytes(16);
    const hash = await derivar(senha, salt, PARAMETROS);
    const { N, r, p } = PARAMETROS;
    return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function conferirSenha(senha: string, salvo: string): Promise<boolean> {
    const partes = salvo.split("$");
    if (partes.length !== 6 || partes[0] !== "scrypt") return false;

    const [N, r, p] = partes.slice(1, 4).map(Number);
    const salt = Buffer.from(partes[4], "base64");
    const esperado = Buffer.from(partes[5], "base64");
    // Recusa parâmetros absurdos vindos de um registro adulterado.
    if (![N, r, p].every(Number.isInteger) || N > 2 ** 17 || r > 16 || p > 4) return false;

    const calculado = await derivar(senha, salt, { N, r, p });
    return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

/** Hash de uma senha aleatória: usado quando o e-mail não existe, para que a
 *  resposta demore o mesmo tempo e não revele quais e-mails são de admins. */
let hashFalso: Promise<string> | undefined;
export function hashParaEmailInexistente() {
    hashFalso ??= gerarHashSenha(randomBytes(32).toString("hex"));
    return hashFalso;
}
