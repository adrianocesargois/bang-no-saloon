# Bang! no Saloon

Jogo de cartas de faroeste multiplayer, em tempo real, pelo navegador (celular ou computador). É uma recriação não oficial feita por fãs, inspirada em **BANG!**, de Emiliano Sciarra. Os personagens, as ilustrações e os textos são originais. As regras e a composição do baralho seguem o jogo base (80 cartas, 16 habilidades, 4 a 8 jogadores).

## Como funciona

```
Navegador (React)  ⇄  Socket.IO  ⇄  Servidor Node (autoritativo)
   só recebe a SUA visão              guarda o estado completo,
   envia intenções ("jogar carta X")  valida e aplica as regras
```

- **O servidor é a única fonte da verdade.** O navegador só envia intenções ("jogar a carta X no jogador Y"). O motor de regras confere tudo: se é o seu turno, se você tem a carta, o alcance, os limites, os alvos válidos.
- **Informação secreta não sai do servidor.** Cada jogador recebe uma visão montada só para ele (`shared/engine/view.ts`), com a própria mão, o próprio papel, o Xerife revelado e os papéis dos eliminados. As mãos alheias chegam só como contagem. O baralho chega só como contagem. As 3 cartas da Peneira (Kip Callahan) vão só para ele. Os ids de carta não aparecem no registro, para ninguém rastrear cartas entre mãos.
- **A aleatoriedade é do servidor** (embaralhar, "sacar!", carta tirada da mão ao acaso), usando `crypto.getRandomValues`.
- **Persistência:** cada sala é gravada em `data/rooms/<código>.json`. Se o servidor reiniciar, as salas e partidas voltam do disco.
- **Reconexão:** ao entrar, cada jogador recebe um token secreto guardado no `localStorage`. Se fechar a aba, perder a internet, atualizar a página ou minimizar o app, ele volta automaticamente para a mesma cadeira, com o mesmo papel, personagem e cartas. Os outros veem o indicador "off" enquanto ele estiver fora.
- **Jogador ausente não trava a mesa:** se a vez for de alguém desconectado, o servidor espera 40 s e faz a jogada padrão (leva o tiro, compra do baralho, encerra o turno).

### Estrutura

```
shared/              código usado pelo servidor e pelo cliente
  cards.ts           as 22 cartas e o baralho de 80 (naipe e valor de cada uma)
  characters.ts      os 16 personagens originais e suas habilidades
  roles.ts           papéis e distribuição oficial por número de jogadores
  protocol.ts        tipos das mensagens cliente ↔ servidor
  engine/engine.ts   MOTOR DE REGRAS (turnos, efeitos, dano, mortes, vitória)
  engine/view.ts     monta a visão filtrada de cada jogador
server/
  index.ts           HTTP + Socket.IO, sessões, limites de taxa
  rooms.ts           salas, lobby, início/reinício, timers de ação, limpeza
  persistence.ts     gravação atômica em JSON
client/src/
  screens/           Início, Lobby
  game/              Mesa, assentos, decisões, efeitos, tela final
  components/        Carta, chat, vidas, modais
  art/               retratos e ilustrações das cartas em SVG
  audio.ts           sons e música de saloon sintetizados (Web Audio)
tests/
  engine.test.ts     27 cenários de regras
  simulate.ts        milhares de partidas aleatórias checando invariantes e vazamentos
  socket.test.ts     partida real com 5 clientes Socket.IO, incluindo reconexão
  screens.ts         capturas de tela com navegador real (opcional)
```

## Rodar no seu computador

