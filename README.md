# SGEA – Sistema de Gerenciamento de Eventos Acadêmicos (Versão Alfa, 2ª entrega)

Front-end em HTML + CSS + JavaScript puro (MVC) e servidor Node.js com banco de dados SQLite.

## Como executar
1. Instale o Node.js 18 ou superior.
2. Na pasta do projeto: `npm install` e depois `npm start`.
3. Acesse http://localhost:3000

O arquivo `sgea.db` é criado na primeira execução, já com dados de demonstração. Para zerar o banco, pare o servidor e apague `sgea.db`.

## Estrutura
- `server.js` – API REST e banco SQLite (tabelas: users, events, enrollments, registrants, sessions). Senhas com hash (scrypt) e sessão por token.
- `public/index.html`, `public/css/styles.css` – página e style guide (tokens, contraste).
- `public/js/model.js` (cache do estado), `api.js` (comunicação com o servidor), `controller.js` (validações e regras), `views.js` (telas), `app.js` (rotas, menu, temporizador).

## Funcionalidades
- Cadastro e login com banco de dados, erros inline nos campos e bloqueio após 3 tentativas.
- Organizador cadastra novos eventos (somente datas futuras, validado também no servidor).
- Inscrição encerrada quando o evento começa; check-in somente no dia do evento, feito pelo organizador.
- Inscrição paga com status Pendente, temporizador de 15 min e código Pix com botão de copiar.

## Contas de teste
`ana@uepb.edu.br` (Participante) e `org@uepb.edu.br` (Organizador), senha `123456`.
