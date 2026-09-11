import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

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
          child: CustomPaint(painter: _SignaturePainter(_points)),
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
