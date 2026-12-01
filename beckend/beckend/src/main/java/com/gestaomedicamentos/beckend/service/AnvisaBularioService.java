package com.gestaomedicamentos.beckend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.gestaomedicamentos.beckend.model.MedicamentoAnvisa;
import com.gestaomedicamentos.beckend.repository.MedicamentoAnvisaRepository;
import jakarta.annotation.PostConstruct;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;

@Service
public class AnvisaBularioService {

    private final MedicamentoAnvisaRepository repository;
    private final RestClient anvisaRestClient;

    public AnvisaBularioService(MedicamentoAnvisaRepository repository, RestClient.Builder builder) {
        this.repository = repository;

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2500);
        factory.setReadTimeout(3500);

        this.anvisaRestClient = builder
            .requestFactory(factory)
            .build();
    }

    @PostConstruct
    public void inicializarBaseBasicaRename() {
        if (repository.count() > 0) return;

        repository.saveAll(List.of(
            new MedicamentoAnvisa("Losartana Potássica", "Losartana Potássica", "Anti-hipertensivo (Antagonista da Angiotensina II)", "102350842", "EMS S/A", true),
            new MedicamentoAnvisa("Dipirona Monoidratada", "Dipirona Sódica", "Analgésico e Antitérmico", "105830198", "Germed Farmacêutica", true),
            new MedicamentoAnvisa("Omeprazol", "Omeprazol", "Inibidor da Bomba de Prótons (Protetor Gástrico)", "100430912", "Eurofarma Laboratórios", true),
            new MedicamentoAnvisa("Metformina", "Cloridrato de Metformina", "Antidiabético Oral (Biguanida)", "102350491", "EMS S/A", true),
            new MedicamentoAnvisa("Sinvastatina", "Sinvastatina", "Hipolipemiante (Controle do Colesterol)", "100430765", "Eurofarma Laboratórios", true),
            new MedicamentoAnvisa("AAS (Ácido Acetilsalicílico)", "Ácido Acetilsalicílico", "Antiagregante Plaquetário / Analgésico", "170560021", "Bayer S.A.", true),
            new MedicamentoAnvisa("Atenolol", "Atenolol", "Anti-hipertensivo (Betabloqueador)", "102350388", "EMS S/A", true),
            new MedicamentoAnvisa("Hidroclorotiazida", "Hidroclorotiazida", "Diurético / Anti-hipertensivo", "105830244", "Germed Farmacêutica", true),
            new MedicamentoAnvisa("Levotiroxina Sódica", "Levotiroxina Sódica", "Hormônio Tireoidiano", "100890202", "Merck S/A", true),
            new MedicamentoAnvisa("Anlodipino", "Besilato de Anlodipino", "Anti-hipertensivo (Bloqueador de Canal de Cálcio)", "102350610", "EMS S/A", true)
        ));
    }

    public DadosOficiaisMedicamento buscarDadosOficiais(String termo) {
        String limpo = termo.trim();

        // 1. Tentativa ao vivo no Bulário Eletrônico Público da ANVISA
        try {
            String encoded = URLEncoder.encode(limpo, StandardCharsets.UTF_8);
            String url = "https://consultas.anvisa.gov.br/api/consulta/bulario?count=1&filter%5BnomeProduto%5D=" + encoded;

            JsonNode json = anvisaRestClient.get()
                .uri(url)
                .header("Accept", "application/json")
                .header("Authorization", "Guest")
                .retrieve()
                .body(JsonNode.class);

            if (json != null && json.has("content") && !json.get("content").isEmpty()) {
                JsonNode item = json.get("content").get(0);
                String nome = item.path("nomeProduto").asText(limpo);
                String registro = item.path("numeroRegistro").asText("Não informado");
                String expediente = item.path("idBulaPacienteProtegido").asText("");
                String empresa = item.path("razaoSocial").asText("Fabricante registrado na ANVISA");
                String linkBula = expediente.isBlank()
                    ? "https://consultas.anvisa.gov.br/#/bulario/"
                    : "https://consultas.anvisa.gov.br/api/consulta/medicamentos/arquivo/bula/parecer/" + expediente + "/?Authorization=";

                return new DadosOficiaisMedicamento(
                    true,
                    nome,
                    nome,
                    "Consulte a bula oficial ANVISA",
                    registro,
                    empresa,
                    false,
                    linkBula,
                    "Bulário Eletrônico ANVISA (Consulta ao vivo)"
                );
            }
        } catch (Exception ignored) {
            // Se a API externa da ANVISA oscilar, cai imediatamente para a base local
        }

        // 2. Fallback na base local ANVISA / RENAME (Ministério da Saúde)
        List<MedicamentoAnvisa> locais = repository
            .findByNomeComercialContainingIgnoreCaseOrPrincipioAtivoContainingIgnoreCase(limpo, limpo);

        if (!locais.isEmpty()) {
            MedicamentoAnvisa med = locais.get(0);
            String linkBuscaAnvisa = "https://consultas.anvisa.gov.br/#/bulario/q/?nomeProduto="
                + URLEncoder.encode(med.getNomeComercial(), StandardCharsets.UTF_8);

            return new DadosOficiaisMedicamento(
                true,
                med.getNomeComercial(),
                med.getPrincipioAtivo(),
                med.getClasseTerapeutica(),
                med.getNumeroRegistro(),
                med.getEmpresaDetentora(),
                med.isDisponivelSusRename(),
                linkBuscaAnvisa,
                med.isDisponivelSusRename()
                    ? "Base Oficial ANVISA + RENAME / Ministério da Saúde (SUS)"
                    : "Base Oficial ANVISA (Dados Abertos)"
            );
        }

        return new DadosOficiaisMedicamento(
            false,
            limpo,
            "Não localizado automaticamente na base local",
            "Não classificado",
            "-",
            "-",
            false,
            "https://consultas.anvisa.gov.br/#/bulario/",
            "Assistente Educativo CuidaMed 50+ (Confirmar registro na ANVISA)"
        );
    }

    public record DadosOficiaisMedicamento(
        boolean encontradoNaBaseOficial,
        String nomeOficial,
        String principioAtivo,
        String classeTerapeutica,
        String numeroRegistroAnvisa,
        String fabricante,
        boolean disponivelNoSus,
        String linkBulaOficialAnvisa,
        String fonteDados
    ) {}
}