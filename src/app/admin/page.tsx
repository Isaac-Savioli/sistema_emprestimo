import type { Metadata } from "next";
import Link from "next/link";
import { ChartColumn, History, PackagePlus, Tags } from "lucide-react";
import BotaoSair from "@/components/admin/BotaoSair";
import { exigirAdmin } from "@/lib/sessao";

export const metadata: Metadata = {
    title: "Painel administrativo",
    robots: { index: false, follow: false },
};

export default async function PainelAdmin() {
    const admin = await exigirAdmin("/admin");

    return (
        <main className="hero" aria-labelledby="titulo-principal">
            <div className="container">
                <p className="admin-saudacao">Olá, {admin.nome}</p>
                <h1 id="titulo-principal">Painel Administrativo</h1>

                <p>O que você deseja gerenciar? Escolha uma das opções abaixo para prosseguir.</p>

                <div className="actions">
                    <article className="action-card">
                        <div className="action-card-header">
                            <Tags className="action-icon" size={38} aria-hidden="true" />
                            <h2>Estados dos equipamentos</h2>
                        </div>

                        <p>
                            Crie estados como Em manutenção ou São Rockets e defina se o
                            equipamento nesse estado pode ou não ser emprestado.
                        </p>

                        <Link href="/admin/estados" className="action-button">
                            Gerenciar estados
                        </Link>
                    </article>

                    <article className="action-card">
                        <div className="action-card-header">
                            <PackagePlus className="action-icon" size={40} aria-hidden="true" />
                            <h2>Equipamentos</h2>
                        </div>

                        <p>
                            Cadastre novos notebooks e celulares e altere o estado de cada
                            equipamento já cadastrado.
                        </p>

                        <Link href="/admin/equipamentos" className="action-button">
                            Gerenciar equipamentos
                        </Link>
                    </article>
                </div>

                <div className="admin-rodape">
                    <Link href="/admin/analytics" className="botao botao-secundario">
                        <ChartColumn size={18} aria-hidden="true" />
                        Analytics
                    </Link>
                    <Link href="/gerenciamento-interno" className="botao botao-secundario">
                        <History size={18} aria-hidden="true" />
                        Histórico de empréstimos
                    </Link>
                    <BotaoSair />
                </div>
            </div>
        </main>
    );
}
