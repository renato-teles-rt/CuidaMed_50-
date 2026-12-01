import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models/medicamento_model.dart';
import '../models/usuario_model.dart';
import '../services/agendamento_dose_service.dart';
import '../services/alarme_notificacao_service.dart';
import '../services/medicamento_service.dart';
import '../services/session_service.dart';
import 'agendamentos_doses_view.dart';
import 'catalogo_estoque_view.dart';
import 'login_view.dart';
import 'painel_vinculo_view.dart';
import 'pesquisa_ia_screen.dart';
import 'suporte_view.dart';

class ItemDoseHome {
  final int? doseId;
  final int? agendamentoId;
  final String nomeMedicamento;
  String comprimidos;
  String horario;
  String? horarioPreAviso;
  String status; // PENDENTE, ADIADO, TOMADO

  ItemDoseHome({
    this.doseId,
    this.agendamentoId,
    required this.nomeMedicamento,
    required this.comprimidos,
    required this.horario,
    this.horarioPreAviso,
    this.status = 'PENDENTE',
  });

  String get chaveUnica =>
      '${agendamentoId ?? 'sem_id'}_${nomeMedicamento.toLowerCase()}_$horario';
}

class HomePacienteView extends StatefulWidget {
  final UsuarioModel usuario;
  final String apiBaseUrl;

  static const String defaultApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://192.168.1.100:8080',
  );

  const HomePacienteView({
    super.key,
    required this.usuario,
    this.apiBaseUrl = defaultApiBaseUrl,
  });

  @override
  State<HomePacienteView> createState() => _HomePacienteViewState();
}

