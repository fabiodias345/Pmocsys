// O lint use_null_aware_elements sugere ? para coleções; aqui o bloco condicional
// monta um widget composto (ajuda textual), então a forma explícita é intencional.
// ignore_for_file: use_null_aware_elements

import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../../services/api_client.dart';
import '../ordens_servico/services_page.dart';

/// Dados para enviar a conclusão ao servidor (POST /app/sync).
class ChecklistSubmission {
  const ChecklistSubmission({
    required this.api,
    required this.session,
    required this.orderId,
    required this.equipmentId,
    required this.serviceType,
  });

  final ApiClient api;
  final ApiSession session;
  final int orderId;
  final int? equipmentId;
  final String serviceType;
}

class ChecklistPage extends StatefulWidget {
  const ChecklistPage({
    super.key,
    required this.service,
    required this.onComplete,
    this.checklist,
    this.submission,
  });

  final ServiceRecord service;
  final RouteChecklist? checklist;
  final ChecklistSubmission? submission;
  final VoidCallback onComplete;

  @override
  State<ChecklistPage> createState() => _ChecklistPageState();
}

class _ChecklistPageState extends State<ChecklistPage> {
  final _formKey = GlobalKey<FormState>();
  final _picker = ImagePicker();

  /// Respostas por campo: id -> valor (texto/número) ou foto (bytes).
  final _textAnswers = <int, String>{};
  final _yesNoAnswers = <int, bool>{};
  final _photos = <int, Uint8List>{};
  bool _submitting = false;

  late final DateTime _startedAt = DateTime.now();

  List<ChecklistField> get _fields => widget.checklist?.fields ?? const [];

  bool get _hasChecklist => widget.checklist != null;

