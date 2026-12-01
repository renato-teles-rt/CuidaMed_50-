import 'package:flutter/foundation.dart'
    show TargetPlatform, defaultTargetPlatform, kIsWeb;

class ApiConfig {
  static const String _baseDefinida = String.fromEnvironment('API_BASE_URL');

  static String get baseUrl {
    final definida = _baseDefinida.trim();
    if (definida.isNotEmpty) {
      final limpo = definida.replaceAll(RegExp(r'/+$'), '');
      if (limpo.toLowerCase().endsWith('/api/auth')) {
        return limpo.substring(0, limpo.length - 9);
      }
      if (limpo.toLowerCase().endsWith('/api')) {
        return limpo.substring(0, limpo.length - 4);
      }
      return limpo;
    }

    if (kIsWeb) return 'http://localhost:8080';

    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return 'http://10.0.2.2:8080';
      default:
        return 'http://localhost:8080';
    }
  }

  static String get apiBaseUrl => '$baseUrl/api';

  static Uri auth(String caminho) => Uri.parse('$baseUrl/api/auth$caminho');

  static Uri medicamentos(String caminho) =>
      Uri.parse('$baseUrl/api/medicamentos$caminho');

  static Uri agendamentos([String caminho = '']) =>
      Uri.parse('$baseUrl/api/agendamentos$caminho');
}