Requisito: **Node.js 20 ou mais novo** ([nodejs.org](https://nodejs.org)).

```bash
npm install
npm run dev
```

Abra **http://localhost:5173**. Para testar sozinho, abra várias janelas anônimas (cada uma é um jogador). Para os amigos da mesma rede Wi-Fi entrarem, use o endereço que o Vite mostra em "Network" (ex.: `http://192.168.0.10:5173`).

Versão de produção (um único servidor serve o jogo e o tempo real):

```bash
npm run build
npm start          # http://localhost:3000
```

Testes:

```bash
npm test           # regras + 1000 partidas simuladas + partida multiplayer real
```

Para testar a mesa com menos de 4 pessoas, defina `MIN_PLAYERS=2` antes de `npm start` ou `npm run dev`. A distribuição de papéis para 2 ou 3 não é oficial.

## Colocar no ar e jogar com os amigos

O jogo é um único serviço Node com WebSocket. Qualquer hospedagem que rode Node e aceite WebSocket serve. As duas opções mais simples:

### Opção A: Render (gratuito, mais fácil)

1. Crie uma conta no [GitHub](https://github.com) e envie esta pasta para um repositório novo:
   ```bash
   git init && git add . && git commit -m "Bang! no Saloon"
   git branch -M main
   git remote add origin https://github.com/SEU_USUARIO/bang-no-saloon.git
   git push -u origin main
   ```
2. Crie uma conta no [Render](https://render.com) e clique em **New → Blueprint**. Escolha o repositório: o arquivo `render.yaml` já configura tudo.
   Se preferir manual: **New → Web Service**, com Build Command `npm ci --include=dev && npm run build` e Start Command `npm start`.
3. Em 2 a 4 minutos o Render mostra o link, algo como **`https://bang-no-saloon.onrender.com`**. Esse é o endereço do jogo.

O plano gratuito do Render "dorme" após 15 minutos sem acesso. O primeiro acesso depois disso leva uns 30 a 50 segundos para acordar. O disco também é apagado quando o serviço reinicia, então as salas abertas se perdem. Para manter tudo entre reinícios, use um plano pago com **Disk** montado em `/data` e defina a variável `DATA_DIR=/data`.

### Opção B: Railway ou Fly.io (com Docker)

O `Dockerfile` já está pronto. No [Railway](https://railway.app): **New Project → Deploy from GitHub repo**, depois **Settings → Networking → Generate Domain**. Para guardar as salas, adicione um **Volume** montado em `/data`.

### Criando uma sala e convidando os amigos

1. Abra o link do jogo, digite seu apelido, escolha um retrato e o número de lugares (4 a 8). Toque em **Abrir o saloon**.
2. No lobby aparece o **código da sala** (5 letras). Toque em **Convidar amigos**: no celular abre o menu de compartilhar (WhatsApp etc.), no computador o link é copiado. O link já vem com o código, no formato `https://seu-jogo.onrender.com/?sala=ABCDE`.
3. Os amigos abrem o link, digitam o apelido e tocam em **Entrar na sala**. Também dá para entrar digitando o código na aba "Entrar em sala".
4. Como anfitrião, ajuste o tempo por ação, a velocidade das animações e a música. Quando houver pelo menos 4 jogadores, toque em **Iniciar partida**.
5. No fim, o anfitrião escolhe **Jogar novamente** (mesma mesa, papéis novos) ou **Voltar ao lobby** (para mudar configurações ou esperar mais gente).

## Regras implementadas

- **Papéis por número de jogadores:** 4 = Xerife, Renegado, 2 Fora da Lei; 5 = +1 Vice; 6 = +1 Fora da Lei; 7 = +1 Vice; 8 = +1 Vice (regra da mesa: 3 Vices e 1 Renegado). O Xerife é revelado e ganha +1 vida.
- **Opções do anfitrião para o Xerife (no lobby):**
  - *Quem será o Xerife:* sorteio (padrão) ou um jogador escolhido. Os outros papéis continuam sorteados.
  - *Xerife revelado no início:* ligado é a regra oficial. Desligado, o Xerife fica secreto até ser eliminado; para não ser denunciado, ele não ganha a vida extra, quem começa é sorteado e ele pode ser preso.
- **Turno:** Dinamite → Prisão → pesca 2 cartas (ou a habilidade do personagem) → jogar cartas → descartar até ficar com tantas cartas quanto a **vida inicial** do personagem (regra da mesa) → próximo jogador vivo no sentido horário.
- **Pescas com botão:** a pesca do turno, a da Dinamite, a da Prisão e a do Barril são feitas pelo próprio jogador, apertando "Pescar". A carta virada aparece no centro da tela para todos, e as cartas que entram na sua mão brilham por alguns segundos. Se o tempo acabar, o servidor pesca por você.
- **Barril:** toda vez que o dono for alvo de um BANG! ou da Gatling, ele pode pescar; com Copas, desvia. Vale para cada tiro, quantas vezes forem.
- **Fim de jogo:** a tela final mostra em quem a Dinamite explodiu (e em qual turno).
- **Cat Balou (regra da mesa):** quem joga escolhe só o jogador; a carta sai da mão dele, ao acaso. Só se a mão estiver vazia é que se escolhe uma carta em jogo. A carta descartada aparece na tela para todos.
- **Pânico! (regra da mesa):** igual ao Cat Balou, a carta sai da mão do alvo, ao acaso; só com a mão vazia se escolhe uma carta em jogo. Quem roubou e quem perdeu veem na tela qual carta mudou de mão; os outros só sabem que foi uma carta da mão.
- **Dinamite (regra da mesa):** se o dono morrer depois de ela já ter sido conferida pelo menos uma vez, ela continua acesa e passa para o próximo jogador vivo. Se morrer antes de qualquer conferência, ela sai do jogo junto com ele.
- **Lucky Lou (Ferradura):** na Prisão e na Dinamite, vira 2 cartas, uma de cada vez, mostradas a todos, e vale o melhor resultado. No Barril, pesca uma carta só.
- **Barril duplo:** quem tem o Barril embutido (Gaston Moreau) e a carta Barril tem duas chances por tiro; cada carta é mostrada a todos e vai para o descarte.
- **Um BANG! por turno (regra da mesa):** trocar de arma depois de atirar não libera outro BANG!. A Volcanic só dá tiros ilimitados se já estiver equipada antes do primeiro tiro do turno.
- **Divisão dos papéis (no lobby):** "Automática" segue a tabela acima. Em "Personalizada", o anfitrião escolhe quantos Vices, Renegados e Fora da Lei (o Xerife é sempre 1; precisa de pelo menos 1 Fora da Lei). A partida só começa quando o total bate com o número de jogadores na sala.
- **Rodízio entre partidas:** na mesma sala, ninguém repete o papel da partida anterior, as equipes vão se misturando e ninguém repete um personagem já usado no dia (o histórico é por apelido e zera depois de 12 horas sem partidas). O Xerife escolhido pelo anfitrião sempre é respeitado.
- **Ações na mesa:** as últimas jogadas aparecem por alguns segundos sobre a mesa, sem precisar abrir o registro.
- **Distância:** contada pelos jogadores vivos ao redor da mesa. Mustang soma 1, Luneta subtrai 1, e as habilidades equivalentes acumulam. A arma define o alcance do BANG! (Colt = 1). Pânico! exige distância 1.
- **Cartas:** BANG! (uma por turno, exceto com Volcanic ou Kid Rawlins), Errou!, Cerveja (não funciona com 2 vivos e salva automaticamente quem perde a última vida), Saloon, Gatling, Índios!, Duelo, Pânico!, Cat Balou, Diligência, Wells Fargo, Armazém, Prisão (nunca no Xerife), Dinamite (explode com 2 a 9 de Espadas: 3 de dano), Barril (Copas anula o tiro), Luneta, Mustang e as 5 armas. Não se pode ter duas cartas iguais em jogo, e uma arma nova substitui a antiga.
- **Eliminação:** quem elimina um Fora da Lei compra 3 cartas. O Xerife que elimina um Vice descarta todas as cartas. Buzzard Pete fica com as cartas do morto.
- **Vitória:** Xerife e Vices vencem quando não restam Fora da Lei nem Renegados. Os Fora da Lei vencem se o Xerife morrer (e não for o Renegado o último vivo). O Renegado vence se for o único sobrevivente.
- **Personagens** (habilidade equivalente do jogo base):

| Personagem | Vidas | Habilidade |
|---|---|---|
| Barnaby Coles | 4 | compra 1 carta a cada vida perdida |
| Ace Malone | 4 | revela a 2ª carta comprada: se for vermelha, compra mais 1 |
| Belle Starling | 4 | BANG! e Errou! são intercambiáveis |
| El Forastero | 3 | ao ser ferido por alguém, pega 1 carta da mão dele por vida perdida |
| Jed Hawkins | 4 | pode comprar a 1ª carta da mão de outro jogador |
| Gaston Moreau | 4 | Barril permanente |
| Kip Callahan | 4 | olha 3 cartas, fica com 2 |
| Lucky Lou | 4 | "saca" 2 cartas e fica com a melhor |
| Silas Crowe | 3 | Mustang permanente |
| Diego Montoya | 4 | pode comprar a 1ª carta do descarte |
| Hawkeye Hattie | 4 | Luneta permanente |
| Doc Mercer | 4 | descarta 2 cartas para recuperar 1 vida |
| Cutter Graves | 4 | seus BANG! exigem 2 Errou! |
| Dolly Fairweather | 4 | compra 1 carta sempre que fica sem nenhuma na mão |
| Buzzard Pete | 4 | fica com as cartas de quem é eliminado |
| Kid Rawlins | 4 | BANG! ilimitado |

Decisões automáticas, para o jogo fluir: a Cerveja e o Elixir de Doc Mercer salvam você da morte automaticamente; Lucky Lou fica sempre com a carta favorável.

## Configurações do servidor (variáveis de ambiente)

| Variável | Padrão | Uso |
|---|---|---|
| `PORT` | `3000` | porta HTTP |
| `DATA_DIR` | `./data` | onde as salas são gravadas |
| `MIN_PLAYERS` | `4` | mínimo para iniciar (use 2 para testes) |
| `CORS_ORIGIN` | qualquer | domínios aceitos, separados por vírgula, se o cliente for hospedado em outro endereço |

Não há banco de dados nem serviço externo obrigatório. Salas abandonadas são apagadas depois de 12 horas sem ninguém conectado. Jogadores que saem do lobby sem voltar em 3 minutos são removidos.
