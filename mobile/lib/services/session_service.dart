import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../models/usuario_model.dart';
import 'auth_vinculo_service.dart';

class SessionService {
  static const String _chaveUsuario = 'cuidamed_usuario_sessao';
  static const String _chavePacienteAlvo = 'cuidamed_paciente_alvo_id';

  static Future<void> salvarSessao(UsuarioModel usuario) async {
    final prefs = await SharedPreferences.getInstance();
    final String usuarioJson = jsonEncode(usuario.toJson());
    await prefs.setString(_chaveUsuario, usuarioJson);
  }

  static Future<UsuarioModel?> obterSessaoAtiva() async {
    final prefs = await SharedPreferences.getInstance();
    final String? usuarioJson = prefs.getString(_chaveUsuario);

    if (usuarioJson == null || usuarioJson.isEmpty) {
      return null;
    }

    try {
      final Map<String, dynamic> mapa = jsonDecode(usuarioJson);
      return UsuarioModel.fromJson(mapa);
    } catch (_) {
      await prefs.remove(_chaveUsuario);
      return null;
    }
  }

  static Future<void> definirPacienteAlvoId(int? pacienteId) async {
    final prefs = await SharedPreferences.getInstance();
    if (pacienteId != null && pacienteId > 0) {
      await prefs.setInt(_chavePacienteAlvo, pacienteId);
    } else {
      await prefs.remove(_chavePacienteAlvo);
    }
  }

  static Future<int?> obterPacienteAlvoId() async {
    final prefs = await SharedPreferences.getInstance();
    final int? id = prefs.getInt(_chavePacienteAlvo);
    if (id != null && id > 0) {
      return id;
    }
    return null;
  }

  static Future<int?> obterUsuarioIdAtivo() async {
    final UsuarioModel? usuario = await obterSessaoAtiva();
    if (usuario == null) {
      return null;
    }

    if (usuario.tipoPerfil.toUpperCase() == 'CUIDADOR') {
      final int? pacienteAlvo = await obterPacienteAlvoId();
      if (pacienteAlvo != null) {
        return pacienteAlvo;
      }
    }

    return usuario.id;
  }

  static Future headersAutenticados({
    bool incluirJson = true,
    int? usuarioIdOverride,
  }) async {
    final int? usuarioId =
      usuarioIdOverride ?? await obterUsuarioIdAtivo();
    final headers = <String, String>{};

    if (incluirJson) {
      headers['Content-Type'] = 'application/json';
      headers['Accept'] = 'application/json';
    }

    if (usuarioId != null) {
      headers['X-Usuario-Id'] = usuarioId.toString();
    }

    return headers;
  }

  static Future<void> encerrarSessao() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_chaveUsuario);
    await prefs.remove(_chavePacienteAlvo);

    try {
      await AuthVinculoService().sairGoogle();
    } catch (_) {
      // Sessao local removida mesmo sem conexao
    }
  }
}