package com.gestaomedicamentos.beckend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.gestaomedicamentos.beckend.service.AnvisaBularioService.DadosOficiaisMedicamento;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

@Service
public class GeminiMedicamentoService {

    private static final List<String> MODELOS_FALLBACK = List.of(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent",
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent",
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent"
    );

    private final RestClient restClient;
    private final AnvisaBularioService anvisaService;

    @Value("${gemini.api.key}")
    private String apiKey;

    public GeminiMedicamentoService(RestClient.Builder builder, AnvisaBularioService anvisaService) {
        this.restClient = builder.build();
        this.anvisaService = anvisaService;
    }

    public ConsultaIaResponse consultar(ConsultaIaRequest req) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("Chave GEMINI_API_KEY não configurada no servidor.");
        }

        DadosOficiaisMedicamento dadosOficiais = anvisaService.buscarDadosOficiais(req.medicamentoPrincipal());
        String prompt = montarPrompt(req, dadosOficiais);

        Map<String, Object> body = Map.of(
            "contents", List.of(
                Map.of("parts", List.of(Map.of("text", prompt)))
            ),
            "generationConfig", Map.of(
                "temperature", 0.25,
                "maxOutputTokens", 800
            )
        );

        JsonNode response = chamarComFallback(body);

        String textoGerado = "Não foi possível obter uma resposta no momento.";
        if (response != null
                && response.has("candidates")
                && !response.get("candidates").isEmpty()) {
            textoGerado = response.get("candidates").get(0)
                .path("content").path("parts").get(0)
                .path("text").asText(textoGerado);
        }

        String textoLimpo = textoGerado
            .replace("**", "")
            .replaceAll("(?m)^\\s*\\*\\s+", "- ")
            .replace("*", "")
            .trim();

        return new ConsultaIaResponse(
            textoLimpo,
            "Atenção: Estas informações são educativas e não substituem a orientação de um médico ou farmacêutico.",
            dadosOficiais
        );
    }

    private JsonNode chamarComFallback(Map<String, Object> body) {
        HttpServerErrorException ultimoErro5xx = null;

        for (String urlModelo : MODELOS_FALLBACK) {
            try {
                return restClient.post()
                    .uri(urlModelo)
                    .header("X-goog-api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
            } catch (HttpServerErrorException e) {
                ultimoErro5xx = e;
            }
        }

        if (ultimoErro5xx != null) {
            throw ultimoErro5xx;
        }
        throw new IllegalStateException("Nenhum modelo Gemini respondeu no momento.");
    }

    private String montarPrompt(ConsultaIaRequest req, DadosOficiaisMedicamento dadosOficiais) {
        String contextoAnvisa = dadosOficiais.encontradoNaBaseOficial()
            ? String.format("""
                DADOS OFICIAIS LOCALIZADOS NA BASE ANVISA / MINISTÉRIO DA SAÚDE:
                - Nome Oficial: %s
                - Princípio Ativo: %s
                - Classe Terapêutica: %s
                - Registro ANVISA: %s
                - Disponível gratuitamente no SUS (RENAME): %s
                Baseie sua explicação estritamente neste princípio ativo e classe terapêutica oficiais.
                """,
                dadosOficiais.nomeOficial(),
                dadosOficiais.principioAtivo(),
                dadosOficiais.classeTerapeutica(),
                dadosOficiais.numeroRegistroAnvisa(),
                dadosOficiais.disponivelNoSus() ? "Sim" : "Consultar unidade de saúde")
            : "";

        String baseRegras = """
            Você é um assistente farmacêutico educativo do aplicativo CuidaMed 50+, voltado para pessoas com 50 anos ou mais e seus cuidadores.
            Responda em português do Brasil, com linguagem simples, clara, direta e sem termos técnicos difíceis.
            IMPORTANTE: NÃO use formatação Markdown. Nunca use asteriscos (** ou *), hashtags (#) ou sublinhados. Use apenas texto simples, letras maiúsculas nos títulos e travessão (-) para listas.
            Nunca prescreva nem mande suspender medicamentos por conta própria.
            """ + contextoAnvisa;

        if ("INTERACAO".equalsIgnoreCase(req.tipoConsulta())) {
            String listaOutros = (req.outrosMedicamentos() != null && !req.outrosMedicamentos().isEmpty())
                ? String.join(", ", req.outrosMedicamentos())
                : "nenhum outro informado";

            return baseRegras + String.format("""
                Analise possíveis interações medicamentosas entre "%s" (princípio ativo: %s) e os seguintes medicamentos: %s.
                Estruture a resposta exatamente nestes 3 tópicos:
                1. NÍVEL DE ATENÇÃO (Baixo, Moderado ou Alto)
                2. O QUE PODE ACONTECER AO USAR JUNTOS (em linguagem simples)
                3. CUIDADOS PRÁTICOS (ex.: espaçamento de horários ou sinais para observar)
                """, req.medicamentoPrincipal(), dadosOficiais.principioAtivo(), listaOutros);
        }

        return baseRegras + String.format("""
            Explique de forma simplificada a bula do medicamento "%s" (princípio ativo: %s).
            Estruture a resposta exatamente nestes 4 tópicos:
            1. PARA QUE SERVE
            2. COMO COSTUMA SER TOMADO (ex.: com água, antes ou depois das refeições, sem indicar dose específica)
            3. PRINCIPAIS EFEITOS COLATERAIS COMUNS
            4. CUIDADOS IMPORTANTES E QUANDO AVISAR O MÉDICO
            """, req.medicamentoPrincipal(), dadosOficiais.principioAtivo());
    }

    public record ConsultaIaRequest(
        String tipoConsulta,
        String medicamentoPrincipal,
        List<String> outrosMedicamentos
    ) {}

    public record ConsultaIaResponse(
        String resposta,
        String avisoSeguranca,
        DadosOficiaisMedicamento dadosOficiais
    ) {}
}