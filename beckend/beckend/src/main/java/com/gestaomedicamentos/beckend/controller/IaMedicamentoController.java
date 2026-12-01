package com.gestaomedicamentos.beckend.controller;

import com.gestaomedicamentos.beckend.service.GeminiMedicamentoService;
import com.gestaomedicamentos.beckend.service.GeminiMedicamentoService.ConsultaIaRequest;
import com.gestaomedicamentos.beckend.service.GeminiMedicamentoService.ConsultaIaResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClientResponseException;

import java.util.Map;

@RestController
@RequestMapping("/api/ia")
@CrossOrigin(origins = "*")
public class IaMedicamentoController {

    private final GeminiMedicamentoService geminiService;

    public IaMedicamentoController(GeminiMedicamentoService geminiService) {
        this.geminiService = geminiService;
    }

    @PostMapping("/consultar-medicamento")
    public ResponseEntity<?> consultar(@RequestBody ConsultaIaRequest request) {
        if (request == null
                || request.medicamentoPrincipal() == null
                || request.medicamentoPrincipal().isBlank()) {
            return ResponseEntity.badRequest()
                .body(Map.of("erro", "Informe o nome do medicamento."));
        }
        try {
            ConsultaIaResponse resposta = geminiService.consultar(request);
            return ResponseEntity.ok(resposta);
        } catch (RestClientResponseException ex) {
            return ResponseEntity.status(ex.getStatusCode())
                .body(Map.of("erro", "Erro na API Gemini (" + ex.getStatusCode().value() + "): " + ex.getResponseBodyAsString()));
        } catch (Exception ex) {
            return ResponseEntity.internalServerError()
                .body(Map.of("erro", "Falha interna: " + ex.getMessage()));
        }
    }
}