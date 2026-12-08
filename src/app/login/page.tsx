import type { Metadata } from "next";
import { redirect } from "next/navigation";
import FormLogin from "@/components/admin/FormLogin";
import { destinoSeguro } from "@/lib/rotas-admin";
import { obterAdmin } from "@/lib/sessao";

export const metadata: Metadata = {
    title: "Entrar",
    robots: { index: false, follow: false },
};

type Props = {
    searchParams: Promise<{ voltar?: string | string[] }>;
};

export default async function Login({ searchParams }: Props) {
    const destino = destinoSeguro((await searchParams).voltar);

    // Já está logado: não faz sentido mostrar o formulário de novo.
    if (await obterAdmin()) redirect(destino);

    return (
        <main className="pagina pagina-centro">
            <FormLogin destino={destino} />
        </main>
    );
}
