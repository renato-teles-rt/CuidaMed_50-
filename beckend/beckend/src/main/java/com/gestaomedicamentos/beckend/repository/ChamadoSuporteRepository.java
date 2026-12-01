package com.gestaomedicamentos.beckend.repository;

import com.gestaomedicamentos.beckend.model.ChamadoSuporte;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ChamadoSuporteRepository extends JpaRepository<ChamadoSuporte, Long> {

    Optional<ChamadoSuporte> findFirstByUsuarioIdAndStatusInOrderByCriadoEmDesc(
            Long usuarioId,
            Collection<String> statuses
    );

    List<ChamadoSuporte> findByUsuarioIdOrderByCriadoEmDesc(Long usuarioId);
}