  @override
  Widget build(BuildContext context) {
    final completed = _allRequiredAnswered();
    return Scaffold(
      appBar: AppBar(title: const Text('Checklist PMOC')),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text(
              widget.service.id,
              style: Theme.of(context).textTheme.labelLarge,
            ),
            const SizedBox(height: 4),
            Text(
              widget.service.equipment,
              style: Theme.of(
                context,
              ).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 20),
            Text(
              'Itens do checklist',
              style: Theme.of(
                context,
              ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            if (!_hasChecklist)
              Card(
                child: const Padding(
                  padding: EdgeInsets.all(16),
                  child: Row(
                    children: [
                      Icon(Icons.info_outline),
                      SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'Nenhum checklist definido para este tipo de serviço. '
                          'Conclua registrando a foto do equipamento.',
                        ),
                      ),
                    ],
                  ),
                ),
              )
            else
              for (final field in _fields) ...[
                _fieldCard(field),
                const SizedBox(height: 12),
              ],
            const SizedBox(height: 16),
            Text(
              'Observações',
              style: Theme.of(
                context,
              ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            TextFormField(
              key: const ValueKey('checklist_notes'),
              maxLines: 3,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                hintText: 'Registre anomalias encontradas.',
                border: OutlineInputBorder(),
              ),
              onSaved: (value) {
                if (value != null && value.trim().isNotEmpty) {
                  _notes = value.trim();
                }
              },
            ),
            const SizedBox(height: 20),
            FilledButton.icon(
              onPressed: (completed && !_submitting) ? _completeChecklist : null,
              icon: _submitting
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.check_circle_outline),
              label: Text(
                _submitting
                    ? 'Enviando...'
                    : widget.submission == null
                    ? 'Concluir checklist'
                    : 'Concluir e sincronizar',
              ),
            ),
            if (!completed && _fields.isNotEmpty) ...[
              const SizedBox(height: 10),
              Text(
                'Responda todos os itens obrigatórios para concluir.',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ],
        ),
      ),
    );
  }

  String _notes = '';

  Widget _fieldCard(ChecklistField field) {
    final helpText = field.helpText;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    field.label,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
                if (!field.required)
                  Text(
                    'opcional',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
              ],
            ),
            if (helpText case final String text when text.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  text,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ),
            const SizedBox(height: 12),
            switch (field.fieldType) {
              'yes_no' => _yesNoSelector(field),
              'text' => _textInput(field),
              'number' => _numberInput(field),
              'photo' => _photoCapture(field),
              _ => const Text('Campo em fase de implementação.'),
            },
          ],
        ),
      ),
    );
  }

  Widget _yesNoSelector(ChecklistField field) {
    final value = _yesNoAnswers[field.id];
    return SegmentedButton<bool>(
      segments: const [
        ButtonSegment(value: true, label: Text('Sim')),
        ButtonSegment(value: false, label: Text('Não')),
      ],
      selected: {if (value != null) value},
      emptySelectionAllowed: true,
      onSelectionChanged: (selection) {
        setState(() => _yesNoAnswers[field.id] = selection.first);
      },
    );
  }

  Widget _textInput(ChecklistField field) {
    return TextFormField(
      key: ValueKey('field_${field.id}'),
      textCapitalization: TextCapitalization.sentences,
      decoration: const InputDecoration(
        border: OutlineInputBorder(),
        isDense: true,
      ),
      validator: (value) {
        if (field.required && (value == null || value.trim().isEmpty)) {
          return 'Campo obrigatório.';
        }
        return null;
      },
      onChanged: (value) => _textAnswers[field.id] = value,
    );
  }

  Widget _numberInput(ChecklistField field) {
    final unit = field.unit == null ? '' : ' ${field.unit}';
    return TextFormField(
      key: ValueKey('field_${field.id}'),
      keyboardType: const TextInputType.numberWithOptions(decimal: true),
      decoration: InputDecoration(
        border: const OutlineInputBorder(),
        isDense: true,
        hintText: field.minValue != null && field.maxValue != null
            ? 'Entre ${field.minValue} e ${field.maxValue}$unit'
            : field.minValue != null
            ? 'Mínimo ${field.minValue}$unit'
            : field.maxValue != null
            ? 'Máximo ${field.maxValue}$unit'
            : null,
        suffixText: field.unit,
      ),
      validator: (value) {
        final raw = value?.trim() ?? '';
        if (raw.isEmpty) {
          return field.required ? 'Campo obrigatório.' : null;
        }
        final parsed = double.tryParse(raw.replaceAll(',', '.'));
        if (parsed == null) return 'Informe um número válido.';
        if (field.minValue != null && parsed < field.minValue!) {
          return 'Mínimo ${field.minValue}$unit.';
        }
        if (field.maxValue != null && parsed > field.maxValue!) {
          return 'Máximo ${field.maxValue}$unit.';
        }
        return null;
      },
      onChanged: (value) => _textAnswers[field.id] = value,
    );
  }

  Widget _photoCapture(ChecklistField field) {
    final photo = _photos[field.id];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (photo != null) ...[
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: Image.memory(
              photo,
              height: 140,
              fit: BoxFit.cover,
              width: double.infinity,
            ),
          ),
          const SizedBox(height: 8),
        ],
        OutlinedButton.icon(
          onPressed: () => _capturePhoto(field),
          icon: Icon(photo == null ? Icons.camera_alt_outlined : Icons.refresh),
          label: Text(photo == null ? 'Capturar foto' : 'Tirar novamente'),
        ),
        if (field.required && photo == null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              'Foto obrigatória.',
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ),
      ],
    );
  }

  Future<void> _capturePhoto(ChecklistField field) async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (context) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.camera_alt_outlined),
              title: const Text('Usar câmera'),
              onTap: () => Navigator.pop(context, ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: const Text('Escolher da galeria'),
              onTap: () => Navigator.pop(context, ImageSource.gallery),
            ),
          ],
        ),
      ),
    );
    if (source == null) return;
    final picked = await _picker.pickImage(
      source: source,
      imageQuality: 80,
      maxWidth: 1600,
    );
    if (!mounted || picked == null) return;
    final bytes = await picked.readAsBytes();
    if (!mounted) return;
    if (bytes.length > 5 * 1024 * 1024) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('A foto deve ter no máximo 5 MB.')),
      );
      return;
    }
    setState(() => _photos[field.id] = bytes);
  }

  bool _allRequiredAnswered() {
    for (final field in _fields) {
      if (!field.required) continue;
      switch (field.fieldType) {
        case 'yes_no':
          if (!_yesNoAnswers.containsKey(field.id)) return false;
        case 'text':
        case 'number':
          final value = _textAnswers[field.id]?.trim() ?? '';
          if (value.isEmpty) return false;
        case 'photo':
          if (!_photos.containsKey(field.id)) return false;
      }
    }
    return true;
  }

  Future<void> _completeChecklist() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    _formKey.currentState?.save();

    if (widget.submission == null) {
      // Modo demonstração: conclui localmente.
      widget.onComplete();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Checklist concluído localmente. A sincronização será adicionada em fase posterior.',
          ),
        ),
      );
      return;
    }

    setState(() => _submitting = true);
    try {
      final submission = widget.submission!;
      final completedAt = DateTime.now().toUtc().toIso8601String();
      final checklistAnswers = <Map<String, dynamic>>[];
      for (final field in _fields) {
        switch (field.fieldType) {
          case 'yes_no':
            final value = _yesNoAnswers[field.id];
            if (value != null) {
              checklistAnswers.add({'fieldId': field.id, 'value': value});
            }
          case 'text':
          case 'number':
            final raw = _textAnswers[field.id]?.trim() ?? '';
            if (raw.isNotEmpty) {
              checklistAnswers.add({
                'fieldId': field.id,
                'value': field.fieldType == 'number'
                    ? (double.tryParse(raw.replaceAll(',', '.')) ?? raw)
                    : raw,
              });
            }
          case 'photo':
            final bytes = _photos[field.id];
            if (bytes != null) {
              checklistAnswers.add({
                'fieldId': field.id,
                'value': base64Encode(bytes),
              });
            }
        }
      }
      final photos = _photos.values.map((bytes) {
        return {'data': base64Encode(bytes), 'mimeType': 'image/jpeg'};
      }).toList();

      final result = await submission.api.syncServices(
        records: [
          {
            'orderId': submission.orderId,
            'equipmentId': submission.equipmentId,
            'serviceType': submission.serviceType,
            'startedAt': _startedAt.toUtc().toIso8601String(),
            'completedAt': completedAt,
            'checklistAnswers': checklistAnswers,
            'photos': photos,
            'notes': _notes.isEmpty ? null : _notes,
          },
        ],
        token: submission.session.token,
      );

      if (!mounted) return;
      widget.onComplete();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            result.rejected > 0
                ? 'Sincronizado: ${result.synced} · Rejeitados: ${result.rejected}'
                : 'Serviço sincronizado com sucesso.',
          ),
        ),
      );
      Navigator.of(context).pop();
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(error.message)));
    } catch (_) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Falha ao sincronizar. Tente novamente.')),
      );
    }
  }
}