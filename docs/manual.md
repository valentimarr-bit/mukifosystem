# Manual do Mukifosystem

Este manual é para quem opera o bar: balcão, cozinha, gerência e dono. Ele é montado a partir do arquivo `docs/manual.md`. Quando algo no sistema muda, o texto muda aqui e o manual é gerado de novo (veja "Para quem mantém o sistema" no fim).

## 1. Primeiros passos

### Entrar e quem vê o quê
- **Sem login, ninguém entra na gestão.** Abrindo o endereço do sistema, aparece a tela **Entrar** (`/entrar.html`): nome e senha. Quem é cliente toca em **"📱 Sou cliente: fazer pedido"** e vai para o app do cliente.
- **Entrar com Google (equipe):** na tela Entrar, o botão oficial **"Entrar com Google"** (embaixo de "ou") entra com a conta Google. Só entra quem **já está cadastrado** com esse e-mail (o dono cadastra na aba Conta) e com o login ativo; o sistema **não cria login** sozinho. Se o e-mail não estiver cadastrado, aparece: "Esse e-mail Google não está cadastrado na equipe. Peça ao dono para cadastrar." Quem entra com Google não precisa trocar a senha provisória. O botão só aparece quando o Google está ligado (veja "Como ligar o Google" abaixo) e não aparece no primeiro acesso.
- **Quatro cargos:** **Superadmin** (o dono; vê tudo), **Gestor** (o que o superadmin liberar; por padrão quase tudo, menos Desempenho, Financeiro e Excel), **Caixa** (por padrão só **Venda** e **Produção**) e **Operacional** (por padrão só **Produção** e **Tarefas e produções**). O servidor também bloqueia: esconder o botão não é o único cuidado.
- Depois de entrar, cada um cai na **tela inicial** (`/inicio.html`): saudação ("Bom dia, nome"), uma frase do dia, a **previsão do tempo dos próximos 3 dias** em Porto Alegre, o quanto renderam as **últimas 3 mesmas-dias-da-semana** (só para quem já vê números) e os botões grandes só do que pode usar.
- **Nomes das telas:** **BALCÃO** (venda; a entrega de pedidos do app é a aba Retirada dele), **KDS** (pedidos para preparar), **Tarefas e produções** e **Impressora**.
- **Mensagem de boas-vindas (Início):** cada pessoa vê o próprio nome, um elogio e um comentário do dia (como foi a última sexta, feriado chegando, chuva ou calor). Muda todos os dias.
- **Início sem botões embaixo:** a tela Início mostra só a boas-vindas, o clima e a tabela das últimas semanas. Para ir a qualquer tela, use o botão **☰ Menu** (veja abaixo); em qualquer tela, o botão **☰ Menu** da barra de cima também abre a lista com todas as telas; toque fora ou em Esc para fechar.
- **Perguntas e avisos iguais em todas as telas:** antes de apagar, tirar, liberar, sortear ou desfazer, o sistema abre um quadro com **botão grande de confirmar e de voltar** (no lugar da janelinha do navegador). Os avisos aparecem **embaixo do cabeçalho**, nunca sobre os botões. Todos os botões têm pelo menos 44 px de altura para tocar com o dedo.
- **☰ Menu (em cima, à esquerda):** em **todas as telas do sistema** (inclusive Tarefas e produções, Impressora, Campeonato, Telão, Placar, Sinuca, Manual e as telas do cliente), para quem está logado na equipe, a barra de cima começa com o botão **☰ Menu**, no canto esquerdo. Toque nele: abre o menu com **todas as telas que você pode usar, já abertas e separadas por categoria** (🍸 Vender, 📦 Estoque e compras, 🗂️ Administrativo, 💰 Dinheiro, 🎱 Jogos, ⚙️ Sistema). O grupo **🗂️ Administrativo** reúne **Itens vendidos**, **Vendas por período**, **💵 Caixa do dia e clientes** (um item só: abre a Gestão no grupo 💵 Caixa e clientes, com as abas Caixa e financeiro e Clientes lado a lado), **👷 Funcionários e escala**, o **Relatório gerencial** e **📥 Importar planilhas** (abre direto a aba Excel, onde fica a importação das vendas do caixa). O menu é um painel largo: cada categoria é uma coluna, com o nome escrito em cima e as telas embaixo, sempre à vista. **Tudo cabe na tela, sem rolar, no computador e no celular**: no celular o menu fica em duas colunas (três com o celular deitado) e as linhas diminuem um pouco até caber. Para fechar, toque de novo no mesmo botão (que vira **✕ Fechar menu**), toque fora ou aperte Esc. No fim do menu ficam **Início, Minha senha, 🎨 Visual e Sair**. Não existe mais nenhum botão solto (flutuante) na tela: nem o ☰ Menu redondo nem o 🎨 do canto.
- **Meta do dia (Início, só para quem vê números):** barra com quanto já vendeu hoje contra a meta (média das últimas semanas do mesmo dia). Medalhas: 🥉 metade da meta, 🥈 meta batida, 🥇 20% acima. Aparece 🔥 quando as vendas crescem semana após semana.
- **Clima:** vem da Open-Meteo, no endereço do bar (Rua Mariante 627). Se precisar ajustar o ponto, o superadmin cadastra os segredos CLIMA_LAT e CLIMA_LON na Cloudflare.
- **Promoção no BALCÃO:** produtos em promoção aparecem com selo 🔥 PROMOÇÃO, borda laranja e o preço normal riscado.
- **Fechar o caixa (Financeiro → Caixa):** depois de fechar, o sistema pergunta se quer imprimir as tarefas de amanhã.
- **Calendário de feriados e jogos:** o sistema já traz os feriados (nacionais, Carnaval, Sexta-feira Santa, Corpus Christi, Navegantes e Farroupilha). No Início, a tabela das semanas marca embaixo de cada dia: **🎉 Feriado**, **🔜 Véspera de feriado** (o dia seguinte foi feriado: explica, por exemplo, por que a quinta bombou quando a sexta era feriado) e **⚽ jogo do Grêmio, do Inter ou Gre-Nal**. Os três cartões do clima dizem se o dia é feriado, véspera ou tem jogo (ou “Não é feriado”). Na Gestão, em 🌧️ Feriados, jogos e dias de chuva, há a lista dos próximos feriados com o botão +25% para comprar mais naquele dia.
- **Pessoas preparando (KDS):** no topo do KDS, use − e + para dizer quantas pessoas estão preparando agora; o número muda na hora e o tempo mostrado ao cliente se ajusta.
- **Últimas semanas (Início):** a tabela mostra as últimas 6 vezes do mesmo dia da semana (ex.: sextas). Toque em 3, 6, 8 ou 12 para ver mais ou menos; o aparelho lembra. Cada dia mostra um ícone do clima que fez naquele dia (☀️, 🌧️…), para você comparar o faturamento com o tempo.
- **Impressora por categoria:** na tela 🖨️ Impressora, no topo, escolha em qual impressora sai cada categoria (Drinks → Bar, Porções → Cozinha…). Também dá para fazer em Gestão → Produtos → 🗂️ Categorias e impressora.
- **Senha provisória:** login criado pelo dono (ou senha redefinida por ele) obriga a pessoa a criar a própria senha no primeiro acesso. Senhas fáceis como 123456 não são aceitas como senha definitiva.
- **5 senhas erradas seguidas** bloqueiam aquele nome por 15 minutos.
- **Esqueci a senha (qualquer pessoa da equipe):** na tela Entrar, toque no botão grande **"Esqueci a senha"**. Digite o **e-mail cadastrado** (o dono cadastra na aba Conta). Chega um código de 6 números, que vale por 10 minutos. Digite o código, crie a senha nova (duas vezes) e toque em **"Trocar senha e entrar"**. Se o código não chegar, espere 60 segundos e toque em "Reenviar código". Só dá para pedir 3 códigos por hora para o mesmo e-mail.
- **E-mail obrigatório:** todo login tem e-mail. Sem ele, a pessoa não usa o sistema: aparece a tela **"Cadastre seu e-mail"** (campo grande e **Salvar**) antes de qualquer tela. Não dá para tirar o e-mail depois; dá para trocar. Quem cria a pessoa (Dono) põe o e-mail dela, e a própria pessoa pode mudar em **Conta → Meu e-mail**.
- **E-mail do sistema (dono):** na aba **Conta**, o cartão **📧 E-mail do sistema** mostra de qual e-mail os códigos saem. Toque em **"Conectar Gmail do Mukifo"** e entre com a conta Google do bar. Depois, **"Enviar e-mail de teste para mim"** confirma que chegou. Se o Google pedir para entrar de novo, o cartão avisa "Reconectar Gmail".
- **Como ligar o Google para entrar (para quem configura a Cloudflare, uma vez só):** não precisa de chave nova. Use o mesmo cliente OAuth do Gmail: no Google Cloud, em **Credenciais**, abra o cliente OAuth do Mukifo e, em **Origens JavaScript autorizadas**, adicione `https://mukifosystem.camarim.workers.dev`. Depois disso, o botão **Entrar com Google** aparece sozinho, na equipe e no app do cliente. Se quiser usar outro cliente, crie `GOOGLE_CLIENT_ID` na Cloudflare: ele tem prioridade sobre o do Gmail.
- **Como ligar o Gmail (para quem configura a Cloudflare, uma vez só):** (1) no Google Cloud, crie um projeto; (2) ative a **Gmail API**; (3) em **Tela de consentimento OAuth**, escolha **Externo**, adicione o escopo `https://www.googleapis.com/auth/gmail.send` e deixe o status **"Em produção"** (em "Teste" a conexão expira a cada 7 dias); (4) em **Credenciais**, crie um **ID do cliente OAuth** do tipo **Aplicativo da Web** com o URI de redirecionamento autorizado `https://mukifosystem.camarim.workers.dev/api/email/google/retorno`; (5) ponha os dois valores na Cloudflare como `GMAIL_CLIENT_ID` e `GMAIL_CLIENT_SECRET`; (6) na aba Conta, toque em **Conectar Gmail do Mukifo**. O Google pode mostrar "app não verificado": toque em Avançado e depois em continuar, porque é o app do próprio bar.
- **Dono e a recuperação:** a senha só se recupera pelo e-mail ("Esqueci a senha"). Se o e-mail do Dono estiver errado e ele não tiver mais acesso a ele, só a chave técnica de emergência (`ADMIN_TOKEN`) resolve.
- **Código de primeiro acesso (`CODIGO_PRIMEIRO_ACESSO`):** serve só para criar o Dono, quando o sistema ainda não tem ninguém. Depois disso não é mais usado para recuperar senha; pode apagar na Cloudflare.
- O primeiro acesso cria o **Dono** (pede nome, senha, código e o e-mail dele, obrigatório), usando o mesmo código. Na aba **Conta**, o dono cria os logins (**Criar logins iniciais** faz Gerente e Atendente de uma vez, e pede o e-mail de cada um, obrigatório), escolhe o cargo, troca o e-mail de cada um (não dá para apagar), redefine senha, desativa e escolhe o que cada um vê no painel **Quem vê o quê** (tabela na aba Conta, só o Dono; veja abaixo).
- **Zerar testes** (aba Conta, só superadmin): apaga pedidos, cobranças, carteira dos clientes, caixa e pontos dos clientes (volta tudo a zero) e devolve ao estoque o que as vendas tiraram. Mantém produtos, estoque, fotos, clientes, pessoas e o histórico importado. Não dá para desfazer.
- **Login de demonstração** ("Só quero ver"): **vem desligado**. Para ligar, crie `LOGIN_DEMO` = `sim` na Cloudflare. Ligado, só deixa olhar: não altera nada e não vê clientes, financeiro, caixa nem cancelamentos.
- Módulos que podem ser liberados ou escondidos: Venda, Produção, Caixa, Estoque, Recomendado, Produtos e lucro, Combos, Níveis, Fotos, Registrar, Fornecedores, Clientes, Campeonato, Desempenho, Financeiro, Excel e Funcionários. **Desempenho, Financeiro, Excel e Funcionários** vêm desligados para gerentes novos.
- **Quem vê o quê (só o Dono):** na aba **Conta**, a tabela mostra uma linha por módulo e uma coluna por login ativo (gerente e atendente), como uma planilha. Toque na caixinha para ligar ou desligar; salva na hora e aparece **Salvo ✓**. Se algo não salvar, a caixinha volta e uma mensagem vermelha avisa. Toque no nome da pessoa (no topo da coluna) para abrir um menu com **Marcar tudo**, **Desmarcar tudo** e **Voltar ao padrão do cargo**. Quem tem a lista mudada à mão aparece com **● personalizado**. A última linha, **Resumo**, mostra quantos módulos ligados cada um vê. O Dono sempre vê tudo que estiver ligado.
- **Sistema (todos):** a primeira coluna da tabela desliga um módulo para todo mundo, inclusive para você. **Desligado = some para todo mundo, inclusive para você. Nada é apagado.** A linha fica cinza e as caixinhas de cada pessoa ficam travadas (mostram "desligado para todos"), com o valor que cada um já tinha guardado. Some das abas, do menu e da tela inicial; a página do módulo volta para a tela inicial; e o servidor recusa os pedidos dele com "Este módulo está desligado pelo dono.". Ligue de volta quando quiser e tudo volta como estava. Desligar um módulo também **esconde a parte dele neste manual** (a seção e o item do índice); o aviso "Algumas partes estão escondidas" aparece no topo. Desligar **Venda** tira o balcão e os canais (iFood e 99) do ar, e **também para os pedidos do app do cliente**: o cardápio continua aberto para a pessoa olhar, mas aparece o aviso "Os pedidos pelo celular estão desligados agora. Peça no balcão." e o botão de pedir fica desligado ("Pedidos desligados"). Não entra pedido novo nem recarga nova. Quem já pagou continua acompanhando o pedido, vê o QR e retira normalmente.
- A sessão fica salva no aparelho por 14 dias. Para trocar de pessoa, use **Sair** na barra do topo.

