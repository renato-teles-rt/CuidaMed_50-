import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../services/ia_medicamento_service.dart';

class PesquisaIaScreen extends StatefulWidget {
  final String baseUrl;
  final List<String> medicamentosAtivosUsuario;

  const PesquisaIaScreen({
    super.key,
    required this.baseUrl,
    this.medicamentosAtivosUsuario = const [],
  });

  @override
  State<PesquisaIaScreen> createState() => _PesquisaIaScreenState();
}

class _PesquisaIaScreenState extends State<PesquisaIaScreen> {
  late final IaMedicamentoService _iaService;
  final _medicamentoController = TextEditingController();
  final _outrosController = TextEditingController();

  String _modo = 'BULA'; // 'BULA' ou 'INTERACAO'
  bool _carregando = false;
  String? _erro;
  ConsultaIaResultado? _resultado;

  @override
  void initState() {
    super.initState();
    _iaService = IaMedicamentoService(baseUrl: widget.baseUrl);
  }

  @override
  void dispose() {
    _medicamentoController.dispose();
    _outrosController.dispose();
    super.dispose();
  }

  void _preencherComRemediosAtivos() {
    final unicos = widget.medicamentosAtivosUsuario.toSet().toList();
    setState(() {
      _outrosController.text = unicos.join(', ');
    });
  }

  String _limparAsteriscos(String texto) {
    return texto
        .replaceAll('**', '')
        .replaceAllMapped(RegExp(r'^\s*\*\s+', multiLine: true), (_) => '- ')
        .replaceAll('*', '')
        .trim();
  }

  String _tratarErroConexao(Object erro) {
    if (erro is SocketException || erro is TimeoutException) {
      return 'Não foi possível conectar ao servidor (${widget.baseUrl}). '
          'Verifique se o back-end está rodando na porta 8080 e se os dispositivos estão na mesma rede (ou use cabo USB com adb reverse tcp:8080).';
    }
    final msg = erro.toString().replaceFirst('Exception: ', '');
    if (msg.contains('SocketConnection timed out') ||
        msg.contains('Connection timed out') ||
        msg.contains('Failed host lookup')) {
      return 'Tempo esgotado ao conectar em ${widget.baseUrl}. '
          'Confira a rede entre celular e computador ou use cabo USB com adb reverse tcp:8080.';
    }
    return msg;
  }

