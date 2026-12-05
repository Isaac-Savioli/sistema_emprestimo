import Link from "next/link";
import { ArrowRight, PackageCheck, PackagePlus } from "lucide-react";

const OPCOES = [
    {
        href: "/emprestar",
        titulo: "Emprestar",
        texto: "O professor vai levar notebooks ou celulares.",
        Icone: PackagePlus,
    },
    {
        href: "/emprestimos",
        titulo: "Devolver",
        texto: "O professor está trazendo os equipamentos de volta.",
        Icone: PackageCheck,
    },
];

export default function Inicio() {
    return (
        <main className="pagina pagina-estreita inicio">
            <header className="pagina-topo">
                <h1>O que você vai fazer?</h1>
                <p>Toque em uma das opções.</p>
            </header>

            <div className="opcoes">
                {OPCOES.map(({ href, titulo, texto, Icone }) => (
                    <Link key={href} href={href} className="cartao opcao">
                        <span className="opcao-icone" aria-hidden="true">
                            <Icone size={28} />
                        </span>
                        <span className="opcao-textos">
                            <span className="opcao-titulo">{titulo}</span>
                            <span className="opcao-texto">{texto}</span>
                        </span>
                        <ArrowRight className="opcao-seta" size={22} aria-hidden="true" />
                    </Link>
                ))}
            </div>
        </main>
    );
}
