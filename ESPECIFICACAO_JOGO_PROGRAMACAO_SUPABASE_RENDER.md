# 📄 Especificação Técnica e Requisitos de Desenvolvimento (PRD)

> **Instrução para o Agente de IA:** Atue como Engenheiro de Software Full-Stack Sênior. Sua tarefa é implementar uma aplicação web multiplayer em tempo real de quiz/jogo de programação baseado em múltipla escolha. Siga estritamente os requisitos, arquitetura, contratos de dados, hospedagem na **Render** e integração com **Supabase** descritos neste documento.

---

## 1. Visão Geral do Sistema

O sistema é um jogo interativo multiplayer em tempo real (estilo *Kahoot!*) focado em desafios de código e resolução de problemas de programação.

### Papéis do Sistema:
1. **Host (Tela Principal / Projetor):** Exibe o QR Code de entrada, PIN da sala, o trecho de código do problema, contagem regressiva, resposta correta ao fim da rodada, placar parcial e ranking final. O Host orienta a partida e não responde às perguntas.
2. **Player (Dispositivo Móvel):** Conecta via leitura do QR Code ou URL com PIN da sala, escolhe um apelido e responde aos desafios escolhendo uma entre 4 opções no smartphone.

---

## 2. Stack Tecnológica Obrigatória

* **Frontend:** React.js (Vite + Tailwind CSS para UI responsiva e otimizada).
* **Backend:** Node.js (Express) com suporte a WebSockets (`socket.io` ou `ws`).
* **Banco de Dados / Storage:** **Supabase (PostgreSQL)** acessado via Prisma ORM ou `@supabase/supabase-js` para gerenciar 1500+ questões.
* **Hospedagem / Deploy:** **Render** (Render Web Service para o Node.js Backend/Sockets e Render Static Site para o React Frontend).
* **Linguagem:** TypeScript (compartilhamento de tipos e interfaces entre frontend e backend).
* **Geração de QR Code:** Biblioteca client-side/server-side (ex: `qrcode.react`).
* **Syntax Highlighting:** Formatação de código com `react-syntax-highlighter` ou `prismjs`.

---

## 3. Infraestrutura de Hospedagem (Render + Supabase)

### 3.1. Configuração do Supabase (Database & ORM)
* **Provedor:** Supabase Cloud (PostgreSQL gerenciado).
* **Conexão:** Utilizar a string de conexão Pooled (`Transaction Mode` port 6543) via Prisma ORM para suportar concorrência de requisições durante os quizzes.
* **Variável de Ambiente:** `DATABASE_URL` contendo as credenciais do Supabase PostgreSQL.

### 3.2. Configuração no Render (`render.yaml` ou Dashboard)

#### A) Backend Node.js (`Web Service`):
* **Environment:** `Node`
* **Build Command:** `npm install && npm run build && npx prisma migrate deploy`
* **Start Command:** `npm run start`
* **Variáveis de Ambiente Recomendadas:**
  * `PORT`: `10000` (ou fornecida dinamicamente pela Render)
  * `DATABASE_URL`: String de conexão do Supabase.
  * `FRONTEND_URL`: URL do cliente hospedado no Render (para configuração de CORS do Socket.io).

#### B) Frontend React (`Static Site`):
* **Build Command:** `npm install && npm run build`
* **Publish Directory:** `dist`
* **Variáveis de Ambiente:**
  * `VITE_BACKEND_URL`: URL do Web Service Node.js no Render (ex: `https://meu-jogo-backend.onrender.com`).

---

## 4. Arquitetura e Fluxo do Jogo (Game Loop)

```
[Host cria Sala com Filtros] ──> [Gera QR Code + PIN] ──> [Jogadores entram no Celular]
                                                                  │
[Fim da Rodada / Placar] <── [Validação backend de respostas] <── [Start da Partida]
```

### Fases do Loop de Jogo:
1. **Lobby:**
   * Host seleciona a categoria, dificuldade e quantidade de perguntas.
   * Host cria a sala. A tela exibe o PIN + QR Code contendo a URL do Frontend hospedado na Render: `https://<render-static-app>/join?room=<ROOM_ID>`.
   * Jogadores leem o QR Code, inserem o apelido e aparecem em tempo real na tela do Host.
