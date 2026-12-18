# Future Strike 0.2

FPS 3D de sabotagem para dois times de até cinco jogadores. Jogue pelo navegador em uma rede local, com um servidor dedicado e bots opcionais. A primeira equipe a vencer cinco rodadas ganha a partida.

![Arte de abertura de Future Strike](public/cover.png)

## Jogar sozinho

Se recebeu o HTML de treino, baixe-o e abra o arquivo no Chrome ou Edge com WebGL 2. Clique em **Jogar agora** para uma partida com bots ou em **Configurar treino** para escolher TR ou CT e o mapa. O arquivo funciona sem internet. Para jogar com outras pessoas, use o servidor abaixo.

Em **Opções**, ajuste a sensibilidade, a proporção 4:3, o campo de visão e a posição da arma. A configuração inicial usa FOV horizontal de 90° em 4:3 e amplia a visão lateral em telas largas. A câmera da arma tem FOV próprio.

## Jogar com o estúdio

Escolha **um computador** para hospedar o servidor. Ele também pode entrar na partida. Os outros só precisam de mouse, teclado e navegador com WebGL 2.

### Pacote portátil para Windows x64

Se recebeu a distribuição com a pasta `runtime`, extraia o ZIP inteiro e abra **INICIAR-SERVIDOR.bat**. Ela inclui o Node.js e a biblioteca de rede. Mantenha a janela do servidor aberta durante a sessão.

### Código do GitHub

