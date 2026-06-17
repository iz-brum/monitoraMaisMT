# Relatório: Implementação de cache Redis para histórico ANA

Data: 2025-11-17

Resumo
-------
Implementado cache Redis para respostas de histórico de estações (API ANA) no serviço `getStationHistory`.
Objetivo: reduzir chamadas à API externa, melhorar latência e corrigir problemas causados por diferença de fuso/consulta em tempo real.

Principais alterações
---------------------
- Adicionada dependência `redis` em `backend/package.json`.
- Modificado `backend/apis/ana/services/data/hidrowebHistoryService.js`:
  - Inicialização do cliente Redis (variável `REDIS_URL`).
  - Leitura de cache antes de chamar a API externa.
  - Gravação no cache com TTL configurável após construir o objeto final.
  - TTL de sucesso configurável via `ANA_HISTORY_CACHE_TTL_DAYS` (padrão 14 dias).
  - TTL para respostas de erro configurável via `ANA_HISTORY_CACHE_ERROR_TTL_SEC` (padrão 300s).

Variáveis de ambiente novas / relevantes
--------------------------------------
- `REDIS_URL` (opcional) — URL de conexão Redis. Default: `redis://127.0.0.1:6379`.
- `ANA_HISTORY_CACHE_TTL_DAYS` (opcional) — Quantidade de dias para manter histórico em cache (default 14).
- `ANA_HISTORY_CACHE_ERROR_TTL_SEC` (opcional) — TTL (segundos) para respostas de erro (default 300).

Chaves de cache e formato
-------------------------
- Chave por estação+tipo+data+intervalo:
  - `ana:station:{codigoEstacao}:{tipoFiltroData}:{dataBusca}:{intervalo}`
- Valor: JSON stringificado do objeto retornado por `getStationHistory` (mesma estrutura que antes).

Comportamento de cache
----------------------
- Ao chamar `getStationHistory(...)` o serviço tenta ler o cache; se houver um objeto válido ele é retornado imediatamente.
- Se não houver cache, chama a API ANA, processa os itens e armazena o resultado no cache.
- Respostas com `status_estacao === 'ERRO'` são cacheadas por tempo curto (`ANA_HISTORY_CACHE_ERROR_TTL_SEC`) para evitar saturar a API com repetidas tentativas imediatas.

Instruções de instalação e testes locais
--------------------------------------
1. Instalar dependências do backend:

```bash
cd backend
npm install
```

2. Iniciar um Redis local:

**Opção A: Docker Desktop (Windows - Recomendado para produção-like)**

Se você instalou Docker Desktop mas recebeu erro "cannot find the file specified":
- Abra o Docker Desktop (ícone na bandeja do sistema ou menu iniciar).
- Aguarde ele inicializar completamente (o ícone ficará verde/ativo).
- Após inicializado, execute no terminal:

```bash
docker run -p 6379:6379 --name redis-local -d redis:7
```

Verificação:
```bash
docker ps  # deve listar o container redis-local rodando
```

**Opção B: WSL2 + Redis Server (Windows - Rápido para desenvolvimento)**

Se preferir não usar Docker Desktop:

```bash
# No WSL2/Ubuntu terminal
sudo apt update
sudo apt install redis-server
sudo service redis-server start
redis-cli ping  # deve responder PONG
```

O backend rodando no Windows consegue acessar o Redis no WSL via `redis://127.0.0.1:6379`.

**Opção C: Redis gerenciado (Cloud - Sem instalação local)**

Use Redis Cloud (https://redis.com/try-free/) ou Upstash (https://upstash.com/).
Configure a variável de ambiente:

```bash
export REDIS_URL=redis://seu-endpoint-aqui:porta
```

**Opção D: Fallback em memória (Apenas desenvolvimento)**

Se não quiser instalar nada, o serviço já implementa fallback automático em memória.
Simplesmente não configure `REDIS_URL` ou deixe Redis desconectado.

⚠️ **Atenção**: cache em memória não persiste entre reinícios e consome RAM do processo Node.js. Use apenas para testes locais rápidos.

3. Rodar o backend (ex.: nodemon):

```bash
cd backend
npm run dev
```

4. Testar endpoint de histórico ou rota de estações; conferir logs do backend para mensagens `[REDIS] Conectado` e para os logs de `ANA/STATIONS_DATA`.

Verificações rápidas
--------------------
- Fazer duas requisições consecutivas para a mesma estação/dia; a segunda deve retornar mais rápido e não gerar nova chamada à API (verificar logs ou métricas).
- Conferir que `historico_com_registro_no_dia` deixa de ser zero quando a data/dia correto em GMT-3 é usado e o cache contém dados.

Riscos e mitigação
------------------
- Se Redis não estiver disponível, o serviço continua a funcionar sem cache (comportamento fallback): o código trata falha de conexão e prossegue com chamadas à API.
- **Fallback em memória**: Implementado cache em memória (Map com TTL) para desenvolvimento sem Redis. Limpeza automática de entradas expiradas a cada minuto.
- Cuidado com cache stale: TTL curto para erros e TTL configurável para sucesso. Para dados críticos, considerar invalidação ou job de pré-carregamento.

Troubleshooting (Windows)
-------------------------
**Erro: "docker: error during connect: ... cannot find the file specified"**

Causa: Docker Desktop não está rodando ou não foi inicializado.

Solução:
1. Abra o Docker Desktop (ícone na bandeja ou menu iniciar)
2. Aguarde até o ícone ficar verde/ativo (pode levar 1-2 minutos na primeira vez)
3. Tente o comando docker novamente

Alternativas se Docker Desktop não funcionar:
- Use WSL2 + redis-server (mais leve, veja instruções acima)
- Use serviço Redis gerenciado (Redis Cloud/Upstash)
- Use fallback em memória (já implementado, sem configuração adicional)

Próximos passos recomendados
---------------------------
1. Implementar job de pré-população (opcional) para carregar em cache as estações mais relevantes a cada noite.
2. Expor métricas de cache (hits/misses) e contadores de chamadas à API para monitoramento.
3. Planejar a solução de médio-longo prazo: armazenamento em banco (Postgres) com ETL para agregados.

Arquivos alterados
------------------
- `backend/package.json` (adicionada dependência `redis`)
- `backend/apis/ana/services/data/hidrowebHistoryService.js` (lógica de cache)

Autor da alteração
------------------
Patch aplicado pelo assistente. Testes e validação adicionais devem ser realizados em ambiente local/CI.

Fim do relatório
