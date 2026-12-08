# Forte do Dumas: como colocar o caixa no ar

O site fica no **GitHub Pages** (como fizemos antes). Os dados ficam no **Supabase**, um banco de dados grátis na nuvem. Assim o celular e o PC mostram as mesmas vendas e o mesmo estoque, e cada pessoa entra com o próprio e-mail e senha.

Leva uns 15 minutos, uma vez só.

---

## Parte 1: banco de dados (Supabase)

1. Entre em **supabase.com** e crie uma conta (dá para entrar com o GitHub).
2. Clique em **New project**.
   - Nome: `loja`
   - Database password: crie uma senha e guarde
   - Region: **South America (São Paulo)**
   - Plano: Free
   Espere uns 2 minutos até o projeto ficar pronto.
3. Abra o arquivo **`supabase/banco.sql`** no computador (Bloco de Notas serve). No final do arquivo, troque `seu-email@exemplo.com` pelo seu e-mail. Para mais pessoas, coloque uma linha para cada:
   ```sql
   insert into equipe (email) values
     ('voce@gmail.com'),
     ('funcionario@gmail.com')
   on conflict do nothing;
   ```
4. No Supabase, menu da esquerda: **SQL Editor** → **New query**. Cole o arquivo inteiro e clique em **Run**. Tem que aparecer *Success*.
5. Crie o login de cada pessoa: **Authentication** → **Users** → **Add user** → **Create new user**. Coloque o e-mail e uma senha e marque **Auto Confirm User**. O e-mail tem que ser o mesmo que está na equipe (passo 3).
6. Recomendado: **Authentication** → **Sign In / Providers** → desligue **Allow new users to sign up**. Mesmo se esquecer, quem não está na equipe não vê nada.
7. Clique no botão **Connect**, no topo do projeto, e copie dois valores:
   - **Project URL**: algo como `https://abcdefgh.supabase.co`
   - **Publishable key**: começa com `sb_publishable_` (em projeto antigo, é a chave `anon public`)

> Nunca use a **secret key** no site. A publishable key foi feita para ficar no site; quem protege os dados é o login.

## Parte 2: configurar o site

Abra o arquivo **`config.js`** e cole os dois valores do Supabase (o nome da loja já está preenchido):

```js
export default {
  nomeLoja: 'Forte do Dumas',
  ramo: 'Material de Construção e Bazar',
  supabaseUrl: 'https://abcdefgh.supabase.co',
  supabaseKey: 'sb_publishable_...',
};
```

Também dá para editar depois, direto no GitHub (abra o arquivo e clique no lápis).

## Parte 3: publicar no GitHub Pages

1. No github.com: **+** → **New repository**. Nome: `forte-do-dumas`. Marque **Public** e clique em **Create repository**.
2. Extraia o zip no PC. No repositório, clique em **Add file → Upload files** e arraste **o que está dentro** da pasta (não a pasta). Clique em **Commit changes**.
3. **Settings → Pages** → em *Source* escolha **Deploy from a branch**, depois **main** e **/ (root)** → **Save**.
4. Em 1 ou 2 minutos aparece o link: `https://seu-usuario.github.io/forte-do-dumas/`

O repositório público mostra só o código. Os dados da loja ficam no Supabase, protegidos por login.

## Parte 4: instalar no celular e no PC

- **Celular:** abra o link no Chrome → menu ⋮ → **Adicionar à tela inicial**. Ele abre como um aplicativo.
- **PC:** abra no Chrome e clique no ícone de instalar na barra de endereço, ou salve nos favoritos.

## Parte 5: cadastrar os produtos

A planilha **`produtos-forte-do-dumas.csv`** traz **404 produtos** de loja de material de construção, em 21 categorias (tubos, conexões de água e de esgoto, registros, torneiras Viqua, chuveiros, louças, Durepoxi, Tekbond, material elétrico, tintas, ferramentas, ferragens, bazar e outras), já com **preço de venda** e **preço de custo**.

- **Preço de venda:** 135 produtos têm o preço das **etiquetas da própria loja** (fotos de 08/12/2026); 12 deles estão marcados "sim" na coluna **conferir**, porque a etiqueta estava torta ou cortada. Outros 148 têm o preço de lojas online (Telhanorte, Leroy Merlin, Magazine Luiza e Mercado Livre) e 121 têm um preço de referência estimado. A planilha **`precos-e-fontes.csv`** mostra, produto por produto, de onde saiu o preço. Confira primeiro os marcados e os estimados.
- **Preço de custo:** é uma estimativa pela margem típica de cada categoria (cimento 18%, tubos 30%, conexões 45%, por exemplo; a margem de cada produto está em `precos-e-fontes.csv`). O custo real entra quando a mercadoria chegar: em **Chegou mais**, digite o custo da nota, e ele substitui o estimado.

**Jeito mais rápido:** com o banco ainda vazio, a tela **Produtos** mostra o botão **Usar a lista da loja**. Ele cadastra os 404 produtos de uma vez, com preço e custo e estoque zero; depois é só usar **Contar estoque**.

Se preferir ajustar a lista antes no Excel:

1. Abra `produtos-forte-do-dumas.csv` no Excel ou Google Planilhas.
2. Preencha a coluna **estoque** com o que tem na loja (e, se quiser, **minimo**). Ajuste os preços que forem diferentes na loja e apague as linhas dos produtos que a loja não vende.
3. Salve como CSV separado por ponto e vírgula e use Produtos → **Importar planilha**.

