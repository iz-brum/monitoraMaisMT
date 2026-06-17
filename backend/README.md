# Monitora+MT Backend (ETL orientado a eventos)

Estrutura recomendada para os proximos passos:

backend/
|- docker-compose.yml
|- extractor-service/
|  |- src/
|- etl-consumer/
|  |- src/
|- api-server/
|  |- src/
|- db/
|  |- init/
|- shared/
|  |- schemas/

## Subpastas

- extractor-service: Producer Kafka (polling ANA + token manager)
- etl-consumer: Consumer Kafka + transformacao + carga no PostgreSQL/TimescaleDB
- api-server: API de leitura para o frontend React
- db/init: scripts SQL (DDL e objetos iniciais)
- shared/schemas: contratos JSON e validacoes compartilhadas
