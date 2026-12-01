package com.gestaomedicamentos.beckend.controller;

import com.gestaomedicamentos.beckend.model.ChamadoSuporte;
import com.gestaomedicamentos.beckend.service.ChamadoSuporteService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/suporte")
@CrossOrigin(origins = "*")
public class ChamadoSuporteController {

    public record AbrirChamadoRequest(
            @NotNull Long usuarioId,
            @NotBlank @Size(max = 100) String assunto,
            @NotBlank @Size(max = 1200) String descricao
    ) {}

    private final ChamadoSuporteService chamadoSuporteService;

    public ChamadoSuporteController(ChamadoSuporteService chamadoSuporteService) {
        this.chamadoSuporteService = chamadoSuporteService;
    }

    @GetMapping("/ativo")
    public ResponseEntity<ChamadoSuporte> buscarAtivo(@RequestParam Long usuarioId) {
        return chamadoSuporteService.buscarChamadoAtivo(usuarioId)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping
    public ResponseEntity<List<ChamadoSuporte>> listar(@RequestParam Long usuarioId) {
        return ResponseEntity.ok(chamadoSuporteService.listarPorUsuario(usuarioId));
    }

    @PostMapping
    public ResponseEntity<?> abrir(@Valid @RequestBody AbrirChamadoRequest request) {
        try {
            ChamadoSuporte criado = chamadoSuporteService.abrirChamado(
                    request.usuarioId(),
                    request.assunto(),
                    request.descricao()
            );
            return ResponseEntity.status(HttpStatus.CREATED).body(criado);
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(ex.getMessage());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ex.getMessage());
        }
    }

    @PutMapping("/{id}/resolver")
    public ResponseEntity<?> resolver(@PathVariable Long id) {
        try {
            ChamadoSuporte atualizado = chamadoSuporteService.marcarComoResolvido(id);
            return ResponseEntity.ok(atualizado);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ex.getMessage());
        }
    }
}