### Confirmar o e-mail (clientes e equipe)
- **Quando chega:** ao criar a conta de cliente, ao criar um login da equipe (o dono cria), ao trocar o e-mail de um cliente ou de um login e no primeiro acesso do dono. Chega o e-mail **"Confirme seu e-mail no Mukifo"** com um botão grande **"Confirmar meu e-mail"**.
- **Tocar no botão:** abre a tela `/confirmar-email.html`. Se der certo, aparece **"✅ E-mail confirmado!"** e o botão **"Abrir o Mukifo"** (cliente vai para o app do cliente; equipe, para a tela Entrar).
- **O link vale 48 horas** e vale uma vez. Se pedir outro, o anterior deixa de valer. Se o link venceu, a tela diz **"Esse link venceu. Peça outro."**; se já foi usado, **"Link inválido ou já usado."** Nos dois casos, entre no Mukifo e toque em **Reenviar**.
- **Não trava nada:** cliente e equipe continuam entrando e pedindo normalmente. Só aparece um aviso. O cliente vê um cartão amarelo **"Confirme seu e-mail"** (com **Reenviar o link**) na conta. A equipe vê uma faixa amarela no topo (com **Reenviar** e **Fechar**; o aviso volta quando a aba for fechada e aberta de novo).
- **Entrar com Google** com um e-mail que o próprio Google já confirmou: fica confirmado na hora e nenhum e-mail é mandado.
- **Dono (aba Conta):** na tabela **Pessoas com acesso**, a coluna E-mail mostra **✅ confirmado** ou **⏳ não confirmado** com o botão **Reenviar** (para a pessoa). Cada pessoa recebe no máximo 3 links por hora.
- **Mudou o e-mail?** A confirmação começa de novo, com um link para o e-mail novo.
- **Sem e-mail do sistema ligado** (Gmail, Brevo ou Resend, em Conta → E-mail do sistema), nenhum e-mail sai, mas o cadastro funciona normalmente.

### Visual e modo teste
- O visual (Escuro, Claro, Vinho, Alto contraste) é escolhido na gestão e fica salvo no aparelho.
- O **modo teste** (só superadmin) faz os pagamentos serem aprovados sozinhos, para treinar a equipe sem dinheiro de verdade. **Desligue antes de abrir ao público.**

### Telas do sistema
| Tela | Endereço | Para quem |
|---|---|---|
| App da sinuca (link para divulgar) | `/sinuca-app.html` (abre também como `/sinuca-app`) | público: entra com o Google; o primeiro a entrar vira Diretor da sinuca |
| Política de privacidade | `/privacidade.html` | público (link pedido pelo Google) |
| Termos de uso | `/termos.html` | público |
| Confirmar e-mail (o link que chega no e-mail) | `/confirmar-email.html` | público: quem toca no link |
| Volta do app InfinitePay (cobrança no celular) | `/tap.html` | público: abre sozinha depois que o app InfinitePay cobra; não precisa de login |
| Gestão | `/gestao.html` | gerência e dono |
| Venda (balcão) | `/venda.html` | balcão |
| Produção | `/producao.html` | cozinha e bar |
| Compras (celular) | `/compras/` | quem faz as compras |
| App do cliente | `/cliente.html` | clientes |
| Campeonato (jogador) | `/campeonato.html` | clientes |
| Mesa do campeonato | `/torneio.html` | equipe |
| Fila da sinuca (cliente) | `/sinuca.html` | clientes |
| Placar da sinuca (Hall da Fama, TV do bar) | `/placar.html` | todos, sem login |
| Mesas e fila (equipe) | `/mesas.html` | equipe |
| Sinuquinha (joguinho do caixa) | `/sinuquinha.html` | equipe, nas horas paradas |
| Pagamentos | `/pagamentos.html` | financeiro |
| Monitor de Pix | `/pix.html` | financeiro |
| Notas fiscais | `/fiscal.html` | financeiro |
| iFood e 99Food | `/canais.html` | gerência |
| Funcionários e escala | `/funcionarios.html` | gerência e dono (módulo Funcionários) |
| Manual | `/manual.html` | todos |

## 2. Gestão

### Estoque {modulo=estoque}
O estoque de cada item é a soma dos movimentos (compras, vendas, contagens, perdas). Nunca é sobrescrito. As colunas são clicáveis para ordenar: um toque ordena, o segundo inverte, o terceiro volta ao normal.
- **Toque no item** para abrir a janela dele:
  - **Confiança na entrega** (🟢 muito, 🟡 razoável, 🔴 pouco) e **prazo de entrega** (dias entre pedir e chegar). Vazio = herda do fornecedor principal.
  - **Fornecedores deste item:** o ⭐ é o principal (é o que vale na lista de compras). Toque em ⭐ para trocar o principal, em ✕ para tirar, e em "＋ Adicionar fornecedor" para ligar outro.
  - **🧪 Receita de produção** (só itens de produção da casa, como xarope): quanto uma receita rende e os ingredientes (na unidade da ficha: g, ml…). Quando a produção é registrada (na lista de compras ou no ✅ FEITO das Atividades), os ingredientes saem do estoque na mesma proporção.
  - **📈 Histórico de compras:** compras de 3, 6, 12 ou 24 meses, com o preço por embalagem, a variação de cada compra contra a anterior (▲ subiu, ▼ caiu), a variação do período e o preço médio. Com mais de 12 compras, mostra por mês; o botão "Ver todas as compras" abre uma por uma.
- Item 🔴 = fornecedor pouco confiável. "⏰ pedir com X dias de antecedência" = a entrega demora mais que a compra cobre.
- **⚠️ Aviso de falta:** no alto da aba Estoque (e na tela Início, para quem tem acesso ao estoque) aparece o que **acabou** e o que **vai acabar antes da próxima compra** (segunda ou quinta). O sistema anda dia a dia com o consumo médio de cada dia da semana (segunda é fechado) e diz "acaba sexta" ou "acaba agora", mais quanto comprar. Item recém-cadastrado, que nunca foi abastecido ou contado, não entra como "acabou". O botão **📦 Gerar lista pelo estoque** leva direto para a lista de compras.

### Perdas e CMV {modulo=estoque}
Aba **Perdas** (grupo Estoque da Gestão).
- **🗑️ Registrar perda:** escolha o item, quanto se perdeu, o motivo (quebrou, venceu, derramou, erro de preparo, cortesia, outro) e, se quiser, uma observação. A perda sai do estoque na hora e entra na conta com o custo do item (item sem preço entra sem valor).
- **Cartões:** CMV do período (custo dos ingredientes ÷ faturamento dos produtos que têm ficha técnica; a referência é **35%**), perdas registradas, o que **sumiu na contagem** e o que ficou **fora do esperado** (perdas + sumiço, em % do que a venda explica).
- **Por que se perde:** valor perdido por motivo.
- **Consumo teórico × real, por item:** teórico = o que as vendas gastaram pela ficha técnica; perda = o registrado; contagem = diferença achada ao contar (negativa = sumiu). Linha em destaque quando o "fora" passa de 10%.
- **Produtos com CMV alto** (acima de 35%, com pelo menos 3 vendidos) e os de CMV mais baixo.
- Quem vê: quem tem o módulo Estoque (registrar e ver) ou Desempenho (só ver). O registro aparece em Atividades.