Para usar esta cópia, instale o [Node.js](https://nodejs.org/) 22 ou superior com npm no computador que hospedará a partida. Na pasta do projeto, rode os dois comandos abaixo. A instalação inicial das dependências usa internet.

```sh
npm ci --omit=dev --ignore-scripts
npm start
```

No Windows, com Node.js e npm instalados, também é possível abrir **INICIAR-SERVIDOR.bat**. O iniciador instala a dependência de rede se necessário.

### Abrir a sala

1. No computador que hospeda o servidor, abra [localhost na porta 27015](http://localhost:27015). No pacote para Windows, o navegador abre automaticamente.
2. Clique no apelido no topo para alterá-lo. Escolha **Criar sala**, selecione o mapa e a equipe e decida se haverá bots. Para um duelo entre duas pessoas, desmarque a opção de completar as equipes.
3. Na partida, abra **Esc → Convidar equipe**. Copie o link que contém o IP do computador na rede do estúdio. Quando houver várias interfaces, use o IP da mesma rede dos outros PCs.
4. Nos outros computadores, abra o link e escolha **Entrar**. Também é possível abrir no navegador o endereço de rede indicado na janela do servidor e selecionar **Salas**. Cada PC tem seu próprio endereço de loopback, por isso `localhost` só serve no anfitrião.
5. Sem bots, a partida aguarda pelo menos uma pessoa em cada equipe. Com bots, começa imediatamente e cada nova pessoa substitui um bot. Quando o último participante humano sai, a sala é encerrada.

**Jogar agora** reúne jogadores na partida rápida do mapa selecionado, sempre com bots nas vagas livres. Para encerrar o servidor, pressione Ctrl+C na janela dele.

## Regras

- **TR** vence ao detonar a C4 em A ou B ou ao eliminar os CT. Um TR recebe a C4 por rodada. Com ela, pare dentro do ponto e segure **E** por 3 segundos. Também pode equipá-la com **5** e segurar o botão esquerdo. Se o portador cair, outro TR pode recolher a C4 passando por cima dela.
- **CT** vence se impedir o plantio por 95 segundos ou eliminar os TR antes do plantio. Com a C4 armada, a equipe tem 30 segundos até a detonação, mesmo que elimine todos os TR. Pare perto da C4 e segure **E** por 8 segundos. O kit reduz o tempo para 4 segundos.
- **Compras** duram 10 segundos no início de cada rodada. Cada jogador começa a partida com $4200, pistola e faca. Quem sobrevive mantém o equipamento. Não há dano entre aliados.
- **Espectador** pode acompanhar os aliados com o botão esquerdo. O retorno acontece na próxima rodada. A primeira equipe com cinco vitórias vence a partida.

### Loja

Pressione **B**, faça as compras por número ou com o mouse e feche a loja com **B** ou **0**.

| Tecla na loja | Equipamento |
| --- | --- |
| 1 | Submetralhadora Viper |
| 2 | Fuzil AR-41 dos TR ou carabina C-16 dos CT |
| 3 | Rifle de precisão Lynx |
| 4 | Colete |
| 5 | Escopeta P-12 |
| 6, 7, 8 | Granada HE, granada de luz, fumaça |
| 9 | Kit de desarme dos CT |

### Durante a rodada

| Comando | Ação |
| --- | --- |
| W, A, S, D | Mover |
| Mouse e botão esquerdo | Olhar e atirar, golpear ou lançar uma granada |
| Segurar botão direito | Usar a luneta da Lynx |
| Espaço, Shift, C ou Ctrl | Pular, andar devagar, agachar |
| 1, 2, 3 | Arma primária, pistola, faca |
| 4, 5 | Alternar granadas, equipar a C4 |
| Q ou roda do mouse | Trocar de arma |
| R | Recarregar |
| G | Soltar a arma primária ou a C4 equipada |
| Segurar E | Plantar ou desarmar |
| Z e 1–4 | Enviar uma mensagem de rádio à equipe |
| Segurar M ou Tab | Ampliar o radar ou ver o placar |
| Esc | Menu da partida, convite e saída |

O recuo aumenta durante rajadas. Parar antes de disparar e agachar ajudam a agrupar os tiros. Para pegar outra arma primária do chão, solte a sua primeiro.

## Mapas

| Fortaleza do Sol | Porto Seco | Estação Polar |
| --- | --- | --- |
| ![Fortaleza do Sol](public/fort.png) | ![Terminal de carga](public/porto.png) | ![Base de radar](public/polar.png) |
| Arcos de pedra, pátios e vielas sob o sol. | Guindastes, galpões e contêineres. | Base nevada com corredores entre edifícios metálicos. |

## Treino e desenvolvimento

O treino é um HTML independente com os mesmos mapas, simulação e bots. Abra o arquivo gerado em um navegador de computador. Para gerar uma cópia a partir do código e rodar os testes, instale também as dependências de desenvolvimento.

```sh
npm ci
npm test
npm run treino
```

O resultado fica em `dist/FutureStrike-Treino.html`. O multiplayer usa o endereço servido pelo processo Node.js.

| Parte do projeto | Função |
| --- | --- |
| `server.js` | HTTP, WebSocket, salas e relógio da simulação |
| `public/sim.js`, `public/shared.js`, `public/throwables.js` | Bots, regras, colisões, armas e cálculo de acertos no servidor |
| `public/maps.js`, `public/world.js`, `public/fort.js`, `public/fort-world.js` | Geometria de colisão e cenários originais |
| `public/models.js`, `public/render.js` | Personagens, armas, animações e câmera |
| `public/app.js`, `public/match.js`, `public/hud.js` | Menus, comandos, interface e cliente de rede |
| `public/sound.js` | Efeitos sintetizados via Web Audio |
| `test/` | Testes da simulação e de clientes conectados |

## Rede e diagnóstico

O servidor processa 60 passos por segundo e envia 30 atualizações por segundo via WebSocket. HTTP e WebSocket usam a mesma porta TCP. As variáveis de ambiente `PORT` e `HOST` substituem os padrões 27015 e 0.0.0.0. Em uma máquina com mais de uma interface, defina `HOST` com o IP da interface da rede de jogo se quiser limitar a escuta a ela.

Este protótipo foi feito para uma rede local de confiança. Quem alcança o servidor pode entrar nas salas. Não há contas, senha, criptografia de transporte no servidor integrado, antitrapaça dedicado ou persistência de partidas. Não encaminhe a porta para a internet. O repositório armazena o código e o servidor precisa de um processo Node.js em execução.

- **Outro PC não consegue entrar** — confira se todos estão na mesma rede, se o IP corresponde ao anfitrião e se o firewall permite a conexão TCP na porta configurada para a rede privada. Se o servidor não listar o endereço, consulte o IPv4 da placa de rede ativa no computador anfitrião.
- **O mouse saiu da partida** — clique em Voltar ao jogo e depois na área 3D para recuperar o controle.
- **Imagem lenta** — ative a aceleração de hardware no navegador e reduza a resolução 3D em Configurações.

### Componentes de terceiros

Three.js r172 está em `public/vendor`. As fontes Anton, Barlow, Barlow Condensed, Saira Stencil e IBM Plex Mono estão em `public/fonts`. As licenças acompanham os arquivos. O servidor usa ws e o empacotador de treino usa esbuild. A distribuição portátil também inclui os avisos de licença do Node.js e de ws.
