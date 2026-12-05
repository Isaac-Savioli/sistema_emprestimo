type LoadingProps = {
    mensagem?: string;
};

export default function Loading({ mensagem = "Carregando…" }: LoadingProps) {
    return (
        <div className="carregando" role="status">
            <span className="spinner" aria-hidden="true" />
            <p>{mensagem}</p>
        </div>
    );
}
