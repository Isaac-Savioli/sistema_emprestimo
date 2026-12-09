# Sistema de Empréstimo Escolar

Sistema web desenvolvido para facilitar o **controle de empréstimos de notebooks no ambiente escolar**.

## 🚀 Funcionalidades

* Registrar novos empréstimos
* Informar o professor responsável
* Registrar os notebooks emprestados
* Visualizar empréstimos registrados
* Identificar cada empréstimo por ID
* Devolver só parte dos equipamentos de um empréstimo (o restante continua em andamento)
* Trocar um ou mais equipamentos de um empréstimo já feito, inclusive pegando de volta um que já foi dele (ex.: devolvido para carregar)
* Adicionar mais equipamentos a um empréstimo em andamento
* Histórico item a item: o que foi devolvido, quando, cada troca e cada equipamento adicionado
* Histórico do painel admin atualizado sozinho a cada nova alteração
* Página 404 personalizada
* Popups de carregamento e sucesso

## 🛠️ Tecnologias

* Next.js
* React
* TypeScript
* Tailwind CSS
* PostgreSQL
* Node.js

## 📁 Estrutura

```text
app/
├── api/
├── emprestar/
├── emprestimos/
├── not-found.tsx
└── page.tsx
```

## ⚙️ Instalação

Clone o repositório:

```bash
git clone URL_DO_REPOSITORIO
```

Entre na pasta:

```bash
cd sistema-emprestimo-escolar
```

Instale as dependências:

```bash
npm install
```

Configure as variáveis de ambiente necessárias no arquivo `.env.local`.

Execute o projeto:

```bash
npm run dev
```

Acesse:

```text
http://localhost:3000
```

## 🔐 Painel administrativo

O painel fica em `/admin` (o histórico continua em `/gerenciamento-interno`), e só entra quem fizer login como administrador.

Prepare o banco (só precisa rodar uma vez, e pode repetir sem problema):

```bash
npm run db:migrar
```

Crie um administrador. Se o e-mail já existir, o comando troca a senha e desconecta as sessões abertas:

```bash
npm run admin:criar
```

Não dá para criar administrador pela tela de login: o único jeito é esse comando.

## 🌐 Deploy

O projeto está preparado para ser hospedado na **Vercel**, utilizando um banco de dados PostgreSQL hospedado externamente.

## 👨‍💻 Desenvolvedor

**Isaac Savioli**

Projeto desenvolvido para uso no ambiente escolar e como aplicação prática de desenvolvimento web.
