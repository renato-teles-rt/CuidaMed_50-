# CuidaMed 50+

Este é o nosso sistema mobile (Flutter) e web (React) com API REST para gerenciamento de medicamentos, rotina de doses, vínculo com cuidadores/familiares, controle de estoque, sincronização com Google Agenda e apoio via IA para simplificação de Bulas de medicações focado no público 50+.

## Estrutura do Repositório

- `backend/` — API REST e regras de negócio
- `mobile/` — Aplicativo Flutter (Paciente 50+ e Cuidador)
- `web/` — Aplicação Web React

## Equipe e Responsabilidades

- **Renato Teles** — Autenticação, vínculo familiar, sincronização de dados, sistema Web, Integração com API Gemini (simplificação de bulas e verificação de interações)
- **Jason Lima** — Catálogo de medicamentos e controle de estoque
- **Anderson Felipe** — Suporte no Desenvolvimento
- **Vitor Moraes** — Agendamento de doses, alarmes e integração com Google Agenda
- **Carlos Bispo** — Histórico de consumo e suporte/FAQ

## Como Executar

### 1. Back-end
Entre na pasta `backend/` e siga as instruções de execução do projeto (variáveis de ambiente, banco de dados e porta da API, padrão `8080`).

### 2. Mobile (Flutter)
```bash
cd mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://<IP_DA_MAQUINA>:8080

```
### 3. Web (React)
```bash
cd web
npm install
npm run dev
