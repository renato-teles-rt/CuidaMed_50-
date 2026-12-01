package com.gestaomedicamentos.beckend.model;

import jakarta.persistence.*;

@Entity
@Table(name = "medicamento_anvisa")
public class MedicamentoAnvisa {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String nomeComercial;

    @Column(nullable = false)
    private String principioAtivo;

    private String classeTerapeutica;
    private String numeroRegistro;
    private String empresaDetentora;
    private boolean disponivelSusRename;

    public MedicamentoAnvisa() {}

    public MedicamentoAnvisa(
            String nomeComercial,
            String principioAtivo,
            String classeTerapeutica,
            String numeroRegistro,
            String empresaDetentora,
            boolean disponivelSusRename) {
        this.nomeComercial = nomeComercial;
        this.principioAtivo = principioAtivo;
        this.classeTerapeutica = classeTerapeutica;
        this.numeroRegistro = numeroRegistro;
        this.empresaDetentora = empresaDetentora;
        this.disponivelSusRename = disponivelSusRename;
    }

    public Long getId() { return id; }
    public String getNomeComercial() { return nomeComercial; }
    public String getPrincipioAtivo() { return principioAtivo; }
    public String getClasseTerapeutica() { return classeTerapeutica; }
    public String getNumeroRegistro() { return numeroRegistro; }
    public String getEmpresaDetentora() { return empresaDetentora; }
    public boolean isDisponivelSusRename() { return disponivelSusRename; }
}