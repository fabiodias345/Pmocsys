import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';

const filterPpeItems = <String>[
  'Oculos de protecao',
  'Luvas de protecao',
  'Calcado de seguranca',
  'Mascara de protecao',
];

const workAtHeightPpeItems = <String>[
  'Cinturao tipo paraquedista',
  'Talabarte ou linha de vida',
];

const filterServiceStatusOptions = <String>['OK', 'Pendente', 'Reprovado'];

ImageSource checklistPhotoSource() => ImageSource.camera;

Set<String> requiredPpeForFilter({required bool workAtHeight}) => {
  ...filterPpeItems,
  if (workAtHeight) ...workAtHeightPpeItems,
};

bool allRequiredPpeConfirmed({
  required bool workAtHeight,
  required Set<String> confirmed,
}) {
  return requiredPpeForFilter(
    workAtHeight: workAtHeight,
  ).every(confirmed.contains);
}

bool hasRequiredFilterStartEvidence({
  required bool hasInitialPhoto,
  required bool hasGps,
}) => hasInitialPhoto && hasGps;

List<Offset> signaturePaintSnapshot(List<Offset> points) =>
    List<Offset>.unmodifiable(points);

bool isNumericBadge(String value) => RegExp(r'^\d+$').hasMatch(value.trim());

bool isNumericMeasurement(String value) =>
    RegExp(r'^\d+(?:[.,]\d+)?$').hasMatch(value.trim());

enum ResponsibleSignatureStatus { signed, refused, absent }

bool isResponsibleRecordComplete({
  required ResponsibleSignatureStatus status,
  required String name,
  required String badge,
  required bool hasSignature,
  required String reason,
}) {
  if (status == ResponsibleSignatureStatus.signed) {
    return name.trim().isNotEmpty && isNumericBadge(badge) && hasSignature;
  }
  if (status == ResponsibleSignatureStatus.refused) {
    return name.trim().isNotEmpty &&
        isNumericBadge(badge) &&
        reason.trim().isNotEmpty;
  }
  return reason.trim().isNotEmpty;
}

class ResponsibleRecord {
  const ResponsibleRecord({
    required this.status,
    required this.name,
    required this.badge,
    required this.reason,
    this.signature,
  });

  final ResponsibleSignatureStatus status;
  final String name;
  final String badge;
  final String reason;
  final Uint8List? signature;

  bool get isComplete => isResponsibleRecordComplete(
    status: status,
    name: name,
    badge: badge,
    hasSignature: signature != null,
    reason: reason,
  );

  String get statusValue => switch (status) {
    ResponsibleSignatureStatus.signed => 'signed',
    ResponsibleSignatureStatus.refused => 'refused',
    ResponsibleSignatureStatus.absent => 'absent',
  };
}

class ResponsibleRecordDialog extends StatefulWidget {
  const ResponsibleRecordDialog({super.key, this.initial});

  final ResponsibleRecord? initial;

  static Future<ResponsibleRecord?> show(
    BuildContext context, {
    ResponsibleRecord? initial,
  }) => showDialog<ResponsibleRecord>(
    context: context,
    builder: (_) => ResponsibleRecordDialog(initial: initial),
  );

  @override
  State<ResponsibleRecordDialog> createState() =>
      _ResponsibleRecordDialogState();
}

class _ResponsibleRecordDialogState extends State<ResponsibleRecordDialog> {
  late final TextEditingController _name;
  late final TextEditingController _badge;
  late final TextEditingController _reason;
  late ResponsibleSignatureStatus _status;
  Uint8List? _signature;

  @override
  void initState() {
    super.initState();
    final initial = widget.initial;
    _name = TextEditingController(text: initial?.name ?? '');
    _badge = TextEditingController(text: initial?.badge ?? '');
    _reason = TextEditingController(text: initial?.reason ?? '');
    _status = initial?.status ?? ResponsibleSignatureStatus.signed;
    _signature = initial?.signature;
  }

  @override
  void dispose() {
    _name.dispose();
    _badge.dispose();
    _reason.dispose();
    super.dispose();
  }

