package com.gestaomedicamentos.beckend.repository;

import com.gestaomedicamentos.beckend.model.VinculoFamiliar;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface VinculoFamiliarRepository extends JpaRepository<VinculoFamiliar, Long> {

    // Lista todos os pacientes ativos acompanhados por um cuidador
    List<VinculoFamiliar> findByCuidadorIdAndAtivoTrue(Long cuidadorId);

    // Lista todos os cuidadores ativos de um paciente
    List<VinculoFamiliar> findByPacienteIdAndAtivoTrue(Long pacienteId);

    // Conta quantos cuidadores ativos o paciente possui (RN01: máximo 2)
    long countByPacienteIdAndAtivoTrue(Long pacienteId);

    // Verifica se já existe um vínculo entre esse cuidador e esse paciente para não duplicar
    Optional<VinculoFamiliar> findByCuidadorIdAndPacienteId(Long cuidadorId, Long pacienteId);

    // Verifica se existe vínculo ativo entre cuidador e paciente (RNF06: isolamento por vínculo)
    boolean existsByCuidadorIdAndPacienteIdAndAtivoTrue(Long cuidadorId, Long pacienteId);

    boolean existsByPacienteIdAndCuidadorIdAndAtivoTrue(Long pacienteId, Long cuidadorId);
}