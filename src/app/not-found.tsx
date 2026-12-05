import Link from "next/link";

export default function NotFound() {
    return (
        <main className="pagina pagina-estreita">
            <div className="vazio">
                <p className="vazio-codigo">404</p>
                <h1>Página não encontrada</h1>
                <p>O endereço pode estar errado ou o empréstimo foi excluído.</p>
                <Link href="/" className="botao botao-primario">
                    Voltar para o início
                </Link>
            </div>
        </main>
    );
}
