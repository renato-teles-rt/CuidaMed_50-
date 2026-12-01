import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../config/api_config.dart';
import '../models/medicamento_model.dart';
import 'session_service.dart';

/// Catálogo de medicações e controle de estoque do paciente.
///
/// Sincroniza com o back-end (`/api/medicamentos/paciente/{id}`) e mantém
/// cache local em `SharedPreferences` para leitura offline.
class MedicamentoService {
  static const String _prefixoChave = 'cuidamed_medicamentos_';

  String _chave(int pacienteId) => '$_prefixoChave$pacienteId';

  Future<int> _resolverPacienteIdEfetivo(int pacienteIdInformado) async {
    final sessao = await SessionService.obterSessaoAtiva();
    if (sessao != null && sessao.tipoPerfil.toUpperCase() == 'CUIDADOR') {
      final alvoId = await SessionService.obterPacienteAlvoId();
      if (alvoId != null && alvoId > 0) {
        return alvoId;
      }
    }
    return pacienteIdInformado;
  }

  Future<List<MedicamentoModel>> listar(int pacienteId) async {
    final alvoId = await _resolverPacienteIdEfetivo(pacienteId);
    final prefs = await SharedPreferences.getInstance();

    final String? json;
    try {
      json = prefs.getString(_chave(alvoId));
    } catch (_) {
      await prefs.remove(_chave(alvoId));
      return [];
    }

    if (json == null || json.isEmpty) return [];

    try {
      final dynamic decodificado = jsonDecode(json);
      if (decodificado is! List) return [];
      return decodificado
          .where((item) => item is Map)
          .map(
            (item) => MedicamentoModel.fromJson(
              Map<String, dynamic>.from(item as Map),
            ),
          )
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> salvarLista(int pacienteId, List<MedicamentoModel> itens) async {
    final alvoId = await _resolverPacienteIdEfetivo(pacienteId);
    final prefs = await SharedPreferences.getInstance();
    final ordenados = List<MedicamentoModel>.from(itens)
      ..sort((a, b) => a.nome.toLowerCase().compareTo(b.nome.toLowerCase()));
    await prefs.setString(
      _chave(alvoId),
      jsonEncode(ordenados.map((m) => m.toJson()).toList()),
    );
  }

  Future<void> adicionar(int pacienteId, MedicamentoModel medicamento) async {
    final alvoId = await _resolverPacienteIdEfetivo(pacienteId);
    final itens = await listar(alvoId);
    itens.add(medicamento);
    await salvarLista(alvoId, itens);

    try {
      final headers = await SessionService.headersAutenticados(
        usuarioIdOverride: alvoId,
      );
      final response = await http.post(
        ApiConfig.medicamentos('/paciente/$alvoId'),
        headers: headers,
        body: jsonEncode(medicamento.toJson()),
      );
      if (response.statusCode == 201 || response.statusCode == 200) {
        final criado = MedicamentoModel.fromJson(
          Map<String, dynamic>.from(
            jsonDecode(utf8.decode(response.bodyBytes)) as Map,
          ),
        );
        final atualizados = await listar(alvoId);
        final idx = atualizados.indexWhere((m) => m.id == medicamento.id);
        if (idx >= 0) {
          atualizados[idx] = criado;
          await salvarLista(alvoId, atualizados);
        }
      }
    } catch (_) {
      // Mantém salvo localmente se o servidor estiver offline.
    }
  }

  Future<void> atualizar(int pacienteId, MedicamentoModel medicamento) async {
    final alvoId = await _resolverPacienteIdEfetivo(pacienteId);
    final itens = await listar(alvoId);
    final indice = itens.indexWhere((m) => m.id == medicamento.id);
    if (indice >= 0) {
      itens[indice] = medicamento;
      await salvarLista(alvoId, itens);
    }

    try {
      final headers = await SessionService.headersAutenticados(
        usuarioIdOverride: alvoId,
      );
      await http.put(
        ApiConfig.medicamentos('/paciente/$alvoId/${medicamento.id}'),
        headers: headers,
        body: jsonEncode(medicamento.toJson()),
      );
    } catch (_) {}
  }

  Future<void> repor(
    int pacienteId,
    String medicamentoId,
    int quantidade,
  ) async {
    final alvoId = await _resolverPacienteIdEfetivo(pacienteId);
    final itens = await listar(alvoId);
    final indice = itens.indexWhere((m) => m.id == medicamentoId);
    if (indice >= 0) {
      final atual = itens[indice];
      itens[indice] = atual.copyWith(
        quantidadeTotal: atual.quantidadeTotal + quantidade,
      );
      await salvarLista(alvoId, itens);
    }

    try {
      final headers = await SessionService.headersAutenticados(
        usuarioIdOverride: alvoId,
      );
      await http.post(
        ApiConfig.medicamentos('/paciente/$alvoId/$medicamentoId/repor'),
        headers: headers,
        body: jsonEncode({'quantidade': quantidade}),
      );
    } catch (_) {}
  }

  Future<void> registrarDose(int pacienteId, String medicamentoId) async {
    final alvoId = await _resolverPacienteIdEfetivo(pacienteId);
    final itens = await listar(alvoId);
    final indice = itens.indexWhere((m) => m.id == medicamentoId);
    if (indice >= 0) {
      final atual = itens[indice];
      final restante = atual.quantidadeTotal - atual.quantidadePorDose;
      itens[indice] = atual.copyWith(
        quantidadeTotal: restante < 0 ? 0 : restante,
      );
      await salvarLista(alvoId, itens);
    }

    try {
      final headers = await SessionService.headersAutenticados(
        usuarioIdOverride: alvoId,
      );
      await http.post(
        ApiConfig.medicamentos('/paciente/$alvoId/$medicamentoId/dose'),
        headers: headers,
      );
    } catch (_) {}
  }

  Future<void> remover(int pacienteId, String medicamentoId) async {
    final alvoId = await _resolverPacienteIdEfetivo(pacienteId);
    final itens = await listar(alvoId);
    itens.removeWhere((m) => m.id == medicamentoId);
    await salvarLista(alvoId, itens);

    try {
      final headers = await SessionService.headersAutenticados(
        incluirJson: false,
        usuarioIdOverride: alvoId,
      );
      await http.delete(
        ApiConfig.medicamentos('/paciente/$alvoId/$medicamentoId'),
        headers: headers,
      );
    } catch (_) {}
  }

  Future<List<MedicamentoModel>> sincronizar(int pacienteId) async {
    final alvoId = await _resolverPacienteIdEfetivo(pacienteId);
    try {
      final headers = await SessionService.headersAutenticados(
        incluirJson: false,
        usuarioIdOverride: alvoId,
      );
      final response = await http.get(
        ApiConfig.medicamentos('/paciente/$alvoId'),
        headers: headers,
      );

      if (response.statusCode == 200) {
        final List<dynamic> lista =
            jsonDecode(utf8.decode(response.bodyBytes)) as List<dynamic>;
        final remotos = lista
            .where((item) => item is Map)
            .map(
              (item) => MedicamentoModel.fromJson(
                Map<String, dynamic>.from(item as Map),
              ),
            )
            .toList();
        await salvarLista(alvoId, remotos);
        return remotos;
      }
    } catch (_) {
      // Sem conexão: usa o catálogo local.
    }

    return listar(alvoId);
  }
}