"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function Erro({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <main className="pagina pagina-estreita">
            <div className="vazio">
                <h1>Não foi possível carregar</h1>
                <p>Verifique a internet e tente de novo. Se continuar, chame o responsável.</p>
                <div className="acoes acoes-centro">
                    <Link href="/" className="botao botao-secundario">
                        Início
                    </Link>
                    <button type="button" className="botao botao-primario" onClick={() => retry()}>
                        Tentar de novo
                    </button>
                </div>
            </div>
        </main>
    );
}