  void _save() {
    final record = ResponsibleRecord(
      status: _status,
      name: _name.text.trim(),
      badge: _badge.text.trim(),
      reason: _reason.text.trim(),
      signature: _signature,
    );
    if (!record.isComplete) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Preencha as evidencias obrigatorias.')),
      );
      return;
    }
    Navigator.pop(context, record);
  }

  @override
  Widget build(BuildContext context) => Dialog.fullscreen(
    child: Scaffold(
      appBar: AppBar(
        title: const Text('Responsavel pelo servico'),
        leading: IconButton(
          icon: const Icon(Icons.close),
          onPressed: () => Navigator.pop(context),
        ),
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                controller: _name,
                textCapitalization: TextCapitalization.words,
                decoration: const InputDecoration(
                  labelText: 'Nome do responsavel',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _badge,
                keyboardType: TextInputType.number,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                decoration: const InputDecoration(
                  labelText: 'Chapa ou matricula',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 12),
              SegmentedButton<ResponsibleSignatureStatus>(
                segments: const [
                  ButtonSegment(
                    value: ResponsibleSignatureStatus.signed,
                    label: Text('Assinou'),
                  ),
                  ButtonSegment(
                    value: ResponsibleSignatureStatus.refused,
                    label: Text('Nao quis assinar'),
                  ),
                  ButtonSegment(
                    value: ResponsibleSignatureStatus.absent,
                    label: Text('Ausente'),
                  ),
                ],
                selected: {_status},
                onSelectionChanged: (value) =>
                    setState(() => _status = value.first),
              ),
              const SizedBox(height: 16),
              if (_status == ResponsibleSignatureStatus.signed) ...[
                const Text(
                  'Assinatura do responsavel',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                Expanded(
                  child: SignaturePad(onChanged: (value) => _signature = value),
                ),
              ] else ...[
                TextField(
                  controller: _reason,
                  maxLines: 4,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(
                    labelText: 'Justificativa obrigatoria',
                    border: OutlineInputBorder(),
                  ),
                ),
                const Spacer(),
              ],
              FilledButton.icon(
                onPressed: _save,
                icon: const Icon(Icons.save_outlined),
                label: const Text('Salvar registro'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class NonConformity {
  const NonConformity({
    required this.reason,
    required this.description,
    this.photo,
  });

  final String reason;
  final String description;
  final Uint8List? photo;
}

class NonConformitySheet extends StatefulWidget {
  const NonConformitySheet({super.key, required this.question, this.initial});

  final String question;
  final NonConformity? initial;

  static Future<NonConformity?> show(
    BuildContext context, {
    required String question,
    NonConformity? initial,
  }) {
    return showModalBottomSheet<NonConformity>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => NonConformitySheet(question: question, initial: initial),
    );
  }

  @override
  State<NonConformitySheet> createState() => _NonConformitySheetState();
}

class _NonConformitySheetState extends State<NonConformitySheet> {
  static const reasons = [
    'Filtro danificado',
    'Filtro não estava no local',
    'Equipamento desligado impossibilitado',
    'Acesso impedido',
    'Serviço não realizado',
    'Outro motivo',
  ];

  final _description = TextEditingController();
  final _picker = ImagePicker();
  String? _reason;
  Uint8List? _photo;

  @override
  void initState() {
    super.initState();
    _reason = widget.initial?.reason;
    _description.text = widget.initial?.description ?? '';
    _photo = widget.initial?.photo;
  }

  @override
  void dispose() {
    _description.dispose();
    super.dispose();
  }

  Future<void> _pickPhoto() async {
    final picked = await _picker.pickImage(
      source: ImageSource.camera,
      imageQuality: 80,
      maxWidth: 1600,
    );
    if (picked == null) return;
    final bytes = await picked.readAsBytes();
    if (mounted) setState(() => _photo = bytes);
  }

  void _save() {
    if (_reason == null || _description.text.trim().isEmpty) {
      setState(() {});
      return;
    }
    Navigator.pop(
      context,
      NonConformity(
        reason: _reason!,
        description: _description.text.trim(),
        photo: _photo,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.viewInsetsOf(context).bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 4, 20, bottom + 20),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Registrar não conformidade',
              style: Theme.of(
                context,
              ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            Text(
              widget.question,
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            const SizedBox(height: 18),
            Text(
              'Motivo',
              style: Theme.of(
                context,
              ).textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: reasons
                  .map(
                    (reason) => ChoiceChip(
                      label: Text(reason),
                      selected: _reason == reason,
                      onSelected: (_) => setState(() => _reason = reason),
                    ),
                  )
                  .toList(),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _description,
              maxLines: 3,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                labelText: 'Explique o que aconteceu *',
                hintText: 'Descreva a condição encontrada.',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            if (_photo != null)
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: Image.memory(
                  _photo!,
                  height: 120,
                  width: double.infinity,
                  fit: BoxFit.cover,
                ),
              ),
            OutlinedButton.icon(
              onPressed: _pickPhoto,
              icon: Icon(
                _photo == null ? Icons.camera_alt_outlined : Icons.refresh,
              ),
              label: Text(
                _photo == null
                    ? 'Adicionar foto da ocorrência'
                    : 'Tirar foto novamente',
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: _save,
                icon: const Icon(Icons.save_outlined),
                label: const Text('Salvar não conformidade'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class SignaturePad extends StatefulWidget {
  const SignaturePad({super.key, required this.onChanged});

  final ValueChanged<Uint8List?> onChanged;

  @override
  State<SignaturePad> createState() => _SignaturePadState();
}

class _SignaturePadState extends State<SignaturePad> {
  final _points = <Offset>[];

  Future<void> _emit() async {
    if (_points.isEmpty) {
      widget.onChanged(null);
      return;
    }
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder, const Rect.fromLTWH(0, 0, 700, 220));
    canvas.drawColor(Colors.white, BlendMode.src);
    final paint = Paint()
      ..color = Colors.black
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round;
    for (var i = 1; i < _points.length; i++) {
      if (_points[i - 1] != Offset.infinite && _points[i] != Offset.infinite) {
        canvas.drawLine(_points[i - 1], _points[i], paint);
      }
    }
    final image = await recorder.endRecording().toImage(700, 220);
    widget.onChanged(
      (await image.toByteData(
        format: ui.ImageByteFormat.png,
      ))!.buffer.asUint8List(),
    );
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      GestureDetector(
        onPanStart: (d) => setState(() => _points.add(d.localPosition)),
        onPanUpdate: (d) => setState(() => _points.add(d.localPosition)),
        onPanEnd: (_) {
          _points.add(Offset.infinite);
          _emit();
        },
        child: Container(
          height: 150,
          width: double.infinity,
          decoration: BoxDecoration(
            color: Colors.white,
            border: Border.all(color: Theme.of(context).colorScheme.outline),
            borderRadius: BorderRadius.circular(12),
          ),
          child: CustomPaint(
            painter: _SignaturePainter(signaturePaintSnapshot(_points)),
          ),
        ),
      ),
      Row(
        children: [
          const Expanded(child: Text('Assine dentro do quadro acima.')),
          TextButton.icon(
            onPressed: () => setState(() {
              _points.clear();
              widget.onChanged(null);
            }),
            icon: const Icon(Icons.refresh),
            label: const Text('Limpar'),
          ),
        ],
      ),
    ],
  );
}

class _SignaturePainter extends CustomPainter {
  const _SignaturePainter(this.points);
  final List<Offset> points;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = Colors.black
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round;
    for (var i = 1; i < points.length; i++) {
      if (points[i - 1] != Offset.infinite && points[i] != Offset.infinite) {
        canvas.drawLine(points[i - 1], points[i], paint);
      }
    }
    final line = Paint()
      ..color = Colors.black26
      ..strokeWidth = 1;
    canvas.drawLine(
      Offset(16, size.height - 24),
      Offset(size.width - 16, size.height - 24),
      line,
    );
  }

  @override
  bool shouldRepaint(covariant _SignaturePainter oldDelegate) =>
      oldDelegate.points != points;
}
