package com.gestaomedicamentos.beckend.repository;

import com.gestaomedicamentos.beckend.model.Medicamento;
import com.gestaomedicamentos.beckend.model.MedicamentoId;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MedicamentoRepository extends JpaRepository<Medicamento, MedicamentoId> {

    List<Medicamento> findByPacienteIdOrderByNomeAsc(Long pacienteId);

    Optional<Medicamento> findByChavePacienteIdAndChaveId(Long pacienteId, String id);

    void deleteByChavePacienteIdAndChaveId(Long pacienteId, String id);
}
