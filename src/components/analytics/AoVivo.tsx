"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

const INTERVALO_MS = 30_000;

const HORA = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});

type Props = {
    /** Versão do histórico quando os números foram calculados (ver versaoHistorico). */
    versao: string;
    /** ISO 8601 de quando os números foram calculados. */
    atualizadoEm: string;
};

/**
 * Mantém os números em dia sozinho: pergunta a versão do histórico (barata)
 * de tempos em tempos e ao voltar para a aba; só recalcula a página quando
 * houve empréstimo, devolução, troca ou exclusão.
 */
export default function AoVivo({ versao, atualizadoEm }: Props) {
    const router = useRouter();
    const versaoAtual = useRef(versao);

    useEffect(() => {
        versaoAtual.current = versao;
    }, [versao]);

    useEffect(() => {
        let verificando = false;

        async function verificar() {
            if (verificando || document.visibilityState !== "visible") return;
            verificando = true;
            try {
                const resposta = await fetch("/api/historico/versao", { cache: "no-store" });
                if (!resposta.ok) return;
                const { versao: nova } = (await resposta.json()) as { versao?: string };
                if (nova && nova !== versaoAtual.current) {
                    versaoAtual.current = nova;
                    router.refresh();
                }
            } catch {
                // Sem conexão agora: tenta de novo na próxima verificação.
            } finally {
                verificando = false;
            }
        }

        function aoVoltarParaAba() {
            if (document.visibilityState === "visible") verificar();
        }

        const intervalo = setInterval(verificar, INTERVALO_MS);
        document.addEventListener("visibilitychange", aoVoltarParaAba);
        window.addEventListener("focus", aoVoltarParaAba);
        return () => {
            clearInterval(intervalo);
            document.removeEventListener("visibilitychange", aoVoltarParaAba);
            window.removeEventListener("focus", aoVoltarParaAba);
        };
    }, [router]);

    return (
        <span
            className="an-pilula an-ao-vivo"
            tabIndex={0}
            data-dica="Atualiza sozinho a cada 30 segundos quando há empréstimo, devolução, troca ou exclusão."
        >
            <i aria-hidden="true" />
            Atualizado {HORA.format(new Date(atualizadoEm))}
        </span>
    );
}