### Recomendado (lista de compras) {modulo=recomendado}
- Mostra o que comprar na **segunda** (cobre terça e quarta) e na **quinta** (cobre quinta a domingo).
- O mínimo de cada item é a média de consumo dos dias cobertos mais 20% de folga. **Fornecedor pouco confiável** soma +15% (35% no total); o Dono muda esses números em Fornecedores → "Folga extra por confiança". Se o **prazo de entrega** passa dos dias que a compra cobre, o mínimo soma o consumo dos dias a mais e a lista mostra "⏰ pedir com X dias de antecedência". A sugestão é o mínimo menos o que há em estoque, com arredondamentos (inteiros para cima; destilados pela garrafa mais próxima; limão e produção de 0,5 em 0,5).
- **🌧️ Feriados, jogos e dias de chuva** (na aba da lista; também em Gestão › Sistema): marque uma data futura, o motivo e um ajuste de 25% em 25% (de −100% a +300%). O consumo esperado daquele dia da semana sobe ou desce no cálculo do recomendado. Dois ajustes na mesma data somam. Gere a lista de novo para ver o efeito.
  - **📈 Quanto muda o movimento** (só o gestor muda): para cada tipo de dia (🎉 feriado, 🔜 véspera de feriado, ⚽ jogo do Grêmio ou do Inter, 🔥 Gre-Nal) escolha de 25 em 25: de **100% a menos** até **200% a mais**, ou **não muda**. A compra recomendada daquele dia sobe ou desce **sozinha**, sem precisar anotar nada. Se o dia tem duas coisas (véspera de feriado e Gre-Nal), os percentuais somam. Padrão: feriado +25%, véspera +25%, jogo +25%, Gre-Nal +50%. Se você já anotou um ajuste de feriado à mão naquele dia, o automático do feriado não entra de novo.
  - **✅ Quais feriados contam** (só o gestor muda): desmarque o feriado que não muda o movimento do bar. Ele some dos avisos de compra, do Início e da lista de próximos feriados.
  - **⚽ Jogos do Grêmio e do Inter** (só o gestor muda): ligue ou desligue **Considerar os jogos da dupla Gre-Nal** e cadastre cada jogo: data, hora, time (Grêmio, Inter ou Gre-Nal), adversário e se é em casa ou fora. **Tirar** apaga o jogo.
  - **📣 Atenção na compra:** na aba da lista e no celular das compras (`/compras/`) aparece um aviso com os próximos 7 dias que têm feriado, véspera de feriado ou jogo. Exemplo: na terça já avisa “🔜 Véspera de feriado” na quarta, se quinta for feriado. Cada aviso mostra quanto a compra subiu (ex.: “+50% na compra”).
- Botões de gerar: **Segunda**, **Quinta** e **Pelo estoque**. "Pelo estoque" monta a lista só com o que está abaixo do mínimo ou do nível de alerta, sem depender do dia da semana.
- No celular (`/compras/`) marca-se cada item com um toque. Funciona sem internet e envia quando a conexão volta. Ao finalizar, o sistema cria a compra por fornecedor, dá entrada no estoque e atualiza o preço real.

### Categorias e impressora {modulo=produtos}
Em **Produtos e lucro**, o botão **🗂️ Categorias e impressora** deixa escolher, para cada categoria do cardápio, em qual impressora ela sai (Drinks, Bebidas, Cozinha, Balcão ou Automático). O setor escolhido dentro do produto continua valendo mais que o da categoria.

### Produtos e lucro {modulo=produtos}
Criar produto, trocar nome e preço, escolher se **dá baixa no estoque**, montar a **ficha técnica** (ingredientes e quantidades) e desativar. Mostra custo (CMV) e lucro por produto. O custo de cada drink vem da ficha técnica.

**Foto do produto:** dentro do editar aparece a foto atual. Toque em **Trocar foto** para escolher uma imagem ou em **Tirar foto** para usar a câmera; a foto abre no **Ajustar foto** antes de salvar. Depois de salvar o produto, **Ajustar enquadramento** reabre a foto original para mudar o recorte. A aba Fotos continua para enviar várias de uma vez.

**Excluir produto:** no editar, o botão vermelho **Excluir produto** pede confirmação. Se o produto nunca foi vendido, ele é apagado de vez. **Se já foi vendido, ele vai para Arquivados e pode voltar.** Arquivado some do cardápio, da venda, da lista de compras e dos canais, mas continua no histórico de vendas e no CMV. Para ver os arquivados, toque em **Ver arquivados** na aba Produtos e depois em **Restaurar** para o produto voltar ao cardápio.

**Promoção com preço e horário:** no editar de um produto, a seção **🏷️ Promoção** tem o preço promocional e os dias da semana (toque nos dias; sem marcar nenhum = todos). Escolha o horário de/até (se o "até" for menor que o "de", ex.: 22:00 até 02:00, a promoção passa da meia-noite e a madrugada conta como a noite do dia em que começou) e, se quiser, as datas inicial e final. Toque em **Salvar promoção**. Cada promoção aparece na lista com **Pausar/Ativar** e **Apagar**. Quando uma promoção está valendo, o produto mostra **🏷️ Promoção agora** na lista de produtos. Se um produto tem várias promoções valendo ao mesmo tempo, vale a mais barata. A promoção aparece no cardápio do balcão e do cliente (o preço antigo fica riscado) e a venda guarda o preço da hora.