2. **Question Phase:**
   * Host exibe o enunciado, a linguagem, o trecho de código e as 4 alternativas ($A, B, C, D$).
   * Disparo do timer regressivo de $N$ segundos (definido individualmente por pergunta).
   * O smartphone do Player exibe 4 botões de resposta grandes e coloridos ($A, B, C, D$).
3. **Answer Reveal:**
   * Ao zerar o tempo (ou quando todos responderem), o Host exibe a alternativa correta, a explicação pedagógica e a distribuição percentual de respostas.
4. **Leaderboard:**
   * Exibição do ranking parcial com pontuação acumulada (calculada por acerto + velocidade).
5. **Game Over:**
   * Pódio final destacando os 3 melhores colocados.

---

## 5. Requisitos Funcionais Detalhados

### 5.1. Tela do Host (`/host`)
* Seleção de Quiz por Categoria (ex: *JavaScript, Python, SQL, Estruturas de Dados*) e Dificuldade (*Iniciante, Intermediário, Avançado*).
* Definição da quantidade de questões por partida (ex: 5, 10, 15 ou 20 sorteadas aleatoriamente do Supabase).
* Exibição destacada do QR Code e PIN da sala.
* Contador de jogadores conectados em tempo real via WebSocket.
* Botão "Iniciar Jogo".
* Renderização de código com syntax highlighting e letras legíveis para projeção.
* Barra de progresso visual e timer contínuo.

### 5.2. Tela do Player (`/join` e `/play`)
* Input para PIN da sala (preenchido automaticamente via parâmetro de URL do QR Code) e `Nickname`.
* Layout *Mobile-First* otimizado para toque (sem necessidade de rolagem de tela).
* Botões de resposta grandes e bem distintos ($A, B, C, D$).
* Feedback instantâneo após a seleção (estado: "Aguardando término da rodada").
* Exibição de pontuação ganha na rodada e feedback visual (Correto / Incorreto).

### 5.3. Regra de Pontuação

$$\text{Pontuação} = \text{Base} \times \left(1 - \frac{\text{Tempo Decorrido}}{\text{Tempo Total}} \times 0.5\right)$$

* **Resposta Correta:** 1000 pontos base + bônus de velocidade.
* **Resposta Incorreta / Tempo Esgotado:** 0 pontos.

---

## 6. Módulo de Banco de Dados e Gerenciamento de Perguntas (Supabase / Prisma)

### 6.1. Schema Prisma (`prisma/schema.prisma`)

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

generator client {
  provider = "prisma-client-js"
}

model Category {
  id        String     @id @default(uuid())
  name      String
  slug      String     @unique
  questions Question[]
}

model Question {
  id                 String   @id @default(uuid())
  title              String
  codeSnippet        String?
  language           String?
  difficulty         Difficulty
  options            String[] // PostgreSQL String Array
  correctOptionIndex Int
  timeLimitSeconds   Int      @default(20)
  explanation        String?
  categoryId         String
  category           Category @relation(fields: [categoryId], references: [id])
}

enum Difficulty {
  EASY
  MEDIUM
  HARD
}
```

---

## 7. Geração Automática de 1500 Questões para Supabase (Seeding)

### 7.1. Script de Seeding CLI (`scripts/generate-questions.ts`)
Desenvolva um script executável via CLI (`npm run generate-questions`) que utiliza a API da LLM (OpenAI, Anthropic ou Gemini) com **Structured Outputs (JSON Schema)** para gerar as 1500 questões em lotes de **25 a 50 questões por requisição** e gravá-las diretamente na instância PostgreSQL do Supabase via Prisma Client.

### 7.2. Matriz de Distribuição das 1500 Questões:

| Categoria / Linguagem | Iniciante | Intermediário | Avançado | Total |
| :--- | :---: | :---: | :---: | :---: |
| **JavaScript / TypeScript** | 100 | 150 | 100 | **350** |
| **Python** | 100 | 150 | 100 | **350** |
| **HTML / CSS & Web** | 100 | 100 | 50 | **250** |
| **SQL & Banco de Dados** | 50 | 100 | 50 | **200** |
| **Estruturas de Dados e Algoritmos** | 50 | 120 | 80 | **250** |
| **Lógica & Pegadinhas de Código** | 30 | 40 | 30 | **100** |
| **TOTAL** | | | | **1500** |

### 7.3. System Prompt para a IA Geradora

```text
Você é um especialista em educação de programação e autor de questões técnicas.
Sua tarefa é gerar um array de questões de múltipla escolha focadas em leitura e interpretação de código.

