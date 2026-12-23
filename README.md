# Provoo

Vitrine digital para lojas de roupa. Cada loja tem catálogo, sacola e painel próprios na mesma plataforma, e o pedido chega pronto no WhatsApp da loja.

**Stack:** React, TypeScript, Vite e Supabase (Auth, PostgreSQL, Storage)

## O que faz

- **Vitrine:** produtos por cor e tamanho, promoções com data para acabar, cupons, sacola e pedido pelo WhatsApp
- **Painel da loja:** produtos, categorias, banners, identidade visual, horários, feedbacks e equipe com permissões
- **Super Admin:** lojas, assinaturas, funcionalidades, domínios e auditoria
- **QR Code e NFC:** links próprios, com registro da origem do acesso

## Isolamento entre lojas

Todas as lojas dividem o mesmo banco. Quem separa os dados é o PostgreSQL, com Row Level Security: esconder um botão na tela não conta como proteção. O visitante não lê nenhuma tabela diretamente, só chama as funções públicas, que têm limite de requisições.

Os testes em `supabase/tests` simulam lojas diferentes tentando acessar os dados umas das outras.

## Rodando

```bash
npm install
cp .env.example .env   # URL e chave pública do seu projeto Supabase
npm run dev
```

Aplique os arquivos de `supabase/migrations` em ordem. Para criar o primeiro Super Admin, rode no SQL Editor:

```sql
insert into public.admin_users (user_id)
select id from auth.users where email = 'voce@exemplo.com';
```

## Testes

```bash
npm test          # carrinho, preços, horários, permissões
npm run test:db   # regras de acesso, em um PostgreSQL local descartável
```