**Promoções convertidas (29/11/2026):** seis produtos que eram cópias com "PROMO" no nome (Mukifo, Jagerbomb, Kurtz n' Coke, Kit dos Guri, Litrão Brahma e Litrão Original) viraram promoção do produto normal, mas ficam **pausadas**. Para cada um: abra o produto → **🏷️ Promoção** → marque os dias e o horário → **Ativar**. Enquanto não ativar, o produto normal vende pelo preço cheio.

**Só aparece em (produto que é promoção):** para um produto que já é uma promoção em si, com receita própria (ex.: "PROMO HEINEKEN LATÃO"), a seção **Só aparece em** define a janela em que ele existe: dias, horário e datas. Fora dela, o produto some do cardápio e não pode ser vendido ("Fora do horário da promoção."). Sem marcar nada, ele fica sempre disponível. Depois de salvar, o botão **Sempre** tira a janela.

### Embalagem por canal (salão e delivery) {modulo=produtos}
**Onde achar:** Gestão → **Produtos e lucro** → toque no produto → role até o fim da ficha. No cadastro do produto, logo abaixo da **Ficha**, há o bloco **📦 Embalagem (opcional)**: **🍽️ Embalagem do salão** e **🛵 Embalagem do delivery**. Só entra se você adicionar (refrigerante, por exemplo, pode ficar sem). O produto continua **um só** no cardápio, sem duplicar.
- Venda do **balcão ou do app** gasta e custa a ficha + a embalagem do **salão**. Venda do **iFood/99Food** gasta e custa a ficha + a embalagem do **delivery**.
- Na lista de Produtos, quando o delivery custa mais, aparece "delivery R$ …" embaixo do CMV. No **Desempenho**, o CMV de cada venda já considera o canal dela.
- Trocou o preço da embalagem? Muda em um lugar só (o insumo) e vale para todos os produtos.

### Combos {modulo=combos}
Pacotes de produtos com preço próprio. A baixa de estoque desce nos itens de dentro do combo.

**Item arquivado:** se algum produto dentro do combo for arquivado (Produtos → Arquivados), o combo **some do cardápio** (balcão e app do cliente) e não pode ser vendido: o sistema responde "Este combo tem um item que saiu do cardápio.". Quem já tem o combo na comanda pode tirar do pedido. Restaure o produto para o combo voltar.

### Níveis (alertas de estoque) {modulo=niveis}
Define, por item, com quantas embalagens o sistema avisa que está acabando.

### Fotos {modulo=fotos}
Grade de fotos de produtos e insumos, com filtro "só os que faltam", tirar ou escolher a foto e remover. Toda foto fica no formato **4:3** (o mesmo do cardápio do cliente).

**Como ajustar a foto (Ajustar foto):** ao escolher ou tirar uma foto, abre a tela **Ajustar foto** com um quadro 4:3. O que aparece dentro do quadro é exatamente o que vai para o app.
- **Mover:** arraste a foto com o dedo (ou com o mouse).
- **Aproximar e afastar:** pinça com dois dedos, a roda do mouse, ou a barra **Tamanho** (à esquerda, a foto **cabe inteira**; à direita, **4×**).
- **↺ Girar:** gira a foto 90 graus.
- **Centralizar:** volta a foto para o meio.
- **Salvar** grava a foto; **Cancelar** (ou Esc) desiste sem mudar nada.
- Embaixo do quadro aparece uma prévia com o nome e o preço, como no cardápio.

A foto original fica guardada. Para mudar o recorte depois, toque no item (ou no produto, em **Editar**) e em **Ajustar enquadramento**: a foto original abre com o recorte que você tinha salvo. Foto antiga, que já foi cortada antes, abre do jeito que está.

**Enviar várias fotos**: escolha vários arquivos de uma vez; cada um vai para o item que tem o nome parecido com o do arquivo (ex.: `caipirinha-de-limao.jpg`, `Heineken.png`). Elas entram centralizadas em 4:3, sem abrir o ajuste de cada uma. Depois, toque no item e em **Ajustar enquadramento** para ajustar. Arquivo que não acha item, ou que combina com mais de um, é listado para você renomear ou subir pelo toque no item.

### Registrar {modulo=registrar}
Registro de compras, contagem de estoque e importação do relatório de vendas.

### Adicionais e opcionais {modulo=produtos}
- Aba **Adicionais** (grupo Cardápio). Um **grupo** é uma escolha que aparece ao tocar no produto, na venda e no app. Ex.: "Acompanhamento" (mínimo 1, máximo 1: Feijão, Batata, Arroz) ou "Adicionais" (mínimo 0, máximo 3: Ovo frito + R$ 4,00).
- Cada **opção** é um produto que já existe, com preço próprio no grupo (0 = incluso). O estoque sai pela ficha desse produto.
- Em "Produtos que oferecem este grupo", marque os produtos e toque em **Salvar produtos**.
- Opção arquivada ou esgotada some sozinha. Grupo obrigatório (mínimo 1 ou mais) sem nenhuma opção disponível tira o produto do cardápio.
- No pedido, o opcional aparece embaixo do item ("+ Ovo frito"); na Produção, aparece no nome do item e a receita dele vem junto. O −/+ da venda mexe na linha inteira.
- **Comida da equipe:** em Produtos, marque "Comida da equipe (interno)" para o prato sumir do cardápio, da venda e do app.

### Fornecedores e Clientes {modulo=fornecedores,clientes}
- **Fornecedores:** cadastro e contatos, **confiança na entrega** (🟢 muito, 🟡 razoável, 🔴 pouco) e **prazo de entrega** em dias. A coluna Itens mostra quantos itens ele fornece como principal (+ os em que ele é opção). Dentro do fornecedor, "Itens deste fornecedor" abre a janela do item com o histórico de compras. No fim da aba, **Folga extra por confiança** (só o Dono muda).
- **Clientes:** lista de quem tem conta no app, pontos e nível, saldo da carteira e ajuste de saldo. O cliente enxerga só o **nível** (de Caramelo a Nota de 200), nunca os pontos nem quanto gastou.

### Desempenho {modulo=desempenho}
Relatórios e indicadores: vendas, tempos de preparo por etapa, CMV e comparativos.

### Relatórios — `/relatorios.html` {modulo=desempenho,financeiro}
No ☰ Menu, grupo **📑 Relatórios** (quem tem Desempenho ou Financeiro). Escolha o período no alto: **Hoje**, **7 dias**, **30 dias** ou as datas que quiser.
- **📈 Vendas por período:** faturamento, vendas, ticket médio, lucro bruto e cancelamentos, comparados com o período anterior do mesmo tamanho; tabela por dia, formas de pagamento e canais.
- **🍹 Itens vendidos:** todos os produtos vendidos, do que mais faturou ao que menos: quantidade, faturamento, % do total, lucro e margem (margem abaixo de 50% fica em vermelho); e o total por categoria.
- **🧭 Relatório gerencial:** **atrasos no preparo**. Cada produto tem um **tempo de preparo** (cadastro do produto; quem não tem usa o padrão geral). O atraso conta do toque em **▶ Começar a preparar** no KDS até o item ficar pronto. Exemplo: caipirinha combinada em 15 minutos que saiu em 20 = 5 minutos de atraso. Mostra os atrasos **por bebida e prato**, **por pessoa** (quem estava logado no KDS), **por horário** e os 10 maiores atrasos, para decidir se é caso de treino (a receita) ou de organização (limão longe, equipamento fora do lugar, pouca gente no horário). Também traz os **cancelamentos por motivo** e a lista de produtos sem tempo de preparo cadastrado.
- **⚙️ Configurações** também está no ☰ Menu, grupo ⚙️ Sistema: leva direto para Gestão › Sistema.

### Início: frase do dia, roda e sugestões para lucrar mais
Ao abrir o Início aparece a **frase do dia** (são 365, uma por dia) e a **Roda**: cada dia em que você abre o sistema soma na sua sequência, e a corda sobe como na capoeira (Crua, Amarela, Laranja, Azul, Verde, Roxa, Marrom, Vermelha). A segunda-feira, com o bar fechado, não quebra a sequência. A roda fica guardada no seu aparelho.

Para quem vê números, o comentário do Início também compara o **faturamento** do mês com o mês passado e com o mesmo mês do ano passado e lança o desafio do melhor mesmo dia da semana. Abaixo vem **💡 Sugestões para lucrar mais**, calculadas só com dados reais dos últimos 56 dias. Cada sugestão mostra o **lucro estimado em R$ por semana** (com a faixa do pior ao melhor caso) e a **confiança** (alta quando o bar já vendeu o produto por preços diferentes, por exemplo numa promoção antiga; "estimativa" quando ainda usa o padrão da categoria). O que o sistema considera:
- **Quanto a venda reage ao preço** de cada produto (medido nos dias em que ele foi vendido mais barato ou mais caro, corrigido pelo movimento do dia).
- **Ponto de empate:** quanto a venda precisa subir para o desconto se pagar. Só sugere o desconto que dá mais lucro (não mais venda), de 5 em 5%, até 30%, sem deixar o custo passar de 45% do novo preço.
- **Horário e dia fracos:** a promoção vale só no happy hour antes do pico ou no dia mais fraco, para não dar desconto a quem viria de qualquer jeito no horário cheio; conta também o que o cliente a mais pede junto.
- **Reajuste de preço** do que vende bem e muda pouco com o preço (sem dado próprio, no máximo +5%).
- **Combo** do produto mais pedido com um item de margem boa que quase nunca vai junto no mesmo pedido.
- **Clima:** promoção de um dia só para bebida gelada no calor ou prato quente no frio.
- **Promoções que já estão valendo:** compara o lucro do produto no horário da promoção antes e depois; se deu prejuízo, aparece **⛔ Pausar promoção**; se funcionou, aparece ✅.
- **Estoque parado:** insumo para mais de 45 dias ganha prioridade nas promoções do produto que usa.

Cada sugestão com ação tem um botão grande: **⚡ Implementar promoção**, **💲 Aplicar novo preço**, **🤝 Criar combo** ou **⛔ Pausar promoção**. O sistema mostra o que vai fazer e pede confirmação; ao confirmar, a mudança já vale no balcão, no salão e no app. Toda promoção sugerida tem **prazo de 4 semanas** (a de clima, só o dia). Depois de aplicar, aparece **Desfazer** (a promoção é pausada, o preço volta, o combo sai do cardápio). Para implementar promoção e preço é preciso a permissão **Produtos e lucro**; para combo, **Combos**. Tudo fica na Auditoria. Precisa de pelo menos 2 semanas de vendas e da ficha técnica (custo) do produto.

### Início: pareceres (passado e futuro)
Para quem vê números, o Início mostra dois quadros calculados com o histórico de vendas (inclusive o importado do caixa), o clima de cada dia e o calendário:

- **🚀 Ideias para os próximos dias:** a previsão de faturamento de cada um dos próximos 7 dias (pelo normal daquele dia da semana nas últimas 8 semanas, ajustado pela chuva, pelo calor e pelos feriados, com o efeito que eles tiveram aqui), quanto o mês deve fechar e a comparação com o mês passado e o mesmo mês do ano passado, quanto falta por dia para bater o ano passado, como foi o mês que vem no ano passado, feriados e jogos que vêm, avisos de chuva e calor, e ideias com valor em R$ (subir o ticket, melhorar o dia mais fraco, happy hour, turno do dia).
- **🔎 O que o passado mostra:** faturamento dos últimos 12 meses com o melhor e o pior mês, a tendência dos últimos 3 meses (separando movimento e ticket), se as últimas 2 semanas estão acima ou abaixo do normal, os dias da semana e os horários que mais rendem (com gráficos), quanto a chuva, o calor e o frio mudam o caixa, o efeito de feriados, vésperas e jogos, e o recorde.

Os números são recalculados a cada 30 minutos.

### Sistema (configurações, versão e autores)
Na Gestão, o grupo **Sistema** reúne todas as configurações em cartões (conta, fornecedores, alertas, lista de compras, Pix, fiscal, canais, impressão, mesas, planilhas, auditoria e este manual). Em **Sobre o sistema** ficam a versão atual, os autores e o contato do criador (V, WhatsApp +55 51 99609-1650).

### Funcionários e escala — `/funcionarios.html` {modulo=funcionarios}
No ☰ Menu → 🗂️ Administrativo → **👷 Funcionários e escala**. Três abas:
- **📅 Escala:** uma linha por pessoa e uma coluna por dia da semana (◀ ▶ troca a semana). Toque num dia e escolha **Trabalho** (chegada, saída e intervalo; saída antes da chegada = sai no dia seguinte), **Folga**, **Falta** ou **Atestado**. **Usar o horário padrão** preenche com o horário do cadastro. Enquanto você escolhe, aparece a conta do dia (horas, hora extra, horas noturnas). Dia em branco conta como folga. As férias aparecem sozinhas (🏖️). A coluna **Semana** soma as horas, os dias e as folgas. **📋 Copiar a semana anterior** repete a semana passada (só nos dias em branco). **🖨️ Imprimir** sai só a tabela, para pendurar na parede.
- **Avisos da CLT ao montar:** quando uma mudança **fere a lei**, o sistema **não salva** e mostra o porquê, com três botões: **Ajustar**, **Salvar mesmo assim** (o aviso fica na lista) e **Salvar e desconsiderar a CLT** (marca o dia como "sem CLT"). Embaixo da tabela ficam os avisos da semana: ⛔ fere a CLT, ⚠️ atenção (pode, mas com condição) e ℹ️ para saber. O dia com problema fica com a borda vermelha (ou amarela).
- **O que o sistema confere:** a partir de **16/12/2026** (Emenda Constitucional 141/2026, fim da escala 6x1) **42 h por semana e duas folgas por semana**; a partir de 16/12/2027, 40 h (antes de 16/12/2026: 44 h e uma folga). 8 h por dia mais até 2 h extras (mais de 10 h fere a lei; de 8 h a 10 h é hora extra com acordo e 50% a mais). Intervalo: mais de 6 h pede 1 h (menos de 1 h só com convenção coletiva, mínimo 30 min); de 4 h a 6 h pede 15 min; mais de 2 h só com acordo escrito. 11 h de descanso entre um dia e outro. No máximo 6 dias seguidos de trabalho. Domingo de folga pelo menos 1 vez a cada 3 semanas (empregada mulher: a cada 15 dias, se marcado no cadastro). Trabalho em feriado: pagar em dobro ou dar folga em outro dia. Entre 22 h e 5 h: adicional noturno de 20%. Dia de trabalho dentro das férias.
- **Desconsiderar a CLT:** de três jeitos. (1) No cadastro, contrato **Extra (sem CLT)**: os avisos aparecem, mas não barram nada. (2) Num dia: **Desconsiderar a CLT neste dia** (extra, troca combinada…). (3) Na tela toda: a chave **Regras da CLT ligadas/desligadas** em cima da tabela. O que foi desconsiderado aparece em "🚫 Desconsiderados", para ninguém esquecer.
- **🏖️ Férias:** **＋ Marcar férias** (quem, primeiro e último dia). Confere: cada parte com 5 dias ou mais, no máximo 3 partes e uma delas com 14 dias ou mais, no máximo 30 dias, e não começar nos 2 dias antes de feriado, domingo ou folga. Com a **data de admissão** no cadastro, avisa até quando as férias precisam ser tiradas (depois disso a lei manda pagar em dobro). Também aqui dá para salvar mesmo assim ou desconsiderar a CLT.
- **👥 Cadastro:** nome, função, contrato (CLT ou Extra), data de admissão, horário padrão (chegada, saída e intervalo), "empregada mulher: domingo a cada 15 dias" e ativo. É a **mesma equipe** das Tarefas e produções (quem é cadastrado num lugar aparece no outro).
- **Quem vê:** o Dono sempre; para gestores, o Dono liga o módulo **Funcionários** na aba Conta (vem desligado). O sistema avisa, mas não substitui o contador: convenção coletiva do sindicato pode ter regras próprias (banco de horas, 12x36, intervalo).

### Atividades
Aba para o superadmin: registro de quem fez o quê no sistema.

## 3. Financeiro {modulo=financeiro,caixa}

### Caixa do turno {modulo=caixa}
Qualquer pessoa logada lança **sangria** (tirar dinheiro do caixa) e **suprimento** (pôr dinheiro) e fecha o caixa contando o dinheiro. O sistema mostra a diferença entre o esperado e o contado. O dia do turno vira às 6h da manhã.

### Contas a pagar {modulo=financeiro}
- Cadastre contas (aluguel, luz, fornecedores). Marque **repete todo mês** nas fixas e use **Gerar contas do mês**.
- **Paguei** dá baixa. A lixeira apaga.
- **Nota fiscal da conta:** o botão **🧾 Lançar NF** guarda a chave de acesso (44 números, conferida pelo dígito verificador), número, série, emissão e CNPJ do fornecedor. Ao colar a chave, número, série e CNPJ preenchem sozinhos. A mesma nota não entra em duas contas. Dá para anexar a foto ou PDF da nota (até 900 KB) e consultar o CNPJ na Receita Federal.

### Resultado do mês, Fluxo de caixa e Taxas {modulo=financeiro}
- **Resultado do mês:** faturamento menos taxas, custo das mercadorias e despesas.
- **Fluxo de caixa:** o que entra e sai por semana, com contas vencidas e o que a casa tem a receber (pelos prazos de cada forma de pagamento).
- **Taxas:** o quanto cada forma de pagamento (Pix, débito, crédito, dinheiro) cobra e em quantos dias o dinheiro cai.

## 4. Venda no balcão {modulo=venda}
- Produtos por categoria, com botões grandes. Escolha a forma de pagamento (Pix, débito, crédito ou dinheiro) e, quando houver mais de uma maquininha, qual delas.
- Dinheiro: o sistema calcula o **troco**.
- O pedido pago desce para a **Produção** e dá baixa no estoque pela ficha técnica.
- A **trava de estoque** impede vender o que não tem (pode ser desligada).
- **Cobrar no celular** (aproximação do cartão): o celular de quem está logado vira a maquininha, pelo app InfinitePay. Toque em **📱 Cobrar no celular (aproximação)** no cobrar, escolha **Débito** ou **Crédito** e aproxime o cartão do celular. Quando o pagamento volta, a venda fecha sozinha; se o app não abrir, aparece o aviso para instalar. Se a cobrança ficar pendente, use **📱 Abrir no celular de novo**. Só aparece com a maquininha no celular ligada (ver abaixo).

- **BALCÃO — mais fácil de usar:** o botão de cobrança mostra o valor e a forma (“Cobrar R$ 42,00 no Pix”); cada produto já no pedido mostra **×N** no canto; esgotado fica listrado com “ESGOTADO”; “Descartar pedido” pergunta com botões grandes; vindo do Salão aparece **← Voltar ao Salão**; no celular o total e o **Cobrar** ficam sempre à vista. Avisos aparecem no alto da tela.

## 4.1. Salão (mesas) {modulo=salao}
Tela `/salao.html` (menu **🪑 Salão (mesas)**), feita para o celular do garçom.
- Mostra todas as mesas: **verde = livre**, **laranja = ocupada** (com total, quantidade de itens e há quanto tempo está aberta). Atualiza sozinha a cada 15 segundos.
- **Mostrar:** três botões no alto, **Todas · Ocupadas · Livres** (o aparelho lembra a escolha).
- **🗺️ Mapa do salão · ☰ Lista:** no **Mapa**, as mesas aparecem no desenho do salão, cada uma no seu lugar, numa grade (colunas × linhas). Na **Lista**, aparecem em fileira, como antes. O aparelho lembra a escolha. Com o filtro Ocupadas ou Livres, as outras mesas ficam apagadas no mapa.
- **✏️ Arrumar o mapa** (só o gerente e o dono): escolha quantas **colunas** e **linhas** tem o salão (de 1 a 20, botões − e +). Toque numa mesa e depois na casa vazia para onde ela vai; tocar em outra mesa **troca as duas de lugar**; **Tirar do mapa** devolve a mesa para a lista "sem lugar". Toque em **Salvar o mapa**. Mesa nova começa sem lugar; mesa tirada do salão libera a casa. Não dá para encolher a grade se tiver mesa na última coluna ou linha.
- **Mesa livre:** toque nela. O sistema pergunta **“Abrir Mesa X?”**; confirmando, abre a conta e leva para o **BALCÃO** já na conta dela, para lançar os itens.
- **Mesa aberta há mais de 2 horas** fica com borda vermelha e o relógio ⏱ no aviso.
- **Mesa ocupada:** toque nela e escolha o que fazer. Quando a conta é paga, a mesa volta a ficar livre.
  - **🍸 Lançar itens e cobrar (BALCÃO):** abre a conta da mesa no BALCÃO.
  - **➗ Dividir a conta:** informe quantas pessoas. O sistema mostra a parte de cada uma (os centavos que sobram vão para as primeiras) e o botão **Cobrar** de cada parte abre o BALCÃO já com aquele valor. O que já foi pago é descontado.
  - **🖨️ Imprimir a conta:** cupom de 58 mm com itens, total e o que já foi pago (não é documento fiscal).
  - **⋯ Mais…:** guarda as ações raras (Trocar de mesa e Juntar contas); **← Voltar** volta às principais.
  - **🔀 Trocar de mesa:** passa a conta para uma mesa **livre**.
  - **🧩 Juntar contas:** passa os itens desta mesa para a conta de outra mesa ocupada. Só junta se a conta de origem ainda não tem cobrança.
  - **🧑‍🍳 Garçom da mesa:** o garçom começa sendo quem abriu a mesa; dá para passar para outra pessoa. O nome aparece no mapa.
- Cada mesa tem **uma conta aberta por vez**; tocar de novo não cria conta repetida.
- **⚙️ Cuidar das mesas** (só **gerente e dono** veem; o servidor também recusa para os demais): crie várias de uma vez (Mesa 1, Mesa 2…) ou uma com nome próprio (Varanda 1). Só dá para **tirar mesa livre**.
- Venda de mesa conta como **salão** no CMV (embalagem do salão). O **superadmin** liga ou desliga o módulo Salão em Pessoas e permissões; por padrão vale para Gestor e Caixa.

## 5. Produção {modulo=producao}

Cartões compactos. Cada pedido mostra o **horário previsto de entrega** (🕒 entrega 21:35), calculado na hora do pagamento pela fila e pelo tempo de preparo; quando passa da hora, fica vermelho ("era 21:35"). Na coluna RECEBIDO **nenhum pedido mostra a receita**, só os itens (o mais antigo em cima; os outros recuados). A receita aparece quando você toca em **▶ Começar a preparar** e o pedido passa para EM PRODUÇÃO.
- **Fila do KDS:** em cada coluna o pedido **mais antigo fica em cima**. Passou de **10 min** o cartão ganha borda amarela e ⏰; passou de **20 min** a borda fica vermelha e pulsa devagar. O botão do pedido diz **“✔ Tudo pronto — avisar cliente”**; cada item tem o seu **“✔ Item pronto”** (quando todos os itens estão prontos o cliente é avisado sozinho).
- **Som do KDS:** se o botão diz **“🔇 Toque aqui para ligar o som”**, o navegador ainda não liberou o som; um toque em qualquer lugar da tela resolve e ele passa a **“🔔 Som ligado”**.
- Os avisos (“Cliente avisado…”) aparecem **embaixo do cabeçalho**, nunca sobre os botões.
- **Cancelar pedido:** botão "✖ Cancelar pedido" no fim de cada cartão (para quem tem a permissão **Cancelar pedidos**; vem ligada para gerentes). O motivo é obrigatório. Se o pedido já foi pago, escolha como o dinheiro volta: no **saldo do cliente** (só quem tem conta; pago com saldo volta sozinho), **devolvido no balcão** ou **sem devolução**. Marque se os itens voltam para o estoque (vem marcado quando ainda não começou o preparo). Os pontos do cliente daquele pedido saem. O cliente vê "Pedido cancelado pelo bar".
- **📜 Cancelados:** histórico dos últimos 30 dias — número, itens, cliente, motivo, quem cancelou, quando, quanto tinha entrado e como voltou. Não dá para apagar.
- Quadro com três colunas: **Recebido**, **Em produção** e **Entregue**.
- Cada pedido mostra o tempo de espera. É possível marcar **pronto por item** e fazer **entrega parcial** (REP 1, REP 2…), quando só parte do pedido ficou pronta.
- O cliente é avisado quando o pedido fica pronto: vibração e som na tela, e notificação no celular quando os avisos push estão configurados.
- No balcão, a entrega confere o **QR** do cliente. Pedido do app que ainda não foi pago aparece como **não pago**: não entregue.

## 5.1. Tarefas e produções {modulo=atividades,producao}
Tela `/atividades.html` (menu **✅ Tarefas e produções**), feita para o celular.
- **Hoje:** as atividades do dia em ordem de prioridade e horário limite, com o tempo e quem pode fazer. Produção mostra quanto fazer (a mesma quantidade da lista de produção). Toque em **✅ FEITO**, escolha quem fez (e, na produção, quanto saiu): fica gravada a hora e a pessoa. Atividade que passou do horário e não foi feita fica **vermelha**.
- **Produção feita entra no estoque** (e, se o item tiver ficha de produção, os ingredientes saem). Marcar FEITO de novo não duplica; **Desfazer** devolve o estoque com um lançamento contrário (nada é apagado).
- **Amanhã: quem chega:** o sistema soma o tempo de cada atividade, divide entre quem pode fazer (maior prioridade primeiro, quem está mais livre pega) e conta para trás a partir do horário limite. Mostra a hora de chegada de cada pessoa e o que cada um faz. O mesmo resumo aparece no **Caixa do dia** (Fechar o caixa): "Amanhã: Vinícius 16:40, Alemão 17:20 (2 h 10 de pré-produção)".
- **🍽️ Comida da equipe:** escolha o prato e quantos. O estoque sai pela ficha, sem venda; o custo aparece no Financeiro → Resultado do mês como "Comida da equipe (consumo interno)".
- **⚙️ Cadastro** (módulo Atividades; o Dono sempre): **Equipe** é só uma lista de nomes, sem login. **Atividades**: nome, tipo (tarefa com tempo fixo, ou produção com minutos por unidade do item), horário limite, prioridade (Alta, Média ou Baixa; Alta vem primeiro), dias da semana e quem pode fazer (nenhum marcado = qualquer um). Desativar tira da lista sem apagar o histórico.

- **Opcional e foto (cadastro da tarefa):** marque **Tarefa opcional** para ela não ficar atrasada nem mexer no horário de chegada. Em **Foto ao concluir** escolha sem foto, opcional ou **obrigatória** (a tarefa só conclui com foto, tirada na hora pelo celular). A foto fica no FEITO do dia: toque em **📷 Ver foto**. O gestor pode ver as tarefas realizadas de outros dias em **Ver outro dia**.
- **Imprimir as tarefas de amanhã:** na aba **Amanhã: quem chega**, o botão **🖨️ Imprimir tarefas de amanhã** abre a impressão do celular ou do computador.

### Ajustes da Produção
No topo de `/producao.html`: **👥 − / +** = quantas pessoas estão preparando agora, e a **margem do tempo** (tempo exato, +5, +10 ou +15 min). Com margem, o tempo aparece como faixa no app e na venda: "5 a 15 min".

### Tempo estimado de verdade
- A estimativa olha a **fila do dia**: o tempo dos itens ainda não prontos dos pedidos pagos antes, mais o do pedido, dividido pelas **pessoas preparando** (👥 no topo da Produção) e multiplicado pelo **fator do dia** (tempo real ÷ estimado dos últimos 10 pedidos prontos, entre 0,5 e 2). Assim, atraso ou adiantamento corrige os próximos sem virar bola de neve.
- No app, antes de pedir: "⏱ Fica pronto em X min". Depois de pagar: "Fica pronto por volta de 21:40" (a estimativa fica gravada no pedido). No balcão, a mensagem de venda fechada mostra o número e o tempo.

### Telão (TV) — `/telao.html`
Página pública para a TV do bar: colunas **Preparando** e **Pronto — retire!** só com os números dos pedidos (nada de nome ou valor). Um bipe curto quando um número fica pronto (toque uma vez em "Tocar som"); o número some 3 minutos depois de retirado.

### Impressão por setor — `/impressao.html`
- Cada setor (Drinks, Bebidas, Cozinha, Balcão) usa um celular ou tablet Android com o app gratuito **RawBT**, pareado com a impressora Bluetooth do setor.
- Abra `/impressao.html` nesse aparelho, escolha o setor e toque em **Começar**. A cada 5 segundos ela busca os itens pagos do setor e manda o cupom (58 mm, com número, mesa/cliente, itens e opcionais). Cada item sai uma vez só. "Imprimir um teste" confere a impressora.
- O setor de cada produto vem da categoria; dá para escolher outro em Produtos → "Setor de preparo".
- Marque "Este aparelho também imprime o comprovante do balcão" no aparelho do caixa: depois de cada venda aparece o botão **🖨️ Comprovante** (número do pedido e tempo estimado).
- A impressora da própria DX8000 só pelo app POS (fase 3).

## 6. App do cliente
- **A primeira tela é o cardápio.** Não precisa de conta para pedir: o cliente digita só o nome (o celular é opcional). A conta é opcional, no botão **Entrar** do topo; ela fica salva no aparelho. Para criar a conta, o cliente digita **nome, e-mail, senha** e aceita os termos; o celular é opcional. Para entrar, digita o **e-mail** e a senha (e pode usar o Google, quando configurado). Quem já tinha conta só com celular entra tocando em "Conta antiga, sem e-mail? Entre com o celular"; depois disso aparece a tela **"Cadastre seu e-mail"**, que só deixa seguir depois de salvar o e-mail.
- **Esqueci a senha (cliente):** digite o e-mail e toque em **"Mandar código"**. O código de 6 dígitos chega no e-mail e vale por 10 minutos. Sem e-mail configurado no sistema, a tela avisa: "Peça no balcão". Conta sem e-mail: o código sai no balcão (botão "Gerar código de recuperação" em Clientes).
- **Pedir:** o cliente escolhe os itens, paga no Pix ou com saldo e **só então** o pedido é aceito. O QR do pedido é validado no balcão.
- **Me avisa no WhatsApp (sem conta):** depois de pagar, a tela do QR mostra o botão verde **📲 Me avisa no WhatsApp quando ficar pronto** e uma caixa opcional "Quero receber novidades, promoções e convites". O WhatsApp abre com `MUKIFO <código>`; o cliente só toca em Enviar. O bar responde "Fechado! Te aviso aqui quando o pedido ficar pronto" e, quando a Produção marca o pedido (ou um item) como pronto, manda o aviso. Com isso o número fica **confirmado** e entra na lista de contatos (tabela `contato_whats`); só quem marcou a caixa entra nas novidades. Quem responder **SAIR** sai das novidades. Sem o WhatsApp ligado (`WHATSAPP_NUMERO`), o botão não aparece.
- **Pedidos desligados:** quando o Dono desliga o módulo **Venda**, o app mostra a faixa "Os pedidos pelo celular estão desligados agora. Peça no balcão." e o botão fica como "Pedidos desligados". Pedido novo, pagar com saldo e recarga são recusados. Pedido que já foi pago continua valendo (status, QR e retirada).
- **Vários pedidos:** com um pedido feito, o cliente continua no cardápio e pode fazer outros. O botão 🧾 no topo mostra os pedidos abertos (fica verde quando algum está pronto); tocando, volta para o QR. O aviso de "pronto" toca mesmo com o cliente olhando o cardápio.
- **Botão voltar do celular:** volta um passo (do carrinho ou do pedido para o cardápio, do setor para a lista de setores). Só sai do app quando já está no começo do cardápio.
- **Carteira:** saldo pré-pago por recarga via Pix. O saldo pode ser usado nos pedidos e na inscrição de campeonatos.
- **Níveis de cliente:** não aparecem mais no app do cliente (cartão de convite, nível no botão e tela de níveis). O cálculo continua por trás e o painel Clientes ainda mostra. Nunca aparecem pontos ou valores gastos.
- Atalhos no topo: 🏆 campeonato e 🎱 fila da sinuca.
- **Celular confirmado (cliente):** na área da conta, o cartão **📱 Seu celular** mostra **✅ Celular confirmado!** ou o botão verde **📲 Confirmar pelo WhatsApp**. O app mostra um código de 6 dígitos (vale 10 minutos) e o botão **Abrir WhatsApp e enviar**: toque em Enviar, sem mudar a mensagem. A tela confere sozinha, a cada 3 segundos. Depois de criar a conta, o app oferece a confirmação, com o botão **Agora não**. Se o celular já for de outra conta, a tela avisa: "Fale no balcão". O bar nunca manda mensagem; é o cliente que envia.

## 6.1. Pagamentos pelo celular do cliente
O Pix do app é gerado com um código copia e cola e um QR. O sistema funciona de três jeitos:
1. **Com gateway** (Mercado Pago ou Woovi): o pagamento é aprovado sozinho.
2. **Pix direto na chave** com o **Monitor de Pix** (seção 9).
3. **Pix direto na chave, sem monitor:** a equipe confirma o pagamento à mão.

## 7. Campeonato de sinuca {modulo=campeonato}

### Para o jogador (`/campeonato.html`)
- Vê os campeonatos e as **modalidades** (por exemplo Bola 8, Bola 9).
- Se cadastra na modalidade e paga a inscrição por **Pix** ou **saldo**. Só entra na chave depois de pago.
- Acompanha a **chave** e o **placar ao vivo** (atualiza sozinho) e o **ranking** com pontos por colocação.
- **Ao vivo agora:** no topo, os jogos que estão na mesa, com placar grande e o número da mesa.
- **A chave:** árvore com as fases lado a lado e linhas ligando cada jogo ao próximo. O caminho de quem venceu fica destacado e o campeão aparece no fim, com 🏆. Quem folgou na 1ª rodada já aparece direto na fase seguinte.
  - **Navegar:** arraste para os lados ou toque nas abas das fases (Oitavas, Quartas, Semifinal, Final, 🏆). A chave abre na fase que está acontecendo. Os botões − e + mudam o tamanho, e o aparelho lembra a escolha.
  - **Seguir um jogador:** toque no nome e os jogos dele ficam destacados. Quem entrou com a conta já aparece destacado. Toque de novo para parar de seguir.
  - A tela atualiza sozinha sem piscar e sem perder o ponto onde você estava.

### Score, níveis e chave justa
- **Score:** cada jogador tem um score que começa em 1000 e muda a cada jogo terminado, no estilo do xadrez (Elo): ganhar de quem é melhor sobe muito, ganhar de quem é pior sobe pouco, perder desce. Vale para quem tem conta e para quem joga só pelo balcão (pelo nome: escreva sempre igual).
- **Níveis:** Novato (menos de 3 jogos), Bronze, Prata (1025+), Ouro (1075+), Platina (1150+), Diamante (1250+). Aparecem como bolinha colorida na chave e na lista de inscritos, e em Ranking → "Níveis dos jogadores".
- **Título especial:** na lista de inscritos, o botão 🏅 dá a um jogador um título no lugar do nível, com ícone (padrão: 🐭🧠 "Pinky e Cérebro", roxo). Aparece na chave, na lista e no ranking; o score continua contando. Clique de novo no 🏅 para tirar ou trocar. Vale para o jogador em todos os campeonatos (ligado à conta, ou ao nome se for de balcão).

### Ranking de toda a sinuca (campeonato + mesa)
- O mesmo score (Elo) vale para os jogos de campeonato e para os jogos da mesa no dia a dia. O ranking aparece no fim da tela da fila (`/sinuca.html`) e em Campeonato → Ranking.
- **Como entra um jogo da mesa:** ao liberar a mesa, quem jogou vê "Quem ganhou?", escolhe o adversário pelo nome e toca em "Eu ganhei" ou "Eu perdi". O adversário recebe "Confere?" no celular dele; ao confirmar, o jogo conta. "Não foi assim" manda o caso para o balcão.
- **No balcão** (`/mesas.html`, "Resultados da mesa para conferir"): ficam os jogos contra quem não tem cadastro, os contestados e os que o adversário não respondeu em 1 hora. Botões "Vale" e "Não vale". Também dá para **lançar um jogo agora** informando os dois nomes e quem ganhou.
- **Contra fraude:** só vale depois de confirmação; máximo de 10 resultados por hora por pessoa; a mesma dupla conta no máximo 6 jogos por dia. Jogo pendente ou contestado não mexe no score.

### Placar online (`/placar.html`)
- Placar estilo fliperama, aberto para todos, sem login: posição, jogador, **jogos**, **vitórias**, **% de aproveitamento**, score e nível. Mostra 🔥 quem está numa sequência de vitórias e o recorde de cada um.
- Abas de período: **Hoje**, **7 dias**, **Mês** e **Sempre**. Ordenar por **Score**, **Vitórias**, **Jogos** ou **Sequência**. Jogos e vitórias são do período; o score é a pontuação geral do jogador.
- Conta campeonatos e jogos da mesa já confirmados (ver "Ranking de toda a sinuca").
- **Para a TV do bar:** abra `/placar.html?tv=1`. Letras grandes, atualiza sozinho a cada 15 segundos e passa de período (hoje, 7 dias, mês, sempre) a cada 20 segundos.
- Dá para fazer o jogo da mesa valer menos que o de campeonato: guarde em `configuracao` a chave `sinuca_peso_mesa` com um valor entre 0 e 1 (ex.: 0.5). Sem a chave, vale igual.

- **Formato da chave** (escolhido ao criar a modalidade, ou em "Formato da chave" antes do sorteio):
  - 🎲 **Sorteio:** qualquer um contra qualquer um.
  - ⚖️ **Por nível:** na 1ª rodada se enfrentam os parecidos (1º×2º, 3º×4º…), e quem tem o maior score folga. Os dois melhores pares só se cruzam no fim.
  - 🏅 **Cabeças de chave:** os melhores ficam separados e só se encontram no fim (modelo Copa do Mundo).
- **Séries por nível:** "Dividir em séries por nível" separa os inscritos pelo score (Série A com os melhores, depois B, C, D). Cada série vira uma modalidade com chave e prêmio próprios. Só antes do sorteio, e com pelo menos 2 jogadores por série.
- **Repescagem por recompra** (opcional, por modalidade): escolha quantas vagas (1, 2 ou 4), o valor da recompra (vazio = o mesmo da inscrição) e se o dinheiro vai para o prêmio ou para a casa.
  - No sorteio, as vagas ficam guardadas na 2ª rodada ("↩ Vem da repescagem").
  - Quem perde na 1ª rodada pode recomprar uma vez: no balcão ("Recebi R$ …" no cartão "Repescagem aberta") ou pelo app, com o saldo da carteira.
  - Quando a 1ª rodada acabar, toque em "Fechar repescagem e montar os jogos": os recompradores jogam entre si (por grupo, se houver mais de uma vaga) e cada vencedor entra na vaga reservada. Se ninguém recomprar, a vaga vira W.O. e o adversário avança sozinho.
  - Quem perde na repescagem fica com a colocação da 1ª rodada. Depois que a repescagem é montada, os jogos da 1ª rodada não podem mais ser corrigidos.

### Para a equipe (`/torneio.html`)
- **Agora:** no topo da modalidade, os jogos em andamento e os que podem começar. Toque num deles para abrir o placar.
- **Chave:** a mesma árvore do jogador. Toque num jogo para abrir o **painel de placar** (de baixo para cima): − e + grandes para cada jogador, o número da mesa e "Finalizar". Jogo terminado mostra "Corrigir resultado". Feche pelo botão, tocando fora ou com Esc.
- **Convite por WhatsApp (automático):** com a izapia ligada, cada modalidade nova convida sozinha os clientes que **aceitaram receber** (LGPD) e têm celular. O botão "Convidar clientes agora" faz o mesmo para uma modalidade que já existe e não repete quem já foi convidado.
  - **Como sai:** em fila, poucas mensagens por minuto (4 por padrão), com teto por dia (80). A mensagem leva o primeiro nome, a taxa e o link do campeonato. Se as inscrições encerrarem antes, o que sobrou na fila é cancelado.
  - **Cuidado com o número:** a izapia usa o protocolo do WhatsApp Web, não a API oficial da Meta. Mandar muito, rápido ou para quem não conhece o bar pode bloquear o número. Use um chip só do bar, não o pessoal.
  - **Consentimento (LGPD):** ao criar a conta, o cliente vê uma caixa opcional, separada dos termos: "Quero receber convites de campeonato e novidades por WhatsApp". Quem não marcou não recebe nada. O cliente liga ou desliga quando quiser em Minha conta → "Convites por WhatsApp". Cada aceite e cada revogação ficam gravados com data, origem (cadastro, app ou balcão), celular e o texto exato mostrado. O cartão do campeonato mostra quantos clientes aceitaram e quantos ainda não.
  - **Quem não quer receber:** digite o celular em "Não enviar" no cartão: o cliente sai da lista e a revogação fica registrada. Se ele mesmo aceitar de novo no app, volta a receber.
  - **Ligar:** crie a conta em `app.izapia.com`, leia o QR Code com o WhatsApp do bar e guarde `IZAPIA_API_KEY` e `IZAPIA_SID` no Cloudflare. Só o superadmin liga o envio.
  - **Sem a izapia:** "Enviar manualmente" abre o WhatsApp com o convite pronto e você toca em enviar.
- Cria o campeonato (nome, data, local) e as modalidades (taxa, vagas, divisão do prêmio em %).
- Confirma Pix de inscrição à mão e inscreve gente no balcão (dinheiro ou maquininha).
- **Sorteia a chave**: fecha as inscrições. Com número ímpar, os primeiros sorteados folgam na 1ª rodada. Há disputa de 3º lugar quando há 4 ou mais jogadores.
- Lança o placar pelo celular com os botões + e −, finaliza a partida (sinuca não empata) e pode **corrigir** uma partida já finalizada.
- O prêmio é calculado sobre o que foi arrecadado e a diferença fica com a casa.

### App da sinuca (`/sinuca-app.html`): link separado com Diretor

Link para divulgar aos jogadores: **`/sinuca-app`** (ex.: `https://mukifosystem.camarim.workers.dev/sinuca-app`). Quem entra por ele só vê a sinuca.

- **Entrar:** botão **Continuar com Google**. A conta é a mesma do app do cliente (quem já tem conta entra direto).
- **Só a sinuca:** a barra do topo tem **Início, Campeonato, Fila e Ranking** (e, para o Diretor, **Mesa do campeonato** e **Mesas e fila**). Os links para o cardápio e o resto do sistema somem. O servidor também bloqueia: a conta de cliente não abre estoque, venda, clientes, financeiro nem nenhuma outra parte da gestão.
- **Diretor da sinuca:** **o primeiro que entra no app vira o Diretor**. Por isso, **o dono (ou quem vai dirigir) deve abrir o link primeiro, antes de divulgar.** O Diretor usa a **Mesa do campeonato** (criar campeonato e modalidades, inscrever no balcão, confirmar Pix, sortear, lançar e corrigir placar, repescagem) e **Mesas e fila** (mesas, chamar, tirar da fila, conduta, confirmar resultados), as mesmas telas da equipe.
- **O que o Diretor não faz:** convites automáticos por WhatsApp e marcar o local do bar (só a equipe, na gestão).
- **Passar o cargo:** no Início, cartão **Passar o cargo de diretor**: procure a pessoa pelo nome ou e-mail (ela precisa ter entrado pelo menos uma vez), toque em **Passar** e confirme. Só existe um Diretor por vez: quem passou vira jogador na hora.
- **Jogadores:** se inscrevem (Pix como sempre), veem a chave e o placar, entram na fila e informam os próprios resultados.
- **Módulo desligado:** se o Dono desligar **Campeonato** na aba Conta, o app da sinuca e o Diretor param junto.
- A equipe continua usando `/torneio.html` e `/mesas.html` com o próprio login, como antes.

**Terminou a partida?** Toque em *Finalizar*: aparece a vitória, a chave já atualizada e os **próximos jogos**. Toque em **📣 Chamar** para avisar os jogadores (quem tem conta e ativou o aviso recebe no celular, com vibração). Dá para chamar de novo pelo cartão do jogo. O jogador vê “É a sua vez!” em `/campeonato.html` e pode tocar em *Avisar quando for minha vez*.

## 8. Fila da sinuca {modulo=campeonato}

### Para o cliente (`/sinuca.html`)
1. Entre na conta (a fila é só para quem tem cadastro).
2. Toque em **Entrar na fila** e permita a localização do celular. Você precisa estar dentro do bar.
3. Quando a mesa liberar, você é **chamado**: o celular vibra e mostra o aviso (com notificação, se ativada). Você tem alguns minutos para tocar **Cheguei na mesa**.
4. Ao terminar o jogo, toque **Terminei** para liberar.
- Viu uma mesa "em jogo" que já acabou? Toque em **Terminou**. Se o jogador discordar em até 60 segundos ("Ainda jogando"), a mesa continua e quem avisou perde pontos.

### Conduta
Todo cliente começa com 100 pontos. Perde: chamado que não aparece (−15), desistir depois de chamado (−10), aviso de "terminou" falso (−25), tentativas de longe do bar (−10). Ganha: terminar um jogo (+2), aviso confirmado (+3). Com 60 pontos ou menos há **bloqueio de 24 horas** (7 dias a partir do terceiro). O cliente vê só o nível: Ótima, Boa, Atenção ou Bloqueado.

### Para a equipe (`/mesas.html`)
- **Marcar a localização do bar:** fique no meio do salão e toque **Usar minha localização como a do bar**. Sem isso a fila não abre para clientes. Ajuste o raio permitido e o tempo para chegar.
- Criar, desativar e **liberar** mesas; remover pessoas da fila; **penalizar** ou **perdoar** a conduta de um cliente; ligar e desligar a fila.

### Sinuquinha, o joguinho do caixa (`/sinuquinha.html`)
Joguinho de sinuca para passar o tempo quando o bar está parado. Abra pelo **☰ Menu → 🎱 Jogos → 🎮 Sinuquinha (joguinho)**. Não mexe em nada do sistema e não guarda nada no servidor: placar e ajustes ficam só no aparelho.
- **Mirar:** toque na mesa para onde quer jogar; ◀ ▶ ajustam fino (toque = passo pequeno, segurando acelera).
- **Força:** a barra embaixo da mesa. **Giro:** toque na bolinha branca ao lado do TACAR (em cima = seguida, embaixo = puxada, nos lados = efeito); volta ao centro a cada tacada. Depois toque em **TACAR**.
- **Botão ⚙️ do jogo** (ao lado de Tacadas): 1 ou 2 jogadores, girar a mesa, tela cheia, reiniciar, **🎲 Mesa maluca** (a mesa muda de formato e tamanho a cada tacada), **Personalizar mesa** (formato, tamanho, caçapas, bolas, cores), **Placar** (nomes, vitórias e últimas 30 partidas) e **Ajustes da física** (quanto a bola corre, elasticidade das tabelas, força máxima, mostrar ou esconder a mira).
- Com 2 jogadores: quem encaçapa joga de novo; quem erra ou mata a branca passa a vez.

## 9. Pagamentos e Monitor de Pix {modulo=financeiro}

### Gateway (`/pagamentos.html`)
- Escolha como o Pix é cobrado: **manual** (chave do bar), **Mercado Pago** ou **Woovi**. Só o superadmin troca.
- A tela traz a **tabela comparativa** de taxas (inclui Getnet, Asaas, AbacatePay, InfinitePay) e um **simulador** com o seu movimento.
- O aviso de pagamento do gateway nunca é aceito sem conferência: o sistema consulta o gateway e só aprova se estiver pago e com o mesmo valor.
- Pix pago depois que o pedido venceu não é aprovado sozinho: devolva o valor ao cliente.

### Maquininha no celular (InfinitePay) {modulo=financeiro}
Quem não quer cadastrar cartão usa o próprio celular como maquininha, pelo app InfinitePay (botão 📱 Cobrar no celular na venda).
- **Ligar**: marque **Ligada**, digite o **InfiniteTag** da conta (sem o $) e o **CNPJ** da conta do InfinitePay (só números) e toque em **Salvar**. Não são senhas, e o sistema nunca guarda dados do cartão.
- **Celular**: cada celular precisa do app InfinitePay instalado e logado na conta do bar (o dono pode criar acesso para funcionários no app). Funciona em Android com NFC e iPhone XS ou mais novo.
- **Conferência InfiniteTap** (na mesma tela, só o Dono): as cobranças pagas no celular do dia, com hora, comanda, valor, NSU, autorização e quem cobrou. Confira com o extrato do app InfinitePay (mesmo NSU e mesmo valor).
- Se o app devolver um valor diferente do cobrado, a venda **não** fecha: a linha aparece como **confira no app** e a equipe decide.
- O retorno vem do celular, por isso ele só é aceito com o link de uso único criado na venda (vale 15 minutos). Pagamento repetido com o mesmo NSU não é registrado duas vezes.

### Monitor de Pix (`/pix.html`)
Para Pix que cai **direto na chave**, sem gateway.
- Como o banco não avisa o sistema, um aviso chega por um **encaminhador de notificações** no celular do bar (ou pela API Pix do banco). O endereço e as instruções estão no topo da tela.
- O sistema procura a cobrança esperando **exatamente aquele valor** (pedido, recarga ou inscrição). Se houver uma só, sugere; se houver duas ou mais, ou nenhuma, a equipe escolhe com **Aprovar: ...**
- **Aprovação automática** (só superadmin liga) aprova sozinha apenas quando existe uma única cobrança com o valor e até o limite definido.
- Dá para **lançar à mão** um Pix visto no app do banco.
- Valor diferente nunca é aprovado: devolva ou ajuste o pedido.
- O segredo do monitor funciona como senha: quem o tem consegue forjar um pagamento.

## 10. Notas fiscais (NFC-e) {modulo=financeiro}
- Em `/fiscal.html`. A emissão vem **desligada**; nada vai à Receita enquanto não for configurada.
- **Para ligar:** contratar um emissor (Focus NFe) com certificado digital A1 e CSC da SEFAZ-RS; guardar o token na Cloudflare; informar o CNPJ e os padrões de NCM, CFOP e CSOSN (confirme com o contador); preencher os dados fiscais dos produtos; emitir em **homologação**, conferir o DANFE e só então passar para produção.
- **Emitir:** informe o número do pedido de hoje. Só pedido pago recebe nota, e a soma dos itens precisa bater com o total.
- Produto sem NCM, CFOP ou CSOSN válido bloqueia a emissão e o sistema lista quais faltam. Cada pedido tem uma nota viva só. Nota rejeitada mostra o motivo e pode ser emitida de novo.
- **Cancelar** pede justificativa de 15 letras ou mais e depende do prazo da SEFAZ.
- Ainda não existe: emissão automática ao pagar, modo offline (contingência), impressão do DANFE no balcão, NF-e (modelo 55) e NFS-e.

## 10.1. iFood e 99Food {modulo=venda}
- Em `/canais.html` ("iFood/99 →" na gestão). Cada canal vem **desligado**; o superadmin liga depois de guardar as credenciais no Cloudflare.
- **Como funciona:** o sistema busca os pedidos da plataforma todo minuto (e a cada 30 segundos enquanto a Produção está aberta). O pedido entra na **Produção** como os do app, marcado como "iFood · Nome" ou "99Food · Nome", e **dá baixa no estoque** pela ficha técnica.
- **Aceite:** por padrão o pedido é aceito na plataforma assim que chega (as plataformas cancelam sozinhas o que ninguém aceita a tempo). O superadmin pode desligar isso.
- **Andamento:** ao marcar **Preparando** e **Pronto** na Produção, a plataforma é avisada. Em `/canais.html`, "Entregador levou" ou "Cliente retirou" encerra o pedido e avisa a plataforma.
- **Cancelamento:** pedido cancelado pelo cliente ou pela plataforma é cancelado aqui e o estoque volta.
- **Vínculo dos produtos:** no cadastro do produto na plataforma, use como código externo o **número do produto no Mukifo**. Sem código, o sistema tenta o nome igual. Item sem vínculo entra no pedido, mas **não baixa estoque**: a tela mostra o aviso.
- **iFood:** precisa de cadastro de desenvolvedor no portal do iFood (a loja de teste serve para ensaiar). **99Food:** usa o padrão Open Delivery e o acesso é liberado pela 99Food a softwares parceiros.
- **Se a plataforma ficar fora do ar:** a Produção continua; o erro aparece no pedido e o sistema tenta aceitar de novo.
- **Ainda não faz:** pedidos agendados com tratamento especial, edição de cardápio e preços nas plataformas, abrir e fechar a loja pelo sistema, comissão no resultado do mês.

## 11. Excel {modulo=excel}
Aba **Excel**: exporta e importa planilhas (fornecedores, insumos, produtos, fichas, combos, contagem, taxas, despesas, compras e vendas). Importar com o código preenchido atualiza o registro; em branco cria um novo.

**Vendas do caixa (histórico):** no mesmo lugar, o cartão **Vendas do caixa (histórico)** recebe o relatório de vendas do sistema de caixa (arquivo CSV ou Excel com as colunas Venda, Data, Cliente e Total R$). Toque em **Importar CSV ou Excel** e escolha o arquivo: o sistema confere tudo em partes, mostra o período, o número de vendas, o total (e se bate com a linha de total do fim do relatório) e só grava depois de **Aplicar**. Cada venda entra com dia e hora, então o Início, os relatórios, o comparativo com o ano passado, os melhores horários e as sugestões passam a usar esse histórico. Não mexe no estoque (o relatório não tem os itens). Dia que já tem vendas lançadas no Mukifo é pulado, para não contar em dobro (com o **modo teste** ligado, as vendas de teste do app não contam para isso). Importar de novo o mesmo arquivo (ou um mais novo, que repete parte das vendas) não duplica. O superadmin pode apagar tudo o que foi importado com **↩️ Desfazer importação**. O **Zerar testes** não apaga esse histórico.

## 12. Problemas comuns
- **Cliente pagou o Pix e o pedido não liberou:** abra o Monitor de Pix e veja se o aviso chegou. Se não, lance o Pix à mão. Sem monitor, confirme o pagamento no pedido.
- **A fila da sinuca não abre:** falta marcar a localização do bar em `/mesas.html`.
- **Cliente diz que não consegue entrar na fila:** pode estar longe do bar, com GPS fraco ou bloqueado por conduta. A mensagem na tela diz o motivo; a equipe pode perdoar a conduta.
- **A nota não sai:** confira se o emissor está ligado, se há token e se todos os itens do pedido têm NCM, CFOP e CSOSN.
- **Esqueci a senha (equipe):** toque em "Esqueci a senha" na tela Entrar e use o código que chega no e-mail cadastrado. Como todo login tem e-mail, não há outro caminho pelo sistema.

## 13. Para quem mantém o sistema
- **Regra de ouro:** toda alteração no sistema entra em dois lugares: uma linha em `docs/alteracoes.md` (o que mudou e quando) e o texto correspondente neste manual (`docs/manual.md`).
- `URL_PUBLICA` (opcional): endereço do site usado nos links de confirmação de e-mail. Sem ele, o link usa o endereço de onde a pessoa fez o pedido.
- Depois de editar, rode `npm run manual` para gerar a tela `/manual.html`. O teste automático falha se o manual gerado estiver desatualizado ou se uma tela nova não for citada aqui.
- Segredos da Cloudflare (nunca no código): `CODIGO_PRIMEIRO_ACESSO`, `ADMIN_TOKEN`, `VAPID_PUBLICA`, `VAPID_PRIVADA`, `VAPID_CONTATO`, `GOOGLE_CLIENT_ID` (opcional: sem ele, usa `GMAIL_CLIENT_ID`), `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `BREVO_API_KEY`, `RESEND_API_KEY`, `EMAIL_REMETENTE` (remetente dos e-mails de Brevo e Resend: "Nome <email>" ou só o e-mail), `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `FOCUSNFE_TOKEN`, `PIX_MONITOR_SECRET`, `IZAPIA_API_KEY`, `IZAPIA_SID`, `IFOOD_CLIENT_ID`, `IFOOD_CLIENT_SECRET`, `IFOOD_MERCHANT_ID`, `OD_99FOOD_BASE_URL`, `OD_99FOOD_CLIENT_ID`, `OD_99FOOD_CLIENT_SECRET`, `OD_99FOOD_TOKEN_URL`.

### Confirmar celular pelo WhatsApp (grátis)
Como funciona: o cliente manda `MUKIFO <código>` para o número do bar; a Meta avisa o sistema pelo webhook (`/api/whatsapp/webhook`). Receber é grátis e o bar não envia nada, então não há custo por mensagem. Não tem relação com a Izapia.

Passo a passo (uma vez só):
1. Use um número dedicado do bar (chip pré-pago). Ele **não pode** estar no WhatsApp do celular: o número passa a ser do sistema.
2. Entre em developers.facebook.com, toque em **Criar app** (tipo Business) e adicione o produto **WhatsApp**.
3. Adicione o número e verifique por SMS.
4. Em **Configuração do webhook**, coloque a URL `https://mukifosystem.camarim.workers.dev/api/whatsapp/webhook`, o token de verificação (o mesmo valor de `WHATSAPP_VERIFY_TOKEN`) e assine o campo **messages**.
5. Em **Configurações do app → Básico**, copie a **Chave secreta** do app para `WHATSAPP_APP_SECRET`.
6. Em `WHATSAPP_NUMERO`, escreva o número do bar com 55 e DDD, só dígitos (ex.: 555151999990000).
7. Pronto: o cliente vê o botão na conta. Sem `WHATSAPP_NUMERO`, o botão responde "A confirmação por WhatsApp ainda não foi ligada."

**Responder e avisar "está pronto"** (aviso do pedido sem conta): coloque também `WHATSAPP_TOKEN` (token permanente de um usuário do sistema, no Gerenciador de Negócios) e `WHATSAPP_PHONE_ID` (Identificação do número de telefone, na tela do WhatsApp do app). Como foi o cliente quem escreveu primeiro, a resposta e o aviso saem dentro da janela de 24 horas da Meta, sem custo por mensagem. Sem esses dois, o sistema usa a izapia, se estiver ligada; sem nenhum, só confirma o número.

Na gestão, o cliente confirmado aparece com o selo **✅ WhatsApp** na lista e no detalhe (Clientes). Cada cliente pode pedir até 5 códigos por hora.

