import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest_all.dart' as tz;
import 'package:timezone/timezone.dart' as tz;

class ItemAlarmeAgendado {
  final String chaveUnica;
  final String nomeMedicamento;
  final String? dosagem;
  final String horario;
  final String? horarioPreAviso;
  final bool recorrente;
  final List<int> diasSemana; // 1 (Seg) a 7 (Dom)
  final bool ativo;

  const ItemAlarmeAgendado({
    required this.chaveUnica,
    required this.nomeMedicamento,
    this.dosagem,
    required this.horario,
    this.horarioPreAviso,
    this.recorrente = true,
    this.diasSemana = const [1, 2, 3, 4, 5, 6, 7],
    this.ativo = true,
  });
}

class AlarmeNotificacaoService {
  AlarmeNotificacaoService._();
  static final AlarmeNotificacaoService instance = AlarmeNotificacaoService._();

  static const String _canalId = 'cuidamed_alarmes_doses_v1';
  static const String _canalNome = 'Alarmes de Medicamentos (CuidaMed 50+)';
  static const String _canalDescricao =
      'Alertas sonoros 5 minutos antes e no horário exato da medicação.';

  final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();

  bool _inicializado = false;

  Future<void> inicializar() async {
    if (_inicializado) return;

    tz.initializeTimeZones();
    try {
      // Fuso horário padrão do Brasil (Aracaju / Brasília - UTC-3)
      tz.setLocalLocation(tz.getLocation('America/Maceio'));
    } catch (_) {
      try {
        tz.setLocalLocation(tz.getLocation('America/Sao_Paulo'));
      } catch (_) {}
    }

    const androidInit = AndroidInitializationSettings('@mipmap/ic_launcher');
    const iosInit = DarwinInitializationSettings(
      requestAlertPermission: true,
      requestBadgePermission: true,
      requestSoundPermission: true,
    );

    await _plugin.initialize(
      const InitializationSettings(android: androidInit, iOS: iosInit),
    );

    final androidImpl = _plugin
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >();

    if (androidImpl != null) {
      await androidImpl.requestNotificationsPermission();
      await androidImpl.requestExactAlarmsPermission();

      await androidImpl.createNotificationChannel(
        const AndroidNotificationChannel(
          _canalId,
          _canalNome,
          description: _canalDescricao,
          importance: Importance.max,
          playSound: true,
          enableVibration: true,
          audioAttributesUsage: AudioAttributesUsage.alarm,
        ),
      );
    }

    _inicializado = true;
  }

  NotificationDetails _detalhesAlarme() {
    return const NotificationDetails(
      android: AndroidNotificationDetails(
        _canalId,
        _canalNome,
        channelDescription: _canalDescricao,
        importance: Importance.max,
        priority: Priority.max,
        category: AndroidNotificationCategory.alarm,
        fullScreenIntent: true,
        playSound: true,
        enableVibration: true,
        audioAttributesUsage: AudioAttributesUsage.alarm,
        visibility: NotificationVisibility.public,
      ),
      iOS: DarwinNotificationDetails(
        presentAlert: true,
        presentBadge: true,
        presentSound: true,
        interruptionLevel: InterruptionLevel.timeSensitive,
      ),
    );
  }

  (int, int)? _extrairHoraMinuto(String? textoHora) {
    if (textoHora == null || textoHora.trim().isEmpty) return null;
    final partes = textoHora.trim().split(':');
    if (partes.length < 2) return null;
    final h = int.tryParse(partes[0]);
    final m = int.tryParse(partes[1]);
    if (h == null || m == null || h < 0 || h > 23 || m < 0 || m > 59) {
      return null;
    }
    return (h, m);
  }

  (int, int) _subtrairCincoMinutos(int hora, int minuto) {
    final total = (((hora * 60 + minuto - 5) % 1440) + 1440) % 1440;
    return (total ~/ 60, total % 60);
  }

  tz.TZDateTime _proximaDataHora(int hora, int minuto, {int? diaSemana}) {
    final agora = tz.TZDateTime.now(tz.local);
    var agendada = tz.TZDateTime(
      tz.local,
      agora.year,
      agora.month,
      agora.day,
      hora,
      minuto,
    );

    if (diaSemana != null) {
      while (agendada.weekday != diaSemana || !agendada.isAfter(agora)) {
        agendada = agendada.add(const Duration(days: 1));
      }
      return agendada;
    }

    if (!agendada.isAfter(agora)) {
      agendada = agendada.add(const Duration(days: 1));
    }
    return agendada;
  }

