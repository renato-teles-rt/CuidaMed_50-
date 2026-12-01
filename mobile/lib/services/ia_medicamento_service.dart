import 'dart:convert';

import 'package:http/http.dart' as http;

class DadosOficiaisMedicamento {
  final bool encontradoNaBaseOficial;
  final String nomeOficial;
  final String principioAtivo;
  final String classeTerapeutica;
  final String numeroRegistroAnvisa;
  final String fabricante;
  final bool disponivelNoSus;
  final String linkBulaOficialAnvisa;
  final String fonteDados;

  DadosOficiaisMedicamento({
    required this.encontradoNaBaseOficial,
    required this.nomeOficial,
    required this.principioAtivo,
    required this.classeTerapeutica,
    required this.numeroRegistroAnvisa,
    required this.fabricante,
    required this.disponivelNoSus,
    required this.linkBulaOficialAnvisa,
    required this.fonteDados,
  });

  factory DadosOficiaisMedicamento.fromJson(Map<String, dynamic> json) {
    return DadosOficiaisMedicamento(
      encontradoNaBaseOficial: json['encontradoNaBaseOficial'] == true,
      nomeOficial: (json['nomeOficial'] ?? '').toString(),
      principioAtivo: (json['principioAtivo'] ?? '').toString(),
      classeTerapeutica: (json['classeTerapeutica'] ?? '').toString(),
      numeroRegistroAnvisa: (json['numeroRegistroAnvisa'] ?? '').toString(),
      fabricante: (json['fabricante'] ?? '').toString(),
      disponivelNoSus: json['disponivelNoSus'] == true,
      linkBulaOficialAnvisa: (json['linkBulaOficialAnvisa'] ?? '').toString(),
      fonteDados: (json['fonteDados'] ?? '').toString(),
    );
  }
}

class ConsultaIaResultado {
  final String resposta;
  final String avisoSeguranca;
  final DadosOficiaisMedicamento? dadosOficiais;

  ConsultaIaResultado({
    required this.resposta,
    required this.avisoSeguranca,
    this.dadosOficiais,
  });

  factory ConsultaIaResultado.fromJson(Map<String, dynamic> json) {
    final dadosMap = json['dadosOficiais'] as Map<String, dynamic>?;
    return ConsultaIaResultado(
      resposta: (json['resposta'] ?? '').toString(),
      avisoSeguranca: (json['avisoSeguranca'] ?? '').toString(),
      dadosOficiais: dadosMap != null
          ? DadosOficiaisMedicamento.fromJson(dadosMap)
          : null,
    );
  }
}

class IaMedicamentoService {
  final String baseUrl;

  IaMedicamentoService({required this.baseUrl});

  Future<ConsultaIaResultado> consultarMedicamento({
    required String tipoConsulta, // 'BULA' ou 'INTERACAO'
    required String medicamentoPrincipal,
    List<String> outrosMedicamentos = const [],
  }) async {
    final uri = Uri.parse('$baseUrl/api/ia/consultar-medicamento');
    final response = await http.post(
      uri,
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'tipoConsulta': tipoConsulta,
        'medicamentoPrincipal': medicamentoPrincipal,
        'outrosMedicamentos': outrosMedicamentos,
      }),
    );

    if (response.statusCode != 200) {
      String mensagem =
          'Não foi possível consultar a I.A. (${response.statusCode})';
      try {
        final erroJson =
            jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
        if (erroJson['erro'] != null) {
          mensagem = erroJson['erro'].toString();
        }
      } catch (_) {}
      throw Exception(mensagem);
    }

    final decoded =
        jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
    return ConsultaIaResultado.fromJson(decoded);
  }
}