class _HomePacienteViewState extends State<HomePacienteView>
    with WidgetsBindingObserver {
  static const Color _corPrimaria = Color(0xFF0F4C81);

  // Cache estático em memória para preservar TOMADO e ADIADO ao voltar de outras telas
  static final Map<String, ({String status, String horario})> _ajustesRecentes =
      {};

  final AgendamentoDoseService _agendamentoService = AgendamentoDoseService();
  final MedicamentoService _medicamentoService = MedicamentoService();

  Timer? _pollingTimer;
  bool _sincronizandoSilencioso = false;

  bool _carregando = true;
  String? _erroConexao;
  List<ItemDoseHome> _itensAtivosHome = [];
  List<ItemDoseHome> _historicoTomados = [];
  List<MedicamentoModel> _catalogo = [];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _carregarDadosHome();
    _pollingTimer = Timer.periodic(const Duration(seconds: 6), (_) {
      if (mounted) {
        _carregarDadosHome(silencioso: true);
      }
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && mounted) {
      _carregarDadosHome(silencioso: true);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _pollingTimer?.cancel();
    super.dispose();
  }

  int get _alertasEstoque => _catalogo.where((m) => m.estoqueBaixo).length;

  Future<void> _sincronizarAlarmesHome(List<ItemDoseHome> ativos) async {
    try {
      final itensAlarme = ativos
          .where((item) => item.status != 'TOMADO' && item.horario != '--:--')
          .map(
            (item) => ItemAlarmeAgendado(
              chaveUnica: item.agendamentoId != null
                  ? 'ag_${item.agendamentoId}'
                  : item.chaveUnica,
              nomeMedicamento: item.nomeMedicamento,
              dosagem: item.comprimidos,
              horario: item.horario,
              horarioPreAviso:
                  item.horarioPreAviso ?? _adicionarMinutos(item.horario, -5),
              recorrente: item.status != 'ADIADO',
              ativo: true,
            ),
          )
          .toList();

      await AlarmeNotificacaoService.instance.sincronizarAlarmes(itensAlarme);
    } catch (_) {}
  }

  List<String> _coletarNomesMedicamentosUsuario() {
    final nomes = <String>{};
    for (final item in _itensAtivosHome) {
      if (item.nomeMedicamento.trim().isNotEmpty) {
        nomes.add(item.nomeMedicamento.trim());
      }
    }
    for (final item in _historicoTomados) {
      if (item.nomeMedicamento.trim().isNotEmpty) {
        nomes.add(item.nomeMedicamento.trim());
      }
    }
    for (final med in _catalogo) {
      if (med.nome.trim().isNotEmpty) {
        nomes.add(med.nome.trim());
      }
    }
    return nomes.toList();
  }

  void _abrirPesquisaIa() {
    final urlEfetiva = widget.apiBaseUrl == HomePacienteView.defaultApiBaseUrl
        ? AgendamentoDoseService.hostBaseUrl
        : widget.apiBaseUrl;

    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => PesquisaIaScreen(
          baseUrl: urlEfetiva,
          medicamentosAtivosUsuario: _coletarNomesMedicamentosUsuario(),
        ),
      ),
    );
  }

  Future<void> _abrirCatalogoEstoque() async {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => CatalogoEstoqueView(usuario: widget.usuario),
      ),
    );
    if (!mounted) return;
    final atualizado = await _medicamentoService.sincronizar(widget.usuario.id);
    if (mounted) {
      setState(() => _catalogo = atualizado);
    }
  }

  void _abrirSuporte() {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => SuporteView(
          nomeUsuario: widget.usuario.nome,
          perfilUsuario: 'Paciente',
        ),
      ),
    );
  }

  String _formatarHoraCurta(String? hora) {
    if (hora == null || hora.trim().isEmpty) return '--:--';
    final partes = hora.trim().split(':');
    if (partes.length >= 2) {
      return '${partes[0].padLeft(2, '0')}:${partes[1].padLeft(2, '0')}';
    }
    return hora.trim();
  }

  String _adicionarMinutos(String horaHhMm, int minutosExtra) {
    final partes = horaHhMm.split(':');
    final h = int.tryParse(partes.isNotEmpty ? partes[0] : '8') ?? 8;
    final m = int.tryParse(partes.length > 1 ? partes[1] : '0') ?? 0;
    final total =
        ((h * 60 + m + minutosExtra) % (24 * 60) + (24 * 60)) % (24 * 60);
    final nh = (total ~/ 60).toString().padLeft(2, '0');
    final nm = (total % 60).toString().padLeft(2, '0');
    return '$nh:$nm';
  }

  String _formatarTimeOfDay(TimeOfDay tod) {
    return '${tod.hour.toString().padLeft(2, '0')}:${tod.minute.toString().padLeft(2, '0')}';
  }

  String _formatarMedida(String valorBruto, {required bool usarComprimidos}) {
    final limpo = valorBruto.trim().replaceAll(',', '.');
    if (limpo.isEmpty) {
      return usarComprimidos ? '1 comprimido' : '50 mg';
    }

    final numero = double.tryParse(limpo);
    if (numero == null) {
      return usarComprimidos ? '1 comprimido' : '50 mg';
    }

    final textoNum = numero == numero.truncateToDouble()
        ? numero.toInt().toString()
        : limpo;

    if (usarComprimidos) {
      return numero == 1 ? '1 comprimido' : '$textoNum comprimidos';
    } else {
      return '$textoNum mg';
    }
  }

  Future<void> _carregarDadosHome({bool silencioso = false}) async {
    if (_sincronizandoSilencioso) return;
    if (silencioso) {
      _sincronizandoSilencioso = true;
    } else if (mounted) {
      setState(() {
        _carregando = true;
        _erroConexao = null;
      });
    }

    final catalogoAtual = await _medicamentoService.sincronizar(
      widget.usuario.id,
    );

    List<RegistroDoseModel> doses = [];
    List<AgendamentoModel> agendamentos = [];

    try {
      doses = await _agendamentoService.listarDosesHoje();
    } catch (_) {}

    try {
      agendamentos = await _agendamentoService.listarAgendamentos();
    } catch (_) {
      _sincronizandoSilencioso = false;
      if (!silencioso &&
          doses.isEmpty &&
          _itensAtivosHome.isEmpty &&
          _ajustesRecentes.isEmpty) {
        if (!mounted) return;
        setState(() {
          _catalogo = catalogoAtual;
          _erroConexao =
              'Não foi possível carregar seus remédios agora. Confira a conexão com o servidor.';
          _carregando = false;
        });
        return;
      }
      if (!mounted) return;
      setState(() {
        _catalogo = catalogoAtual;
        if (!silencioso) _carregando = false;
      });
      return;
    }

    final List<ItemDoseHome> ativos = [];
    final List<ItemDoseHome> tomados = [];

    for (final dose in doses) {
      final horaApi = _formatarHoraCurta(dose.agendamento.horario);
      final qtd =
          (dose.agendamento.dosagem != null &&
              dose.agendamento.dosagem!.trim().isNotEmpty)
          ? dose.agendamento.dosagem!.trim()
          : '1 comprimido';

      final chaveBase =
          '${dose.agendamento.id ?? 'sem_id'}_${dose.agendamento.nomeMedicamento.toLowerCase()}_$horaApi';
      final statusServidor = dose.status.toUpperCase();
      final ajuste = statusServidor == 'TOMADO'
          ? null
          : _ajustesRecentes[chaveBase];

      if (statusServidor == 'TOMADO') {
        _ajustesRecentes.remove(chaveBase);
      }

      final statusFinal = ajuste?.status ?? statusServidor;
      final horarioFinal = ajuste?.horario ?? horaApi;
      final preAvisoFinal =
          ajuste == null && dose.agendamento.horarioPreAviso != null
          ? _formatarHoraCurta(dose.agendamento.horarioPreAviso)
          : (horarioFinal != '--:--'
                ? _adicionarMinutos(horarioFinal, -5)
                : null);

      final item = ItemDoseHome(
        doseId: dose.id,
        agendamentoId: dose.agendamento.id,
        nomeMedicamento: dose.agendamento.nomeMedicamento,
        comprimidos: qtd,
        horario: horarioFinal,
        horarioPreAviso: preAvisoFinal,
        status: statusFinal,
      );

      if (item.status == 'TOMADO') {
        tomados.add(item);
      } else {
        ativos.add(item);
      }
    }

    for (final ag in agendamentos) {
      if (!ag.ativo) continue;
      final horaApi = _formatarHoraCurta(ag.horario);
      final qtd = (ag.dosagem != null && ag.dosagem!.trim().isNotEmpty)
          ? ag.dosagem!.trim()
          : '1 comprimido';

      final chaveBase =
          '${ag.id ?? 'sem_id'}_${ag.nomeMedicamento.toLowerCase()}_$horaApi';
      final ajuste = _ajustesRecentes[chaveBase];
      final statusFinal = ajuste?.status ?? 'PENDENTE';
      final horarioFinal = ajuste?.horario ?? horaApi;
      final preAvisoFinal = ajuste == null && ag.horarioPreAviso != null
          ? _formatarHoraCurta(ag.horarioPreAviso)
          : (horarioFinal != '--:--'
                ? _adicionarMinutos(horarioFinal, -5)
                : null);

      final jaExisteEmAtivos = ativos.any(
        (i) =>
            (ag.id != null && i.agendamentoId == ag.id) ||
            (i.nomeMedicamento.toLowerCase() ==
                    ag.nomeMedicamento.toLowerCase() &&
                i.horario == horarioFinal),
      );
      final jaExisteEmTomados = tomados.any(
        (i) =>
            (ag.id != null && i.agendamentoId == ag.id) ||
            (i.nomeMedicamento.toLowerCase() ==
                    ag.nomeMedicamento.toLowerCase() &&
                i.horario == horarioFinal),
      );

      if (!jaExisteEmAtivos && !jaExisteEmTomados) {
        final item = ItemDoseHome(
          agendamentoId: ag.id,
          nomeMedicamento: ag.nomeMedicamento,
          comprimidos: qtd,
          horario: horarioFinal,
          horarioPreAviso: preAvisoFinal,
          status: statusFinal,
        );
        if (statusFinal == 'TOMADO') {
          tomados.add(item);
        } else {
          ativos.add(item);
        }
      }
    }

    ativos.sort((a, b) => a.horario.compareTo(b.horario));
    tomados.sort((a, b) => a.horario.compareTo(b.horario));

    await _sincronizarAlarmesHome(ativos);

    _sincronizandoSilencioso = false;
    if (!mounted) return;
    setState(() {
      _catalogo = catalogoAtual;
      _itensAtivosHome = ativos;
      _historicoTomados = tomados;
      _erroConexao = null;
      if (!silencioso) {
        _carregando = false;
      }
    });
  }

  /// Sincroniza a quantidade inicial informada no cadastro rápido da Home
  /// com o catálogo de estoque (local e back-end).
  Future<void> _registrarEstoqueInicial({
    required String nome,
    required String dosagem,
    required String horario,
    required int quantidadePorDose,
    required int quantidadeDisponivel,
  }) async {
    final lista = await _medicamentoService.listar(widget.usuario.id);
    final idx = lista.indexWhere(
      (m) => m.nome.trim().toLowerCase() == nome.trim().toLowerCase(),
    );

    if (idx >= 0) {
      final existente = lista[idx];
      await _medicamentoService.atualizar(
        widget.usuario.id,
        MedicamentoModel(
          id: existente.id,
          nome: existente.nome,
          dosagem: dosagem,
          horario: horario,
          quantidadePorDose: quantidadePorDose,
          quantidadeTotal: quantidadeDisponivel,
          diasAlerta: existente.diasAlerta,
          observacao: existente.observacao,
        ),
      );
    } else {
      await _medicamentoService.adicionar(
        widget.usuario.id,
        MedicamentoModel(
          id: DateTime.now().millisecondsSinceEpoch.toString(),
          nome: nome,
          dosagem: dosagem,
          horario: horario,
          quantidadePorDose: quantidadePorDose,
          quantidadeTotal: quantidadeDisponivel,
        ),
      );
    }
  }

  /// Desconta automaticamente uma dose do estoque do catálogo (local + back-end).
  Future<String?> _descontarDoEstoque(String nomeMedicamento) async {
    final lista = await _medicamentoService.listar(widget.usuario.id);
    final idx = lista.indexWhere(
      (m) =>
          m.nome.trim().toLowerCase() == nomeMedicamento.trim().toLowerCase(),
    );
    if (idx < 0) return null;

    final atual = lista[idx];
    if (atual.quantidadeTotal <= 0) {
      return 'Atenção: ${atual.nome} já está com estoque zerado.';
    }

    await _medicamentoService.registrarDose(widget.usuario.id, atual.id);
    final novaLista = await _medicamentoService.listar(widget.usuario.id);
    if (mounted) {
      setState(() => _catalogo = novaLista);
    }

    final atualizado = novaLista.firstWhere(
      (m) => m.id == atual.id,
      orElse: () => atual.copyWith(
        quantidadeTotal: (atual.quantidadeTotal - atual.quantidadePorDose)
            .clamp(0, 999999),
      ),
    );

    if (atualizado.statusEstoque == StatusEstoque.esgotado) {
      return 'Estoque de ${atualizado.nome} zerou! Reponha antes da próxima dose.';
    }
    if (atualizado.estoqueBaixo) {
      return 'Estoque de ${atualizado.nome} baixo (${atualizado.quantidadeTotal} restante(s)).';
    }
    return null;
  }

  Future<void> _marcarTomado(ItemDoseHome item, int index) async {
    final chave = item.chaveUnica;
    try {
      if (item.doseId != null) {
        await _agendamentoService.confirmarDoseTomada(item.doseId!);
      }
    } catch (_) {}

    final avisoEstoque = await _descontarDoEstoque(item.nomeMedicamento);

    if (!mounted) return;
    _ajustesRecentes[chave] = (status: 'TOMADO', horario: item.horario);

    setState(() {
      item.status = 'TOMADO';
      _itensAtivosHome.removeAt(index);
      _historicoTomados.add(item);
    });

    final msg = avisoEstoque != null
        ? '${item.nomeMedicamento} marcado como TOMADO. $avisoEstoque'
        : '${item.nomeMedicamento} marcado como TOMADO e movido para o histórico.';

    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  Future<void> _abrirOpcoesAdiar(ItemDoseHome item) async {
    await showModalBottomSheet<void>(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetCtx) {
        Future<void> aplicarNovoHorario(
          String novoHorario,
          String descricao,
        ) async {
          final chave = item.chaveUnica;
          final novoPreAviso = _adicionarMinutos(novoHorario, -5);
          _ajustesRecentes[chave] = (status: 'ADIADO', horario: novoHorario);

          setState(() {
            item.horario = novoHorario;
            item.horarioPreAviso = novoPreAviso;
            item.status = 'ADIADO';
            _itensAtivosHome.sort((a, b) => a.horario.compareTo(b.horario));
          });

          await _sincronizarAlarmesHome(_itensAtivosHome);

          if (!sheetCtx.mounted) return;
          Navigator.pop(sheetCtx);
          if (!mounted) return;
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                '${item.nomeMedicamento} adiado ($descricao) para às $novoHorario.',
              ),
            ),
          );
        }

        return Padding(
          padding: const EdgeInsets.fromLTRB(24, 24, 24, 32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Adiar ${item.nomeMedicamento}',
                style: const TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.bold,
                  color: _corPrimaria,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Horário atual: ${item.horario}',
                style: const TextStyle(fontSize: 16, color: Colors.black54),
              ),
              const SizedBox(height: 18),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: _corPrimaria,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                onPressed: () => aplicarNovoHorario(
                  _adicionarMinutos(item.horario, 15),
                  'em 15 minutos',
                ),
                child: const Text(
                  'Adiar em 15 minutos',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                ),
              ),
              const SizedBox(height: 10),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: _corPrimaria,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                onPressed: () => aplicarNovoHorario(
                  _adicionarMinutos(item.horario, 30),
                  'em 30 minutos',
                ),
                child: const Text(
                  'Adiar em 30 minutos',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                ),
              ),
              const SizedBox(height: 10),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: _corPrimaria,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                onPressed: () => aplicarNovoHorario(
                  _adicionarMinutos(item.horario, 60),
                  'em 1 hora',
                ),
                child: const Text(
                  'Adiar em 1 hora',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                ),
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  foregroundColor: _corPrimaria,
                  side: const BorderSide(color: _corPrimaria, width: 1.5),
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                icon: const Icon(Icons.schedule, size: 22),
                label: const Text(
                  'Horário personalizado',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                ),
                onPressed: () async {
                  final partes = item.horario.split(':');
                  final horaInicial = TimeOfDay(
                    hour:
                        (int.tryParse(partes.isNotEmpty ? partes[0] : '8') ?? 8)
                            .clamp(0, 23),
                    minute:
                        (int.tryParse(partes.length > 1 ? partes[1] : '0') ?? 0)
                            .clamp(0, 59),
                  );
                  final escolhido = await showTimePicker(
                    context: sheetCtx,
                    initialTime: horaInicial,
                  );
                  if (escolhido == null || !sheetCtx.mounted) return;
                  final horaFormatada = _formatarTimeOfDay(escolhido);
                  await aplicarNovoHorario(
                    horaFormatada,
                    'horário personalizado',
                  );
                },
              ),
            ],
          ),
        );
      },
    );
  }

  Future<void> _fazerLogout() async {
    _ajustesRecentes.clear();
    await SessionService.encerrarSessao();
    if (!mounted) return;
    Navigator.pushAndRemoveUntil(
      context,
      MaterialPageRoute(builder: (_) => const LoginView()),
      (route) => false,
    );
  }

  void _abrirFormularioNovoRemedio() {
    final nomeController = TextEditingController();
    final valorMedidaController = TextEditingController();
    final estoqueDisponivelController = TextEditingController();
    bool usarComprimidos = true;
    TimeOfDay horarioSelecionado = const TimeOfDay(hour: 8, minute: 0);
    bool salvando = false;
    String? erroModal;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetContext) {
        return StatefulBuilder(
          builder: (sheetContext, setModalState) {
            final horarioFormatado = _formatarTimeOfDay(horarioSelecionado);

            Future<void> salvarNoServidor() async {
              final nome = nomeController.text.trim();
              final medidaTexto = valorMedidaController.text.trim();
              final estoqueTexto = estoqueDisponivelController.text.trim();

              if (nome.isEmpty) {
                setModalState(() {
                  erroModal = 'Digite o nome do remédio.';
                });
                return;
              }

              if (medidaTexto.isEmpty) {
                setModalState(() {
                  erroModal = usarComprimidos
                      ? 'Digite a quantidade de comprimidos.'
                      : 'Digite a dose em mg.';
                });
                return;
              }

              final int? estoqueInformado = estoqueTexto.isEmpty
                  ? null
                  : int.tryParse(estoqueTexto);
              if (estoqueTexto.isNotEmpty &&
                  (estoqueInformado == null || estoqueInformado < 0)) {
                setModalState(() {
                  erroModal =
                      'Informe um número válido para a quantidade disponível.';
                });
                return;
              }

              setModalState(() {
                salvando = true;
                erroModal = null;
              });

              final medidaFinal = _formatarMedida(
                medidaTexto,
                usarComprimidos: usarComprimidos,
              );

              final numeroMedida =
                  double.tryParse(medidaTexto.replaceAll(',', '.')) ?? 1;
              final qtdPorDose = usarComprimidos && numeroMedida >= 1
                  ? numeroMedida.ceil()
                  : 1;

              try {
                await _agendamentoService.criarAgendamento(
                  AgendamentoModel(
                    nomeMedicamento: nome,
                    dosagem: medidaFinal,
                    horario: horarioFormatado,
                    ativo: true,
                  ),
                );

                if (estoqueInformado != null) {
                  await _registrarEstoqueInicial(
                    nome: nome,
                    dosagem: medidaFinal,
                    horario: horarioFormatado,
                    quantidadePorDose: qtdPorDose,
                    quantidadeDisponivel: estoqueInformado,
                  );
                }

                if (!sheetContext.mounted) return;
                Navigator.pop(sheetContext);

                if (!mounted) return;
                await _carregarDadosHome();
                if (!mounted) return;

                final textoEstoque = estoqueInformado != null
                    ? ' Estoque registrado: $estoqueInformado unidade(s).'
                    : '';
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(
                      '$nome adicionado para hoje às $horarioFormatado.$textoEstoque',
                    ),
                  ),
                );
              } on ApiException catch (e) {
                setModalState(() {
                  salvando = false;
                  erroModal = e.message;
                });
              } catch (_) {
                if (estoqueInformado != null) {
                  await _registrarEstoqueInicial(
                    nome: nome,
                    dosagem: medidaFinal,
                    horario: horarioFormatado,
                    quantidadePorDose: qtdPorDose,
                    quantidadeDisponivel: estoqueInformado,
                  );
                }
                if (!sheetContext.mounted) return;
                Navigator.pop(sheetContext);
                if (!mounted) return;
                final atualizado = await _medicamentoService.listar(
                  widget.usuario.id,
                );
                if (!mounted) return;
                setState(() {
                  _catalogo = atualizado;
                  _itensAtivosHome.add(
                    ItemDoseHome(
                      nomeMedicamento: nome,
                      comprimidos: medidaFinal,
                      horario: horarioFormatado,
                      horarioPreAviso: _adicionarMinutos(horarioFormatado, -5),
                      status: 'PENDENTE',
                    ),
                  );
                  _itensAtivosHome.sort(
                    (a, b) => a.horario.compareTo(b.horario),
                  );
                });
                await _sincronizarAlarmesHome(_itensAtivosHome);
              }
            }

            return Padding(
              padding: EdgeInsets.only(
                left: 24,
                right: 24,
                top: 24,
                bottom: MediaQuery.of(sheetContext).viewInsets.bottom + 24,
              ),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'Novo remédio',
                      style: TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.bold,
                        color: _corPrimaria,
                      ),
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Ele aparece aqui e em horários e doses de hoje.',
                      style: TextStyle(fontSize: 16, color: Colors.black54),
                    ),
                    const SizedBox(height: 20),
                    TextField(
                      controller: nomeController,
                      textCapitalization: TextCapitalization.sentences,
                      style: const TextStyle(fontSize: 19),
                      decoration: InputDecoration(
                        labelText: 'Nome do remédio',
                        hintText: 'Ex.: Losartana',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'Como deseja informar?',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: ChoiceChip(
                            label: const Center(
                              child: Text(
                                'Comprimidos',
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                            selected: usarComprimidos,
                            onSelected: salvando
                                ? null
                                : (_) {
                                    setModalState(() {
                                      usarComprimidos = true;
                                      valorMedidaController.clear();
                                    });
                                  },
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: ChoiceChip(
                            label: const Center(
                              child: Text(
                                'Dose (mg)',
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                            selected: !usarComprimidos,
                            onSelected: salvando
                                ? null
                                : (_) {
                                    setModalState(() {
                                      usarComprimidos = false;
                                      valorMedidaController.clear();
                                    });
                                  },
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: valorMedidaController,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      inputFormatters: [
                        FilteringTextInputFormatter.allow(RegExp(r'[0-9.,]')),
                      ],
                      style: const TextStyle(fontSize: 19),
                      decoration: InputDecoration(
                        labelText: usarComprimidos
                            ? 'Quantidade de comprimidos (somente número)'
                            : 'Dose em mg (somente número)',
                        hintText: usarComprimidos ? 'Ex.: 1 ou 2' : 'Ex.: 50',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    InkWell(
                      onTap: salvando
                          ? null
                          : () async {
                              final escolhido = await showTimePicker(
                                context: sheetContext,
                                initialTime: horarioSelecionado,
                              );
                              if (escolhido != null) {
                                setModalState(
                                  () => horarioSelecionado = escolhido,
                                );
                              }
                            },
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          vertical: 18,
                          horizontal: 16,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          border: Border.all(
                            color: Colors.grey.shade400,
                            width: 1.5,
                          ),
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'Que horas tomar?',
                              style: TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            Row(
                              children: [
                                const Icon(
                                  Icons.access_time,
                                  color: _corPrimaria,
                                  size: 24,
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  horarioFormatado,
                                  style: const TextStyle(
                                    fontSize: 22,
                                    fontWeight: FontWeight.bold,
                                    color: _corPrimaria,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: estoqueDisponivelController,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      style: const TextStyle(fontSize: 19),
                      decoration: InputDecoration(
                        labelText:
                            'Quantidade disponível no estoque (opcional)',
                        hintText: 'Ex.: 30 (comprimidos ou unidades na caixa)',
                        helperText:
                            'Desconta automaticamente ao marcar como TOMADO.',
                        helperStyle: const TextStyle(fontSize: 14),
                        prefixIcon: const Icon(
                          Icons.inventory_2_outlined,
                          color: _corPrimaria,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                    if (erroModal != null) ...[
                      const SizedBox(height: 12),
                      Text(
                        erroModal!,
                        style: TextStyle(
                          fontSize: 15,
                          color: Theme.of(sheetContext).colorScheme.error,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                    const SizedBox(height: 24),
                    ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: _corPrimaria,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 18),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      onPressed: salvando ? null : salvarNoServidor,
                      child: Text(
                        salvando ? 'Salvando...' : 'Salvar remédio',
                        style: const TextStyle(
                          fontSize: 19,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final totalHoje = _itensAtivosHome.length + _historicoTomados.length;

    return Scaffold(
      backgroundColor: const Color(0xFFF4F7FA),
      appBar: AppBar(
        title: const Text(
          'Meus remédios',
          style: TextStyle(fontSize: 21, fontWeight: FontWeight.bold),
        ),
        backgroundColor: _corPrimaria,
        foregroundColor: Colors.white,
        automaticallyImplyLeading: false,
        actions: [
          IconButton(
            icon: const Icon(Icons.notifications_active, size: 25),
            tooltip: 'Testar alarme',
            onPressed: () async {
              await AlarmeNotificacaoService.instance.testarAlarmeImediato();
              if (!context.mounted) return;
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Teste de alarme enviado para o aparelho!'),
                ),
              );
            },
          ),
          IconButton(
            icon: const Icon(Icons.inventory_2_outlined, size: 25),
            tooltip: 'Catálogo e estoque',
            onPressed: _abrirCatalogoEstoque,
          ),
          IconButton(
            icon: const Icon(Icons.auto_awesome, size: 25),
            tooltip: 'Pesquisar bula e interações (I.A.)',
            onPressed: _abrirPesquisaIa,
          ),
          IconButton(
            icon: const Icon(Icons.support_agent, size: 26),
            tooltip: 'Ajuda e suporte',
            onPressed: _abrirSuporte,
          ),
          IconButton(
            icon: const Icon(Icons.people_alt_outlined, size: 26),
            tooltip: 'Família e cuidadores',
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => PainelVinculoView(usuario: widget.usuario),
                ),
              );
            },
          ),
          IconButton(
            icon: const Icon(Icons.logout, size: 26),
            tooltip: 'Sair da conta',
            onPressed: _fazerLogout,
          ),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(20.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Olá, ${widget.usuario.nome}',
              style: const TextStyle(fontSize: 26, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 6),
            Text(
              _carregando
                  ? 'Carregando seus remédios de hoje...'
                  : totalHoje == 0
                  ? 'Nenhum remédio programado para hoje.'
                  : 'Tomados hoje: ${_historicoTomados.length} de $totalHoje.',
              style: const TextStyle(fontSize: 17, color: Colors.black54),
            ),
            const SizedBox(height: 16),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: Colors.white,
                foregroundColor: _corPrimaria,
                elevation: 0,
                side: const BorderSide(color: _corPrimaria, width: 1.5),
                padding: const EdgeInsets.symmetric(
                  vertical: 16,
                  horizontal: 18,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              onPressed: () async {
                final List<String> nomesTomados = _historicoTomados
                    .map((t) => '${t.nomeMedicamento} (${t.horario})')
                    .toList();
                await Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) =>
                        AgendamentosDosesView(nomesTomadosHoje: nomesTomados),
                  ),
                );
                if (mounted) {
                  _carregarDadosHome();
                }
              },
              icon: const Icon(Icons.alarm, size: 24),
              label: const Text(
                'Horários e doses de hoje',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                backgroundColor: _alertasEstoque > 0
                    ? Colors.orange.shade50
                    : Colors.white,
                foregroundColor: _alertasEstoque > 0
                    ? Colors.orange.shade900
                    : _corPrimaria,
                side: BorderSide(
                  color: _alertasEstoque > 0
                      ? Colors.orange.shade700
                      : _corPrimaria,
                  width: 1.5,
                ),
                padding: const EdgeInsets.symmetric(
                  vertical: 15,
                  horizontal: 18,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              onPressed: _abrirCatalogoEstoque,
              icon: Icon(
                _alertasEstoque > 0
                    ? Icons.warning_amber_rounded
                    : Icons.inventory_2_outlined,
                size: 22,
              ),
              label: Text(
                _alertasEstoque > 0
                    ? 'Catálogo e estoque ($_alertasEstoque em alerta)'
                    : 'Catálogo e estoque',
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
            const SizedBox(height: 10),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: Colors.white,
                foregroundColor: _corPrimaria,
                elevation: 0,
                side: const BorderSide(color: _corPrimaria, width: 1.5),
                padding: const EdgeInsets.symmetric(
                  vertical: 15,
                  horizontal: 18,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              onPressed: _abrirPesquisaIa,
              icon: const Icon(Icons.auto_awesome, size: 22),
              label: const Text(
                'Pesquisar bula e interações (I.A.)',
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold),
              ),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                backgroundColor: Colors.white,
                foregroundColor: _corPrimaria,
                side: const BorderSide(color: _corPrimaria, width: 1.5),
                padding: const EdgeInsets.symmetric(
                  vertical: 14,
                  horizontal: 18,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              onPressed: _abrirSuporte,
              icon: const Icon(Icons.support_agent, size: 22),
              label: const Text(
                'Ajuda e suporte',
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold),
              ),
            ),
            const SizedBox(height: 20),
            Expanded(
              child: _carregando
                  ? const Center(child: CircularProgressIndicator())
                  : _erroConexao != null
                  ? Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(
                            _erroConexao!,
                            style: const TextStyle(fontSize: 17),
                            textAlign: TextAlign.center,
                          ),
                          const SizedBox(height: 14),
                          ElevatedButton(
                            onPressed: _carregarDadosHome,
                            child: const Text('Tentar novamente'),
                          ),
                        ],
                      ),
                    )
                  : _itensAtivosHome.isEmpty
                  ? Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.check_circle_outline,
                            size: 72,
                            color: Colors.green.shade600,
                          ),
                          const SizedBox(height: 14),
                          const Text(
                            'Tudo certo por aqui hoje!',
                            style: TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.bold,
                            ),
                            textAlign: TextAlign.center,
                          ),
                          const SizedBox(height: 6),
                          const Text(
                            'Toque em "+ Novo remédio" para adicionar um horário.',
                            style: TextStyle(
                              fontSize: 16,
                              color: Colors.black54,
                            ),
                            textAlign: TextAlign.center,
                          ),
                        ],
                      ),
                    )
                  : RefreshIndicator(
                      onRefresh: _carregarDadosHome,
                      child: ListView.separated(
                        padding: const EdgeInsets.only(bottom: 90),
                        itemCount: _itensAtivosHome.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 12),
                        itemBuilder: (context, index) {
                          final item = _itensAtivosHome[index];
                          final adiado = item.status == 'ADIADO';
                          final horaPre =
                              item.horarioPreAviso ??
                              _adicionarMinutos(item.horario, -5);

                          return Container(
                            padding: const EdgeInsets.all(16),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(
                                color: adiado
                                    ? Colors.orange.shade400
                                    : Colors.grey.shade300,
                                width: 1.5,
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Row(
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 14,
                                        vertical: 10,
                                      ),
                                      decoration: BoxDecoration(
                                        color: adiado
                                            ? Colors.orange.shade50
                                            : const Color(0xFFE3F0FA),
                                        borderRadius: BorderRadius.circular(12),
                                      ),
                                      child: Text(
                                        item.horario,
                                        style: TextStyle(
                                          fontSize: 21,
                                          fontWeight: FontWeight.bold,
                                          color: adiado
                                              ? Colors.orange.shade900
                                              : _corPrimaria,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 14),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            item.nomeMedicamento,
                                            style: const TextStyle(
                                              fontSize: 20,
                                              fontWeight: FontWeight.bold,
                                            ),
                                          ),
                                          const SizedBox(height: 4),
                                          Text(
                                            'Comprimidos: ${item.comprimidos}',
                                            style: const TextStyle(
                                              fontSize: 16,
                                              color: Colors.black87,
                                            ),
                                          ),
                                          const SizedBox(height: 2),
                                          Text(
                                            '🔔 Alarmes: $horaPre e ${item.horario}',
                                            style: const TextStyle(
                                              fontSize: 13,
                                              color: Colors.black54,
                                            ),
                                          ),
                                          if (adiado) ...[
                                            const SizedBox(height: 2),
                                            Text(
                                              'Adiado para ${item.horario}',
                                              style: TextStyle(
                                                fontSize: 14,
                                                fontWeight: FontWeight.w600,
                                                color: Colors.orange.shade800,
                                              ),
                                            ),
                                          ],
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 14),
                                Row(
                                  children: [
                                    Expanded(
                                      child: ElevatedButton(
                                        style: ElevatedButton.styleFrom(
                                          backgroundColor:
                                              Colors.green.shade700,
                                          foregroundColor: Colors.white,
                                          padding: const EdgeInsets.symmetric(
                                            vertical: 14,
                                          ),
                                          shape: RoundedRectangleBorder(
                                            borderRadius: BorderRadius.circular(
                                              12,
                                            ),
                                          ),
                                        ),
                                        onPressed: () =>
                                            _marcarTomado(item, index),
                                        child: const Text(
                                          'TOMADO',
                                          style: TextStyle(
                                            fontSize: 16,
                                            fontWeight: FontWeight.bold,
                                          ),
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 10),
                                    Expanded(
                                      child: OutlinedButton(
                                        style: OutlinedButton.styleFrom(
                                          foregroundColor:
                                              Colors.orange.shade800,
                                          side: BorderSide(
                                            color: Colors.orange.shade700,
                                            width: 1.5,
                                          ),
                                          padding: const EdgeInsets.symmetric(
                                            vertical: 14,
                                          ),
                                          shape: RoundedRectangleBorder(
                                            borderRadius: BorderRadius.circular(
                                              12,
                                            ),
                                          ),
                                        ),
                                        onPressed: () =>
                                            _abrirOpcoesAdiar(item),
                                        child: const Text(
                                          'ADIADO',
                                          style: TextStyle(
                                            fontSize: 16,
                                            fontWeight: FontWeight.bold,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
            ),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _abrirFormularioNovoRemedio,
        backgroundColor: _corPrimaria,
        foregroundColor: Colors.white,
        icon: const Icon(Icons.add, size: 28),
        label: const Text(
          'Novo remédio',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
        ),
      ),
    );
  }
}