  int _gerarIdNotificacao(String chave, int sufixo) {
    final hash = chave.hashCode & 0x0FFFFFFF;
    return (hash % 10000000) * 20 + sufixo;
  }

  /// Sincroniza todos os alarmes ativos (RN10: 5 min antes e na hora exata)
  Future<void> sincronizarAlarmes(List<ItemAlarmeAgendado> itens) async {
    await inicializar();
    await _plugin.cancelAll();

    for (final item in itens) {
      if (!item.ativo) continue;
      final hmExato = _extrairHoraMinuto(item.horario);
      if (hmExato == null) continue;

      final (horaExata, minExato) = hmExato;
      final hmPre =
          _extrairHoraMinuto(item.horarioPreAviso) ??
          _subtrairCincoMinutos(horaExata, minExato);
      final (horaPre, minPre) = hmPre;

      final doseTexto = (item.dosagem != null && item.dosagem!.trim().isNotEmpty)
          ? ' (${item.dosagem!.trim()})'
          : '';
      final horaFormatada =
          '${horaExata.toString().padLeft(2, '0')}:${minExato.toString().padLeft(2, '0')}';

      final dias = item.recorrente
          ? (item.diasSemana.isEmpty ? [1, 2, 3, 4, 5, 6, 7] : item.diasSemana)
          : <int>[];

      if (dias.isEmpty) {
        // Somente 1 vez (próxima ocorrência)
        await _agendarUmToque(
          id: _gerarIdNotificacao(item.chaveUnica, 1),
          titulo: '🔔 Faltam 5 min: ${item.nomeMedicamento}',
          corpo: 'Prepare sua dose$doseTexto para às $horaFormatada.',
          dataHora: _proximaDataHora(horaPre, minPre),
          semanal: false,
        );
        await _agendarUmToque(
          id: _gerarIdNotificacao(item.chaveUnica, 2),
          titulo: '⏰ Hora do remédio: ${item.nomeMedicamento}',
          corpo: 'Tomar agora$doseTexto • Horário: $horaFormatada.',
          dataHora: _proximaDataHora(horaExata, minExato),
          semanal: false,
        );
      } else {
        for (final dia in dias) {
          await _agendarUmToque(
            id: _gerarIdNotificacao(item.chaveUnica, dia * 2),
            titulo: '🔔 Faltam 5 min: ${item.nomeMedicamento}',
            corpo: 'Prepare sua dose$doseTexto para às $horaFormatada.',
            dataHora: _proximaDataHora(horaPre, minPre, diaSemana: dia),
            semanal: true,
          );
          await _agendarUmToque(
            id: _gerarIdNotificacao(item.chaveUnica, dia * 2 + 1),
            titulo: '⏰ Hora do remédio: ${item.nomeMedicamento}',
            corpo: 'Tomar agora$doseTexto • Horário: $horaFormatada.',
            dataHora: _proximaDataHora(horaExata, minExato, diaSemana: dia),
            semanal: true,
          );
        }
      }
    }
  }

  Future<void> _agendarUmToque({
    required int id,
    required String titulo,
    required String corpo,
    required tz.TZDateTime dataHora,
    required bool semanal,
  }) async {
    try {
      await _plugin.zonedSchedule(
        id,
        titulo,
        corpo,
        dataHora,
        _detalhesAlarme(),
        androidScheduleMode: AndroidScheduleMode.exactAllowWhileIdle,
        uiLocalNotificationDateInterpretation:
            UILocalNotificationDateInterpretation.absoluteTime,
        matchDateTimeComponents:
            semanal ? DateTimeComponents.dayOfWeekAndTime : null,
      );
    } catch (_) {
      // Fallback caso o aparelho restrinja exactAllowWhileIdle
      await _plugin.zonedSchedule(
        id,
        titulo,
        corpo,
        dataHora,
        _detalhesAlarme(),
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
        uiLocalNotificationDateInterpretation:
            UILocalNotificationDateInterpretation.absoluteTime,
        matchDateTimeComponents:
            semanal ? DateTimeComponents.dayOfWeekAndTime : null,
      );
    }
  }

  /// Dispara um toque imediato para testar o som e a vibração do alarme
  Future<void> testarAlarmeImediato() async {
    await inicializar();
    await _plugin.show(
      999999,
      '⏰ Teste de Alarme • CuidaMed 50+',
      'Os lembretes de 5 minutos antes e do horário exato estão ativos!',
      _detalhesAlarme(),
    );
  }
}