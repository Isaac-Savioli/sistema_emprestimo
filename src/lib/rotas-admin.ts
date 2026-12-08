// Constantes da área administrativa sem dependências (usadas também pelo proxy).

/** Prefixo __Host-: o navegador só aceita o cookie via HTTPS, sem Domain e com Path=/. */
export const COOKIE_SESSAO =
    process.env.NODE_ENV === "production" ? "__Host-sessao_admin" : "sessao_admin";

/** Caminhos que exigem login de administrador. */
const DESTINO_PERMITIDO = /^\/(admin|gerenciamento-interno)(\/[\w-]+)*$/;

/**
 * Para onde voltar depois do login. Só aceita páginas internas da área
 * administrativa: "?voltar=https://site-falso.com" ou "//site-falso.com"
 * caem no painel (evita redirecionamento aberto usado em golpes de phishing).
 */
export function destinoSeguro(valor: unknown): string {
    return typeof valor === "string" && DESTINO_PERMITIDO.test(valor) ? valor : "/admin";
}
