"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export default function BotaoSair() {
    const router = useRouter();
    const [saindo, setSaindo] = useState(false);

    async function sair() {
        setSaindo(true);
        try {
            await fetch("/api/auth/logout", { method: "POST" });
        } finally {
            router.replace("/login");
            router.refresh();
        }
    }

    return (
        <button type="button" className="botao botao-secundario" onClick={sair} disabled={saindo}>
            <LogOut size={18} aria-hidden="true" />
            {saindo ? "Saindo…" : "Sair"}
        </button>
    );
}