Se importar sem preencher o estoque, os produtos entram com estoque zero. Lance o estoque em **Produtos → Contar estoque**, uma prateleira (categoria) por vez: cada número é salvo na hora. Na venda, um produto com estoque zero também pode ser contado na hora: toque nele, digite quanto tem e ele entra na venda.

### Importar de novo (atualizar preços)

Pode importar quantas vezes quiser: produto com nome que já existe não é duplicado. Se algum já estiver cadastrado, aparece a opção **Atualizar preço, custo e categoria**:

- **Desmarcada:** os que já existem ficam como estão; só entram os novos.
- **Marcada:** os que já existem recebem o preço, o custo e a categoria da planilha. O estoque nunca muda pela planilha, e célula de custo ou mínimo vazia não apaga o que já está cadastrado.

Quando o fornecedor mudar a tabela: Produtos → **Baixar planilha**, mude os preços no Excel e importe de novo com a opção marcada.

Outras formas:

- **Um por um:** Produtos → **Novo produto**.
- **Vários de uma vez:** preencha a planilha **`modelo-produtos.csv`** (abre no Excel ou no Google Planilhas), salve como CSV separado por ponto e vírgula e use Produtos → **Importar planilha**. Produtos repetidos são pulados.

Colunas: `nome; categoria; unidade; preco; custo; estoque; minimo`. Só **nome** e **preco** são obrigatórios. Unidades: un, pç, saco, m, m², m³, kg, L, lata, galão, barra, rolo, cx, pct, milheiro, par, kit.

---

## No dia a dia

| Quero... | Onde |
|---|---|
| Fazer uma venda | **Vender** → toque nos produtos (ou busque pelo nome) → **Ver venda** → ajuste a quantidade (aceita 2,5 m ou 0,750 kg) → forma de pagamento → **Finalizar venda**. No PC a venda já fica aberta do lado direito. |
| Mandar o recibo | Depois de finalizar: **WhatsApp** ou **Imprimir** |
| Desfazer uma venda | Abra a venda (Início ou Relatórios) → **Cancelar venda**. Os itens voltam para o estoque. |
| Cadastrar produto | **Produtos** → **Novo produto** → nome, preço, "vende por" e quantidade → **Cadastrar** |
| Mudar um preço ou editar | **Produtos** → toque no produto → mude → **Salvar**. As vendas antigas continuam com o preço da época. |
| Registrar mercadoria que chegou | **Produtos** → toque no produto → **Chegou mais** |
| Corrigir o estoque depois de contar | **Produtos** → toque no produto → **Corrigir** |
| Lançar o estoque de uma prateleira inteira | **Produtos** → **Contar estoque** → escolha a categoria e digite quanto tem de cada produto |
| Vender um produto que está com estoque zero | Toque nele na venda, digite quanto tem na loja → **Salvar e vender** |
| Ver o que está acabando | **Início** (Para repor) ou **Produtos** → marque "Só os que precisam repor" |
| Ver só uma categoria | **Vender** ou **Produtos** → escolha a categoria ao lado da busca |
| Vender fiado | Na venda, escolha **Fiado** e o cliente |
| Receber do fiado | **Fiado** → toque no cliente → **Receber pagamento** |
| Ver quanto vendeu | **Início** (hoje) ou **Relatórios** (ontem, 7 dias, mês, datas) |
| Levar as vendas para o Excel | **Relatórios** → **Baixar vendas** |

O sistema não deixa vender mais do que tem no estoque, nem quando duas pessoas vendem o último item ao mesmo tempo.

## Cuidados importantes

- **Cópia de segurança:** o plano grátis do Supabase não guarda cópias automáticas. Uma vez por semana, toque no ícone de pessoa no canto de cima (no PC, o e-mail embaixo do menu) → **Baixar cópia** e guarde o arquivo no Google Drive.
- **Pausa por falta de uso:** no plano grátis, o projeto pausa se ficar uma semana sem ser usado. Com a loja usando todo dia, isso não acontece. Se pausar, entre no Supabase e clique em **Resume project**.
- **Precisa de internet** para vender. Sem conexão, o sistema avisa e não salva nada pela metade.
- **Novo funcionário:** crie o login (Parte 1, passo 5) e coloque o e-mail na equipe: **Table Editor** → tabela **equipe** → **Insert row**.
- **Tirar o acesso de alguém:** apague o e-mail da tabela **equipe**. As vendas que a pessoa fez continuam nos relatórios.
- **Senha esquecida:** em Authentication → Users, apague o usuário e crie de novo com outra senha. Nada se perde.

## O que esta versão não faz

Não emite nota fiscal, não lê código de barras (a busca é pelo nome) e não funciona sem internet.

## Arquivos

| Arquivo | Para quê |
|---|---|
| `config.js` | Nome da loja e ligação com o Supabase (o único que você edita) |
| `supabase/banco.sql` | Cria o banco de dados (roda uma vez no Supabase) |
| `produtos-forte-do-dumas.csv` | Os 404 produtos com preço de venda e custo estimado, prontos para importar |
| `precos-e-fontes.csv` | De onde saiu cada preço (loja e anúncio), quais são estimados e a margem usada no custo |
| `modelo-produtos.csv` | Modelo vazio de planilha |
| `index.html`, `css/`, `js/`, `fontes/`, `icones/` | O site (o logo fica em `icones/`) |
