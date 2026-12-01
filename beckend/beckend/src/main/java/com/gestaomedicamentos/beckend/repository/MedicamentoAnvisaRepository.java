package com.gestaomedicamentos.beckend.repository;

import com.gestaomedicamentos.beckend.model.MedicamentoAnvisa;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MedicamentoAnvisaRepository extends JpaRepository<MedicamentoAnvisa, Long> {
    List<MedicamentoAnvisa> findByNomeComercialContainingIgnoreCaseOrPrincipioAtivoContainingIgnoreCase(
        String nomeComercial,
        String principioAtivo
    );
}