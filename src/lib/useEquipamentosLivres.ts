import { useState } from "react";
import { NOMES_TIPO, type EquipamentoDisponivel, type TipoEquipamento } from "@/lib/tipos";

/**
 * Equipamentos livres de um tipo, buscados na hora (a lista muda o tempo
 * todo). Usado pelos modais de troca e de adicionar ao empréstimo.
 * `livres` é null enquanto carrega; em caso de falha vira [] e `aoErrar`
 * recebe a mensagem para mostrar.
 */
export function useEquipamentosLivres(tipo: TipoEquipamento, aoErrar: (mensagem: string) => void) {
    const [livres, setLivres] = useState<EquipamentoDisponivel[] | null>(null);

    async function carregarLivres() {
        setLivres(null);
        try {
            const response = await fetch(`/api/equipamentos?tipo=${tipo}`, { cache: "no-store" });
            const dados = await response.json().catch(() => null);
            if (!response.ok || !Array.isArray(dados)) {
                aoErrar(dados?.erro || `Não foi possível buscar os ${NOMES_TIPO[tipo].plural.toLowerCase()} livres.`);
                setLivres([]);
                return;
            }
            setLivres((dados as EquipamentoDisponivel[]).filter((item) => item.disponivel));
        } catch {
            aoErrar("Sem conexão com o servidor. Tente de novo.");
            setLivres([]);
        }
    }

    return { livres, carregarLivres };
}
