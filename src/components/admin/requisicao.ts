/**
 * Chamada às rotas /api/admin. Devolve a mensagem de erro ou null se deu certo.
 * Sessão expirada (401) leva de volta ao login.
 */
export async function requisicao(
    url: string,
    metodo: "POST" | "PATCH" | "DELETE",
    corpo?: unknown
): Promise<string | null> {
    try {
        const response = await fetch(url, {
            method: metodo,
            headers: corpo === undefined ? undefined : { "Content-Type": "application/json" },
            body: corpo === undefined ? undefined : JSON.stringify(corpo),
        });
        if (response.ok) return null;

        if (response.status === 401) {
            window.location.assign(`/login?voltar=${encodeURIComponent(window.location.pathname)}`);
            return "Sua sessão expirou. Entre novamente.";
        }
        const dados = await response.json().catch(() => ({}));
        return dados.erro || "Algo deu errado. Tente de novo.";
    } catch {
        return "Sem conexão com o servidor. Tente de novo.";
    }
}