  Future<void> _consultar() async {
    FocusScope.of(context).unfocus();
    final nome = _medicamentoController.text.trim();
    if (nome.isEmpty) {
      setState(
        () => _erro = 'Digite o nome do medicamento que deseja pesquisar.',
      );
      return;
    }

    final outros = _outrosController.text
        .split(',')
        .map((e) => e.trim())
        .where((e) => e.isNotEmpty)
        .toList();

    if (_modo == 'INTERACAO' && outros.isEmpty) {
      setState(
        () => _erro = 'Informe ao menos um outro medicamento para comparar.',
      );
      return;
    }

    setState(() {
      _carregando = true;
      _erro = null;
      _resultado = null;
    });

    try {
      final res = await _iaService
          .consultarMedicamento(
            tipoConsulta: _modo,
            medicamentoPrincipal: nome,
            outrosMedicamentos: _modo == 'INTERACAO' ? outros : const [],
          )
          .timeout(const Duration(seconds: 25));
      if (!mounted) return;
      setState(() => _resultado = res);
    } catch (e) {
      if (!mounted) return;
      setState(() => _erro = _tratarErroConexao(e));
    } finally {
      if (mounted) {
        setState(() => _carregando = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    const azulPrincipal = Color(0xFF0F4C81);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Pesquisa de Bulas e I.A.'),
        backgroundColor: azulPrincipal,
        foregroundColor: Colors.white,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(
                  value: 'BULA',
                  icon: Icon(Icons.description_outlined),
                  label: Text('Simplificar Bula'),
                ),
                ButtonSegment(
                  value: 'INTERACAO',
                  icon: Icon(Icons.compare_arrows),
                  label: Text('Interações'),
                ),
              ],
              selected: {_modo},
              onSelectionChanged: (novo) {
                setState(() {
                  _modo = novo.first;
                  _resultado = null;
                  _erro = null;
                });
              },
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _medicamentoController,
              style: const TextStyle(fontSize: 16),
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _consultar(),
              decoration: const InputDecoration(
                labelText: 'Nome do medicamento',
                hintText: 'Ex: Losartana, Dipirona, Omeprazol...',
                border: OutlineInputBorder(),
                prefixIcon: Icon(Icons.medication),
              ),
            ),
            if (_modo == 'INTERACAO') ...[
              const SizedBox(height: 14),
              if (widget.medicamentosAtivosUsuario.isNotEmpty)
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton.icon(
                    onPressed: _preencherComRemediosAtivos,
                    icon: const Icon(Icons.playlist_add_check),
                    label: const Text('Usar meus remédios ativos'),
                  ),
                ),
              TextField(
                controller: _outrosController,
                style: const TextStyle(fontSize: 16),
                decoration: const InputDecoration(
                  labelText: 'Outros medicamentos em uso (vírgula)',
                  hintText: 'Ex: AAS, Metformina, Sinvastatina',
                  border: OutlineInputBorder(),
                ),
              ),
            ],
            const SizedBox(height: 16),
            SizedBox(
              height: 52,
              child: ElevatedButton.icon(
                onPressed: _carregando ? null : _consultar,
                style: ElevatedButton.styleFrom(
                  backgroundColor: azulPrincipal,
                  foregroundColor: Colors.white,
                ),
                icon: _carregando
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2.5,
                          color: Colors.white,
                        ),
                      )
                    : const Icon(Icons.auto_awesome),
                label: Text(
                  _carregando ? 'Consultando I.A...' : 'Pesquisar com I.A.',
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ),
            if (_erro != null) ...[
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.red.shade50,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.red.shade200),
                ),
                child: Text(
                  _erro!,
                  style: TextStyle(color: Colors.red.shade900, fontSize: 15),
                ),
              ),
            ],
            if (_resultado != null) ...[
              const SizedBox(height: 20),
              if (_resultado!.dadosOficiais != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFE3F0FA),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(
                      color: azulPrincipal.withValues(alpha: 0.35),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Fonte: ${_resultado!.dadosOficiais!.fonteDados}',
                        style: const TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 13,
                          color: azulPrincipal,
                        ),
                      ),
                      if (_resultado!
                          .dadosOficiais!
                          .encontradoNaBaseOficial) ...[
                        const SizedBox(height: 4),
                        Text(
                          'Princípio ativo: ${_resultado!.dadosOficiais!.principioAtivo}'
                          '${_resultado!.dadosOficiais!.disponivelNoSus ? ' • Disponível no SUS (RENAME)' : ''}',
                          style: const TextStyle(
                            fontSize: 13,
                            color: Colors.black87,
                          ),
                        ),
                      ],
                      const SizedBox(height: 6),
                      InkWell(
                        onTap: () {
                          Clipboard.setData(
                            ClipboardData(
                              text: _resultado!
                                  .dadosOficiais!
                                  .linkBulaOficialAnvisa,
                            ),
                          );
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content: Text(
                                'Link da bula oficial ANVISA copiado!',
                              ),
                            ),
                          );
                        },
                        child: const Text(
                          'Copiar link da Bula Oficial ANVISA',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.bold,
                            color: azulPrincipal,
                            decoration: TextDecoration.underline,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              Card(
                elevation: 1,
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _limparAsteriscos(_resultado!.resposta),
                        style: const TextStyle(fontSize: 16, height: 1.55),
                      ),
                      const SizedBox(height: 16),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.amber.shade50,
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: Colors.amber.shade700),
                        ),
                        child: Text(
                          _resultado!.avisoSeguranca,
                          style: TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w600,
                            color: Colors.amber.shade900,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