REGRAS RÍGIDAS:
1. O código no 'codeSnippet' deve ser sintaticamente correto na linguagem especificada (a menos que a pergunta seja expressamente sobre identificar um erro de sintaxe).
2. Forneça EXATAMENTE 4 opções de resposta. Apenas UMA opção deve ser correta.
3. As opções incorretas (distratores) devem representar erros reais e comuns de iniciantes (ex: mutabilidade, coerção de tipos, escopo, erros de índice off-by-one).
4. O campo 'explanation' deve ser sucinto, explicando por que a opção correta está certa e qual era a pegadinha do código.
5. Formate o código do 'codeSnippet' de forma legível e bem indentada.
```

---

## 8. Contrato da API e Eventos WebSockets

### 8.1. Eventos Client ➔ Server
* `get_categories()`: Host busca lista de categorias cadastradas no Supabase.
* `create_room({ categoryId, difficulty, questionCount })`: Host cria sala consultando questões aleatórias do banco PostgreSQL.
* `join_room({ roomCode, nickname })`: Player solicita entrada na sala.
* `start_game({ roomCode })`: Host inicia a partida.
* `submit_answer({ roomCode, optionIndex, timeSpent })`: Player envia resposta.
* `next_question({ roomCode })`: Host avança para a próxima pergunta/fase.

### 8.2. Eventos Server ➔ Client
* `room_created({ roomCode })`: Retorna o código da sala gerado ao Host.
* `player_joined({ players })`: Notifica sobre novos jogadores conectados na sala.
* `game_started({ currentQuestion })`: Notifica o início e entrega a questão à tela do Host.
* `timer_tick({ remainingSeconds })`: Sincronização periódica do tempo.
* `question_ended({ correctAnswerIndex, explanation, leaderboard })`: Encerra a rodada e envia os resultados.
* `error({ message })`: Trativa de erros (ex: sala cheia, PIN inválido, apelido duplicado).

---

## 9. Estrutura de Arquivos do Repositório

```text
/
├── client/                 # React Frontend (Vite + Tailwind CSS)
│   ├── src/
│   │   ├── components/     # UI Components (CodeBlock, Timer, QRViewer, PlayerButtons)
│   │   ├── pages/          # HostPage, PlayerJoin, PlayerGame, Leaderboard
│   │   ├── context/        # SocketContext / GameContext
│   │   └── types/          # Shared interfaces
├── server/                 # Node.js Backend (Express + WebSockets)
│   ├── prisma/
│   │   └── schema.prisma   # Schema PostgreSQL / Supabase
│   ├── scripts/            # Script de geração em lote de 1500 questões (generate-questions.ts)
│   ├── src/
│   │   ├── game/           # GameState Manager, Room Controller
│   │   ├── sockets/        # Handlers de eventos WebSocket (Socket.io)
│   │   ├── services/       # QuestionService (Consultas Prisma / Supabase)
│   │   └── index.ts        # Entry point do servidor Express/Socket.io
├── render.yaml             # Arquivo Blueprint para deploy automatizado na Render
└── seed-mock.json          # 50 questões de backup estático
```

---

## 10. Critérios de Aceite e Trativas de Bordas

1. **CORS & Sockets na Render:** O backend Express/Socket.io deve configurar os cabeçalhos de CORS aceitando explicitamente a origem do frontend hospedado na Render.
2. **Tratamento de Cold Start na Render:** No plano gratuito do Render, o backend pode dormir após inatividade. O cliente deve exibir um indicador visual amigável ("Conectando ao servidor...") se o Socket demorar a conectar na abertura inicial.
3. **Reconexão de Jogadores:** Se o jogador perder a conexão no celular (troca de aba/rede), o backend deve permitir a reconexão mantendo seu histórico e pontuação na sala ativa.
4. **Respostas Únicas e Validação:** Validação estrita do timer no backend para evitar que respostas atrasadas sejam pontuadas.
5. **Responsividade:** Interface do Host otimizada para projetores (1080p+) e interface do Player estritamente *mobile-first*.
