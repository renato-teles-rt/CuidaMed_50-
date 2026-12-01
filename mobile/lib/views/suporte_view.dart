import 'package:flutter/material.dart';

class SuporteView extends StatefulWidget {
  final String? nomeUsuario;
  final String? perfilUsuario;

  const SuporteView({super.key, this.nomeUsuario, this.perfilUsuario});

  @override
  State<SuporteView> createState() => _SuporteViewState();
}

class _SuporteViewState extends State<SuporteView> {
  static const Color _corPrimaria = Color(0xFF0F4C81);

  // Mantém no máximo 1 solicitação ativa por vez no dispositivo
  static ({String categoria, String mensagem, DateTime criadaEm})?
  _solicitacaoAtiva;

  final TextEditingController _descricaoController = TextEditingController();

  final List<String> _categorias = const [
    'Horários e alarmes',
    'Vínculo e Google Agenda',
    'Bulas e interações (I.A.)',
    'Outro problema',
  ];

  String _categoriaSelecionada = 'Horários e alarmes';
  bool _enviando = false;
  String? _erro;

  @override
  void dispose() {
    _descricaoController.dispose();
    super.dispose();
  }

  Future<void> _enviarSolicitacao() async {
    if (_enviando) return;

    if (_solicitacaoAtiva != null) {
      setState(() {
        _erro = 'Você já possui uma solicitação de suporte ativa. Aguarde a resolução ou encerre o chamado atual para abrir outro.';
      });
      return;
    }

    final texto = _descricaoController.text.trim();
    if (texto.isEmpty) {
      setState(() {
        _erro = 'Descreva como podemos ajudar antes de enviar.';
      });
      return;
    }

    setState(() {
      _enviando = true;
      _erro = null;
    });

    await Future<void>.delayed(const Duration(milliseconds: 300));

    if (!mounted) return;
    setState(() {
      _solicitacaoAtiva = (
        categoria: _categoriaSelecionada,
        mensagem: texto,
        criadaEm: DateTime.now(),
      );
      _descricaoController.clear();
      _enviando = false;
    });

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Solicitação de suporte registrada com sucesso.'),
      ),
    );
  }

  void _encerrarSolicitacaoAtiva() {
    setState(() {
      _solicitacaoAtiva = null;
      _erro = null;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Solicitação anterior encerrada.')),
    );
  }

  String _formatarHora(DateTime dt) {
    final h = dt.hour.toString().padLeft(2, '0');
    final m = dt.minute.toString().padLeft(2, '0');
    return '$h:$m';
  }

  @override
  Widget build(BuildContext context) {
    final ativa = _solicitacaoAtiva;

    return Scaffold(
      backgroundColor: const Color(0xFFF4F7FA),
      appBar: AppBar(
        title: const Text(
          'Ajuda e Suporte',
          style: TextStyle(fontSize: 21, fontWeight: FontWeight.bold),
        ),
        backgroundColor: _corPrimaria,
        foregroundColor: Colors.white,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (widget.nomeUsuario != null &&
                widget.nomeUsuario!.trim().isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Text(
                  'Usuário: ${widget.nomeUsuario}'
                  '${widget.perfilUsuario != null ? ' (${widget.perfilUsuario})' : ''}',
                  style: const TextStyle(fontSize: 16, color: Colors.black54),
                ),
              ),
            if (ativa != null) ...[
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: const Color(0xFFE3F0FA),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: _corPrimaria, width: 1.5),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          'Solicitação ativa',
                          style: TextStyle(
                            fontSize: 19,
                            fontWeight: FontWeight.bold,
                            color: _corPrimaria,
                          ),
                        ),
                        Text(
                          'Às ${_formatarHora(ativa.criadaEm)}',
                          style: const TextStyle(
                            fontSize: 14,
                            color: Colors.black54,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Assunto: ${ativa.categoria}',
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      ativa.mensagem,
                      style: const TextStyle(fontSize: 16, height: 1.4),
                    ),
                    const SizedBox(height: 14),
                    OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: _corPrimaria,
                        side: const BorderSide(color: _corPrimaria, width: 1.5),
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      onPressed: _encerrarSolicitacaoAtiva,
                      child: const Text(
                        'Encerrar solicitação atual',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),
            ],
            const Text(
              'Qual é o assunto?',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: _corPrimaria,
              ),
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: _categorias.map((cat) {
                final selecionada = _categoriaSelecionada == cat;
                return ChoiceChip(
                  label: Text(
                    cat,
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                      color: selecionada ? Colors.white : Colors.black87,
                    ),
                  ),
                  selected: selecionada,
                  selectedColor: _corPrimaria,
                  onSelected: (_enviando || ativa != null)
                      ? null
                      : (_) {
                          setState(() {
                            _categoriaSelecionada = cat;
                            _erro = null;
                          });
                        },
                );
              }).toList(),
            ),
            const SizedBox(height: 18),
            TextField(
              controller: _descricaoController,
              maxLines: 4,
              enabled: !_enviando && ativa == null,
              style: const TextStyle(fontSize: 17),
              decoration: InputDecoration(
                filled: true,
                fillColor: Colors.white,
                labelText: 'Descreva sua dúvida ou problema',
                hintText: 'Ex.: Não recebi o aviso da dose das 08:00...',
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
            ),
            if (_erro != null) ...[
              const SizedBox(height: 12),
              Text(
                _erro!,
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                  color: Theme.of(context).colorScheme.error,
                ),
              ),
            ],
            const SizedBox(height: 20),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: _corPrimaria,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 16),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              onPressed: (_enviando || ativa != null)
                  ? null
                  : _enviarSolicitacao,
              icon: _enviando
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.5,
                        color: Colors.white,
                      ),
                    )
                  : const Icon(Icons.support_agent, size: 24),
              label: Text(
                ativa != null
                    ? 'Já existe 1 solicitação ativa'
                    : _enviando
                    ? 'Enviando...'
                    : 'Enviar solicitação de suporte',
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
