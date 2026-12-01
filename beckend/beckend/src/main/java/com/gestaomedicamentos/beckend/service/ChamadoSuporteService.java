package com.gestaomedicamentos.beckend.service;

import com.gestaomedicamentos.beckend.model.ChamadoSuporte;
import com.gestaomedicamentos.beckend.model.Usuario;
import com.gestaomedicamentos.beckend.repository.ChamadoSuporteRepository;
import com.gestaomedicamentos.beckend.repository.UsuarioRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;

@Service
public class ChamadoSuporteService {

    private static final List<String> STATUS_ATIVOS = List.of("Aberto", "Em Análise");

    private final ChamadoSuporteRepository chamadoSuporteRepository;
    private final UsuarioRepository usuarioRepository;

    public ChamadoSuporteService(
            ChamadoSuporteRepository chamadoSuporteRepository,
            UsuarioRepository usuarioRepository
    ) {
        this.chamadoSuporteRepository = chamadoSuporteRepository;
        this.usuarioRepository = usuarioRepository;
    }

    public Optional<ChamadoSuporte> buscarChamadoAtivo(Long usuarioId) {
        return chamadoSuporteRepository.findFirstByUsuarioIdAndStatusInOrderByCriadoEmDesc(
                usuarioId,
                STATUS_ATIVOS
        );
    }

    public List<ChamadoSuporte> listarPorUsuario(Long usuarioId) {
        return chamadoSuporteRepository.findByUsuarioIdOrderByCriadoEmDesc(usuarioId);
    }

    public ChamadoSuporte abrirChamado(Long usuarioId, String assunto, String descricao) {
        Usuario usuario = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new IllegalArgumentException("Usuário não encontrado para o ID: " + usuarioId));

        if (buscarChamadoAtivo(usuarioId).isPresent()) {
            throw new IllegalStateException(
                    "Já existe um chamado aberto ou em análise para este usuário."
            );
        }

        ChamadoSuporte chamado = new ChamadoSuporte();
        chamado.setUsuario(usuario);
        chamado.setAssunto(assunto.trim());
        chamado.setDescricao(descricao.trim());
        chamado.setStatus("Aberto");

        return chamadoSuporteRepository.save(chamado);
    }

    public ChamadoSuporte marcarComoResolvido(Long chamadoId) {
        ChamadoSuporte chamado = chamadoSuporteRepository.findById(chamadoId)
                .orElseThrow(() -> new IllegalArgumentException("Chamado não encontrado para o ID: " + chamadoId));

        chamado.setStatus("Resolvido");
        chamado.setResolvidoEm(LocalDateTime.now());
        return chamadoSuporteRepository.save(chamado);
    }
}