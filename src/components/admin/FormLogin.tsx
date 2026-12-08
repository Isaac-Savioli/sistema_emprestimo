"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";

type Props = {
    /** Já validado no servidor (só páginas da área administrativa). */
    destino: string;
};

export default function FormLogin({ destino }: Props) {
    const router = useRouter();
    const [email, setEmail] = useState("");
    const [senha, setSenha] = useState("");
    const [mostrarSenha, setMostrarSenha] = useState(false);
    const [erro, setErro] = useState("");
    const [enviando, setEnviando] = useState(false);

    async function entrar(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (enviando) return;

        if (!email.trim() || !senha) {
            setErro("Preencha e-mail e senha.");
            return;
        }

        setEnviando(true);
        setErro("");

        try {
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: email.trim(), senha }),
            });

            if (!response.ok) {
                const dados = await response.json().catch(() => ({}));
                setErro(dados.erro || "Não foi possível entrar.");
                setSenha("");
                return;
            }

            router.replace(destino);
            router.refresh();
        } catch {
            setErro("Sem conexão com o servidor. Tente de novo.");
        } finally {
            setEnviando(false);
        }
    }

    return (
        <form className="cartao formulario login" onSubmit={entrar} noValidate>
            <span className="login-icone" aria-hidden="true">
                <LockKeyhole size={26} />
            </span>
            <h1>Área administrativa</h1>
            <p className="texto-suave login-texto">Entre com seu e-mail e senha de administrador.</p>

            <div className="campo">
                <label htmlFor="email">E-mail</label>
                <input
                    id="email"
                    type="email"
                    autoComplete="username"
                    inputMode="email"
                    maxLength={254}
                    value={email}
                    onChange={(event) => {
                        setEmail(event.target.value);
                        setErro("");
                    }}
                    autoFocus
                />
            </div>

            <div className="campo">
                <label htmlFor="senha">Senha</label>
                <div className="campo-senha">
                    <input
                        id="senha"
                        type={mostrarSenha ? "text" : "password"}
                        autoComplete="current-password"
                        maxLength={128}
                        value={senha}
                        onChange={(event) => {
                            setSenha(event.target.value);
                            setErro("");
                        }}
                    />
                    <button
                        type="button"
                        className="campo-senha-botao"
                        onClick={() => setMostrarSenha((atual) => !atual)}
                        aria-label={mostrarSenha ? "Esconder senha" : "Mostrar senha"}
                        aria-pressed={mostrarSenha}
                    >
                        {mostrarSenha ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                    </button>
                </div>
            </div>

            {erro && (
                <p className="aviso aviso-erro" role="alert">
                    {erro}
                </p>
            )}

            <button type="submit" className="botao botao-primario botao-grande login-botao" disabled={enviando}>
                {enviando ? "Entrando…" : "Entrar"}
            </button>
        </form>
    );
}
